import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { BeatService } from '../../services/beat.service';
import { CommandService } from '../../services/command.service';
import { StatBeat } from '../../models/stat-beat.model';
import { CommandResult, PlaceValue } from '../../models/settings.model';

type Kind = 'monsters' | 'places' | 'number' | 'choice';

interface Row {
  path: string;
  label: string;
  hint?: string;
  kind: Kind;
  allowEmpty?: boolean;
  choices?: { value: string; label: string }[];
}

const ROWS: Row[] = [
  {
    path: 'mode',
    label: 'What it does',
    kind: 'choice',
    choices: [
      { value: 'hunt', label: 'Monster hunts' },
      { value: 'combat', label: 'Farm monsters' },
    ],
  },
  { path: 'heal.selfBelow', label: 'Heal itself below (share of max HP)', hint: '0.5 = half, 0 = never', kind: 'number' },
  { path: 'heal.partyBelow', label: 'Heal party members below (share of max HP)', hint: '0 = never', kind: 'number' },
  {
    path: 'party.joinFights',
    label: 'Join fights on monsters a party member is fighting',
    hint: 'off = only monsters nobody is fighting',
    kind: 'choice',
    choices: [
      { value: 'on', label: 'On' },
      { value: 'off', label: 'Off' },
    ],
  },
  { path: 'combat.monsters', label: 'Monsters', hint: 'rare first, farm spot last', kind: 'monsters' },
  { path: 'combat.places', label: 'Places', hint: 'map, or map:x:y, comma separated. Empty = nearest spawn', kind: 'places', allowEmpty: true },
  { path: 'combat.switchMinutes', label: 'Minutes at each place', kind: 'number' },
  { path: 'combat.minXp', label: 'Minimum XP per monster', kind: 'number' },
  { path: 'hunt.maxMonsterAttack', label: 'Skip hunts stronger than (attack)', kind: 'number' },
  { path: 'hunt.skipMonsters', label: 'Always skip these hunts', hint: 'monster ids, comma separated', kind: 'monsters', allowEmpty: true },
  { path: 'hunt.fallbackMonsters', label: 'Farm when a hunt is skipped', hint: 'rare first, farm spot last', kind: 'monsters' },
  { path: 'hunt.fallbackPlaces', label: 'Fallback places', hint: 'map, or map:x:y, comma separated. Empty = nearest spawn', kind: 'places', allowEmpty: true },
  { path: 'hunt.switchMinutes', label: 'Fallback: minutes at each place', kind: 'number' },
  { path: 'hunt.minXp', label: 'Fallback: minimum XP per monster', kind: 'number' },
];

function placeText(p: PlaceValue): string {
  return typeof p === 'string' ? p : `${p.map}:${p.x}:${p.y}`;
}

/** "halloween:241:-1190, main" -> [{ map, x, y }, "main"] */
function parsePlaces(text: string): PlaceValue[] {
  return splitList(text).map((s) => {
    const m = /^([A-Za-z0-9_]+):(-?\d+(?:\.\d+)?):(-?\d+(?:\.\d+)?)$/.exec(s);
    return m ? { map: m[1], x: Number(m[2]), y: Number(m[3]) } : s;
  });
}

function splitList(text: string): string[] {
  return text.split(',').map((s) => s.trim()).filter(Boolean);
}

function asList(v: unknown): unknown[] {
  return Array.isArray(v) ? v : v == null ? [] : [v];
}

