import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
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

interface NextTier {
  need: number;
  stat: string;
  amount: number;
}

interface Row {
  mtype: string;
  name: string;
  kills: number;
  holder: string;
  picture: SpritePicture | null | undefined;
  tiers: TierRow[];
  next: NextTier | null; // null when every tier is done
  left: number; // kills missing for the next tier
  segmentPct: number; // progress between the previous tier and the next one, -1 when all are done
  segmentText: number; // the same, rounded down
}

@Component({
  selector: 'app-achievements-page',
  imports: [DecimalPipe, NgTemplateOutlet, MatCardModule, MonsterPictureComponent],
  templateUrl: './achievements-page.component.html',
  styleUrl: './achievements-page.component.scss',
})
export class AchievementsPageComponent {
  private readonly service = inject(BeatService);

  readonly snapshot = this.service.achievements;

  /** '' = best across all characters, otherwise one character's name. */
  readonly selected = signal('');

  /** The selected character, or '' when none is chosen or it has gone away. */
  readonly only = computed(() => {
    const s = this.selected();
    return s && this.snapshot()?.characters[s] ? s : '';
  });

  readonly characterNames = computed(() =>
    Object.keys(this.snapshot()?.characters ?? {}).sort((a, b) => a.localeCompare(b)),
  );

  /** Kill count per monster, and who holds it: the best across all characters, or one character's own. */
  private readonly best = computed(() => {
    const snap = this.snapshot();
    const out: Record<string, { kills: number; holder: string }> = {};
    if (!snap) return out;
    const only = this.only();

    for (const [name, c] of Object.entries(snap.characters)) {
      if (only && name !== only) continue;

      for (const [mtype, kills] of Object.entries(c.monsters ?? {})) {
        if (kills > (out[mtype]?.kills ?? 0)) out[mtype] = { kills, holder: name };
      }

      // "max" holds the best across all characters, so it doesn't belong in a single-character view
      if (only) continue;
      for (const [mtype, entry] of Object.entries(c.max ?? {})) {
        if (!Array.isArray(entry)) continue;
        const [kills, holder] = entry;
        if (kills > (out[mtype]?.kills ?? 0)) out[mtype] = { kills, holder };
      }
    }
    return out;
  });

  /** One row per monster with kills, sorted by name. */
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

      const nextIndex = tiers.findIndex((t) => !t.done);
      const nextTier = nextIndex >= 0 ? tiers[nextIndex] : null;
      const prevNeed = nextIndex > 0 ? tiers[nextIndex - 1].need : 0;

      let segmentPct = -1;
      if (nextTier) {
        const span = nextTier.need - prevNeed;
        segmentPct = span > 0 ? Math.min(100, Math.max(0, ((k - prevNeed) / span) * 100)) : 0;
      }

      rows.push({
        mtype,
        name: def.name ?? mtype,
        kills: Math.floor(k),
        holder: entry.holder,
        picture: def.picture,
        tiers,
        next: nextTier ? { need: nextTier.need, stat: nextTier.stat, amount: nextTier.amount } : null,
        left: nextTier ? Math.ceil(nextTier.need - k) : 0,
        segmentPct,
        segmentText: Math.floor(Math.max(segmentPct, 0)),
      });
    }
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  });

  /** The monsters furthest along between their previous and next tier. */
  readonly closestByProgress = computed(() =>
    this.rows()
      .filter((r) => r.next)
      .sort((a, b) => b.segmentPct - a.segmentPct)
      .slice(0, 6),
  );

  /** The monsters with the fewest kills missing for their next tier. */
  readonly closestByKills = computed(() =>
    this.rows()
      .filter((r) => r.next)
      .sort((a, b) => a.left - b.left)
      .slice(0, 6),
  );

  /** Total stat bonuses from every completed tier. */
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
