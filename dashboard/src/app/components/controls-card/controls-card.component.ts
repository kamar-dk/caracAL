import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { BeatService } from '../../services/beat.service';
import { CommandService } from '../../services/command.service';
import { StatBeat } from '../../models/stat-beat.model';
import { CommandResult, PlaceValue } from '../../models/settings.model';

function placeText(p: PlaceValue): string {
  return typeof p === 'string' ? p : `${p.map}:${p.x}:${p.y}`;
}

/** "halloween:241:-1190, main" -> [{ map, x, y }, "main"] */
function parsePlaces(text: string): PlaceValue[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = /^([A-Za-z0-9_]+):(-?\d+(?:\.\d+)?):(-?\d+(?:\.\d+)?)$/.exec(s);
      return m ? { map: m[1], x: Number(m[2]), y: Number(m[3]) } : s;
    });
}

@Component({
  selector: 'app-controls-card',
  imports: [FormsModule, MatCardModule],
  templateUrl: './controls-card.component.html',
  styleUrl: './controls-card.component.scss',
})
export class ControlsCardComponent {
  readonly character = input.required<StatBeat>();

  private readonly beats = inject(BeatService);
  private readonly commands = inject(CommandService);

  readonly name = computed(() => this.character().name);
  readonly combat = computed(() => this.character().settings?.combat);
  readonly canSend = computed(() => this.commands.enabled() && !!this.commands.token());

  /** Monsters that have a known spawn, for the dropdown. */
  readonly monsterOptions = computed(() => {
    const data = this.beats.monsterData();
    if (!data) return [];
    return Object.keys(data.spawns ?? {})
      .map((id) => {
        const def = data.monsters[id] as { name?: string } | undefined;
        return { id, name: def?.name ?? id };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  readonly currentMonsters = computed(() => this.combat()?.monsters?.join(', ') ?? '');
  readonly currentPlaces = computed(() => (this.combat()?.places ?? []).map(placeText).join(', '));

  readonly monstersText = signal('');
  readonly placesText = signal('');
  readonly switchText = signal('');
  readonly minXpText = signal('');
  readonly status = signal('');
  private statusTimer: ReturnType<typeof setTimeout> | undefined;

  pickMonster(id: string) {
    if (id) this.monstersText.set(id);
  }

  applyMonsters() {
    const list = this.monstersText().split(',').map((s) => s.trim()).filter(Boolean);
    if (list.length === 0) return this.show('Enter at least one monster');
    this.run(this.commands.set(this.name(), 'combat.monsters', list));
  }

  applyPlaces() {
    const list = parsePlaces(this.placesText());
    if (list.length === 0) return this.show('Enter at least one place');
    this.run(this.commands.set(this.name(), 'combat.places', list));
  }

  applyNumber(path: string, text: string) {
    const n = Number(text);
    if (!text.trim() || !Number.isFinite(n)) return this.show('Enter a number');
    this.run(this.commands.set(this.name(), path, n));
  }

  reset(path: string) {
    this.run(this.commands.unset(this.name(), path));
  }

  private async run(request: Promise<CommandResult>) {
    const result = await request;
    this.show(result.ok ? 'Saved' : (result.error ?? 'Failed'));
  }

  private show(text: string) {
    this.status.set(text);
    clearTimeout(this.statusTimer);
    this.statusTimer = setTimeout(() => this.status.set(''), 5000);
  }
}