function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const key of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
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
  readonly canSend = computed(() => this.commands.enabled() && !!this.commands.token());

  /** What the bot is using right now, script defaults included. */
  private readonly effective = computed(() => this.character().effective ?? {});

  /** Only the settings this character's scripts read, and only those of the mode it is in. */
  readonly rows = computed(() => {
    const effective = this.effective();
    const mode = effective['mode'];
    return ROWS.filter((r) => {
      if (!(r.path in effective)) return false;
      if (mode === 'combat' && r.path.startsWith('hunt.')) return false;
      if (mode === 'hunt' && r.path.startsWith('combat.')) return false;
      return true;
    });
  });

  /** Monsters that have a known spawn, for the dropdowns. */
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

  readonly drafts = signal<Record<string, string>>({});
  readonly status = signal('');
  private statusTimer: ReturnType<typeof setTimeout> | undefined;

  /** Current value as text, for editing. */
  private editText(row: Row): string {
    const v = this.effective()[row.path];
    if (row.kind === 'number' || row.kind === 'choice') return v == null ? '' : String(v);
    if (row.kind === 'places') return asList(v).map((p) => placeText(p as PlaceValue)).join(', ');
    return asList(v).join(', ');
  }

  /** Current value as text, for display. */
  display(row: Row): string {
    const text = this.editText(row);
    if (row.kind === 'choice') return row.choices?.find((c) => c.value === text)?.label ?? (text || '-');
    if (text) return text;
    return row.kind === 'places' ? 'nearest spawn' : row.allowEmpty ? 'none' : '-';
  }

  /** True if the dashboard has changed this setting for this character (or for all). */
  overridden(path: string): boolean {
    const file = this.beats.settings();
    return (
      getPath(file?.characters?.[this.name()], path) !== undefined ||
      getPath(file?.global, path) !== undefined
    );
  }

  /** Saved from the dashboard, but the bot is not using it yet. Returns the saved value as text. */
  pending(row: Row): string | null {
    const file = this.beats.settings();
    const saved =
      getPath(file?.characters?.[this.name()], row.path) ?? getPath(file?.global, row.path);
    if (saved === undefined) return null;
    const actual = this.effective()[row.path];
    if (JSON.stringify(saved) === JSON.stringify(actual)) return null;
    return row.kind === 'choice'
      ? (row.choices?.find((c) => c.value === saved)?.label ?? String(saved))
      : JSON.stringify(saved);
  }

  draft(row: Row): string {
    return this.drafts()[row.path] ?? this.editText(row);
  }

  setDraft(path: string, text: string) {
    this.drafts.update((d) => ({ ...d, [path]: text }));
  }

  /** From the dropdown: replaces the list, or adds to it for lists that may be empty. */
  pick(row: Row, id: string) {
    if (!id) return;
    if (row.allowEmpty) {
      const current = splitList(this.draft(row));
      if (!current.includes(id)) current.push(id);
      this.setDraft(row.path, current.join(', '));
    } else {
      this.setDraft(row.path, id);
    }
  }

  apply(row: Row) {
    const text = this.draft(row);
    let value: unknown;

    if (row.kind === 'choice') {
      if (!text) return this.show('Pick one');
      value = text;
    } else if (row.kind === 'number') {
      const n = Number(text);
      if (!text.trim() || !Number.isFinite(n)) return this.show('Enter a number');
      value = n;
    } else if (row.kind === 'places') {
      const list = parsePlaces(text);
      if (list.length === 0 && !row.allowEmpty) return this.show('Enter at least one place');
      value = list;
    } else {
      const list = splitList(text);
      if (list.length === 0 && !row.allowEmpty) return this.show('Enter at least one monster');
      value = list;
    }
    this.run(this.commands.set(this.name(), row.path, value), row.path);
  }

  reset(row: Row) {
    this.run(this.commands.unset(this.name(), row.path), row.path);
  }

  private async run(request: Promise<CommandResult>, path: string) {
    const result = await request;
    if (result.ok) {
      // let the input follow the bot's real value again
      this.drafts.update((d) => {
        const { [path]: _gone, ...rest } = d;
        return rest;
      });
    }
    this.show(result.ok ? 'Saved' : (result.error ?? 'Failed'));
  }

  private show(text: string) {
    this.status.set(text);
    clearTimeout(this.statusTimer);
    this.statusTimer = setTimeout(() => this.status.set(''), 5000);
  }
}