import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { BeatService } from '../../services/beat.service';
import { DEFAULT_FIGHTER, FIELDS, Fighter, assess } from '../../utils/farm-math';

const MAGES = new Set(['mage', 'priest']);
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

@Component({
  selector: 'app-farm-page',
  standalone: true,
  imports: [FormsModule, MatCardModule],
  templateUrl: './farm-page.component.html',
  styleUrl: './farm-page.component.scss',
})
export class FarmPageComponent {
  private readonly beats = inject(BeatService);

  readonly characters = this.beats.characters;
  readonly monsterData = this.beats.monsterData;
  readonly fields = FIELDS;

  readonly me = signal<Fighter>({ ...DEFAULT_FIGHTER });
  readonly overhead = signal(4);   // seconds per kill spent walking/looting
  readonly maxLossPct = signal(30); // acceptable HP loss per kill
  readonly onlySafe = signal(false);

  readonly rows = computed(() => {
    const data = this.monsterData();
    if (!data) return [];
    const me = this.me();
    const rows = [];
    for (const [id, m] of Object.entries(data.monsters)) {
      const spawns = data.spawns[id];
      if (!spawns?.length) continue; // event/unspawnable monsters
      rows.push(assess(id, m, spawns, me, this.overhead(), this.maxLossPct()));
    }
    return rows
      .filter((r) => !this.onlySafe() || r.verdict === 'safe')
      .sort((a, b) => b.xpPerHour - a.xpPerHour);
  });

  set(key: keyof Fighter, value: unknown) {
    this.me.update((f) => ({ ...f, [key]: Number(value) || 0 }));
  }

  setType(t: 'physical' | 'magical') {
    this.me.update((f) => ({ ...f, damageType: t }));
  }

  loadFrom(name: string) {
    const b = this.characters().find((c) => c.name === name);
    if (!b) return;
    const s = (b.stats ?? {}) as Record<string, number>;
    this.me.set({
      level: b.level ?? 1,
      hp: b.max_hp ?? 0,
      attack: s['attack'] ?? 0,
      frequency: s['frequency'] ?? 1,
      armor: s['armor'] ?? 0,
      resistance: s['resistance'] ?? 0,
      apiercing: s['apiercing'] ?? 0,
      rpiercing: s['rpiercing'] ?? 0,
      evasion: s['evasion'] ?? 0,
      crit: s['crit'] ?? 0,
      xpm: b.xpm ?? 1,
      damageType: MAGES.has(String(b.ctype)) ? 'magical' : 'physical',
    });
  }

  time(s: number) {
    if (!isFinite(s)) return '∞';
    return s < 60 ? `${s.toFixed(0)}s` : `${(s / 60).toFixed(1)}m`;
  }
  big(n: number) {
    return isFinite(n) ? compact.format(n) : '∞';
  }
}
