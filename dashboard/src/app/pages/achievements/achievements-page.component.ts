import { Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { BeatService } from '../../services/beat.service';
import { AchievementsSnapshot, SpritePicture } from '../../models/achievements.model';
import { MonsterPictureComponent } from '../../components/monster-picture/monster-picture.component';

interface TierRow {
  need: number;
  stat: string;
  amount: number;
  done: boolean;
}

interface Row {
  mtype: string;
  name: string;
  kills: number;
  holder: string;
  picture: SpritePicture | null | undefined;
  tiers: TierRow[];
  nextPct: number; // for sorting: progress to the next tier, -1 when all are done
}

@Component({
  selector: 'app-achievements-page',
  imports: [DecimalPipe, MatCardModule, MonsterPictureComponent],
  templateUrl: './achievements-page.component.html',
  styleUrl: './achievements-page.component.scss',
})
export class AchievementsPageComponent {
  private readonly service = inject(BeatService);

  readonly snapshot = this.service.achievements;

  /** Best kill count per monster across all characters, and who holds it. */
  private readonly best = computed(() => {
    const snap = this.snapshot();
    const out: Record<string, { kills: number; holder: string }> = {};
    if (!snap) return out;

    for (const [name, c] of Object.entries(snap.characters)) {
      for (const [mtype, kills] of Object.entries(c.monsters ?? {})) {
        if (kills > (out[mtype]?.kills ?? 0)) out[mtype] = { kills, holder: name };
      }
      for (const [mtype, entry] of Object.entries(c.max ?? {})) {
        if (!Array.isArray(entry)) continue;
        const [kills, holder] = entry;
        if (kills > (out[mtype]?.kills ?? 0)) out[mtype] = { kills, holder };
      }
    }
    return out;
  });

  /** One card per monster anyone has killed, closest to its next tier first. */
  readonly rows = computed<Row[]>(() => {
    const snap = this.snapshot();
    if (!snap) return [];
    const best = this.best();

    const rows: Row[] = [];
    for (const [mtype, def] of Object.entries(snap.defs)) {
      const entry = best[mtype];
      if (!entry || entry.kills <= 0) continue;

      const k = entry.kills;
      const tiers = [...def.achievements]
        .sort((a, b) => a[0] - b[0])
        .map(([need, , stat, amount]) => ({ need, stat, amount, done: k >= need }));
      const next = tiers.find((t) => !t.done);

      rows.push({
        mtype,
        name: def.name ?? mtype,
        kills: Math.floor(k),
        holder: entry.holder,
        picture: def.picture,
        tiers,
        nextPct: next ? Math.min(100, (k / next.need) * 100) : -1,
      });
    }
    return rows.sort((a, b) => b.nextPct - a.nextPct);
  });

  /** Total stat bonuses from every completed tier, the same for all characters. */
  readonly bonuses = computed(() => {
    const snap = this.snapshot() as AchievementsSnapshot | null;
    if (!snap) return [];
    const best = this.best();

    const totals: Record<string, number> = {};
    for (const [mtype, def] of Object.entries(snap.defs)) {
      const k = best[mtype]?.kills ?? 0;
      for (const [need, type, stat, amount] of def.achievements) {
        if (type === 'stat' && k >= need) totals[stat] = (totals[stat] ?? 0) + amount;
      }
    }
    return Object.entries(totals)
      .map(([stat, amount]) => ({ stat, amount }))
      .sort((a, b) => a.stat.localeCompare(b.stat));
  });
}
