import { Component, computed, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { BeatService } from '../../services/beat.service';
import { StatBeat } from '../../models/stat-beat.model';

interface PartyRow {
  name: string;
  leader: boolean;
  dead: boolean;
  known: boolean; // false when nobody can see this member's HP/MP
  hpPct: number;
  mpPct: number;
  hpText: string;
  mpText: string;
}

const pct = (value: number, max: number) => (max > 0 ? Math.min(100, (100 * value) / max) : 0);

@Component({
  selector: 'app-party-card',
  imports: [MatCardModule],
  templateUrl: './party-card.component.html',
  styleUrl: './party-card.component.scss',
})
export class PartyCardComponent {
  private readonly beats = inject(BeatService);

  /** One entry per party that at least one of our characters is in. */
  readonly parties = computed(() => {
    const chars = this.beats.characters();
    const byName = new Map(chars.map((c) => [c.name, c]));

    const groups = new Map<string, StatBeat[]>();
    for (const c of chars) {
      if (!c.party) continue;
      const list = groups.get(c.party) ?? [];
      list.push(c);
      groups.set(c.party, list);
    }

    return [...groups.entries()].map(([leader, members]) => {
      const seenBy = members.flatMap((m) => m.partyEntities ?? []);
      const names = new Set<string>();
      for (const m of members) names.add(m.name);
      for (const p of seenBy) names.add(p.name);

      const rows: PartyRow[] = [...names].map((name) => {
        const own = byName.get(name);
        const seen = seenBy.find((p) => p.name === name && (p.max_hp ?? 0) > 0);
        const src = own ?? seen;

        const hp = src?.hp ?? 0;
        const maxHp = src?.max_hp ?? 0;
        const mp = src?.mp ?? 0;
        const maxMp = src?.max_mp ?? 0;
        const known = maxHp > 0;

        return {
          name,
          leader: name === leader,
          dead: !!own?.rip,
          known,
          hpPct: pct(hp, maxHp),
          mpPct: pct(mp, maxMp),
          hpText: known ? `${Math.round(pct(hp, maxHp))}%` : '—',
          mpText: known && maxMp > 0 ? `${Math.round(pct(mp, maxMp))}%` : '—',
        };
      });

      rows.sort((a, b) => Number(b.leader) - Number(a.leader) || a.name.localeCompare(b.name));
      return { leader, rows };
    });
  });
}
