import { Component, input, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { StatBeat } from '../../models/stat-beat.model';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { ItemGridDialogComponent } from '../item-grid-dialog/item-grid-dialog.component';
import { formatMs } from '../../utils/item-display';
import { SkinIconComponent } from '../skin-icon/skin-icon.component';
import { HuntProgressService } from '../../services/hunt-progress.service';

type BuffKind = 'debuff' | 'buff' | 'condition';

const BUFF_ORDER: BuffKind[] = ['debuff', 'buff', 'condition'];
const BUFF_TITLES: Record<BuffKind, string> = {
  debuff: 'Debuffs',
  buff: 'Buffs',
  condition: 'Conditions',
};

const STAT_LABELS: [key: string, label: string][] = [
  ['attack', 'Attack'],
  ['frequency', 'Atk speed'],
  ['range', 'Range'],
  ['speed', 'Move speed'],
  ['armor', 'Armor'],
  ['resistance', 'Resist'],
  ['evasion', 'Evasion'],
  ['reflection', 'Reflect'],
  ['crit', 'Crit'],
  ['critdamage', 'Crit dmg'],
  ['lifesteal', 'Lifesteal'],
  ['manasteal', 'Manasteal'],
  ['apiercing', 'A. pierce'],
  ['rpiercing', 'R. pierce'],
];

@Component({
  selector: 'app-character-card',
  imports: [DecimalPipe, MatCardModule, SkinIconComponent],
  templateUrl: './character-card.component.html',
  styleUrl: './character-card.component.scss',
})
export class CharacterCardComponent {
  private readonly dialog = inject(MatDialog);
  private readonly hunts = inject(HuntProgressService);
  readonly beat = input.required<StatBeat>();

  readonly inv = computed(() => {
    const b = this.beat();
    const total = b.isize ?? 0;
    const empty = b.esize ?? 0;
    return { used: total - empty, total };
  });

  readonly gear = computed(() => {
    const slots = this.beat().gear ?? [];
    return {
      used: slots.filter((s) => s !== null).length,
      total: slots.length || 16,
    };
  });

  readonly shop = computed(() => {
    const b = this.beat();
    const used = b.trades.length;
    const slots = b.trade_slots as unknown;
    const total = Array.isArray(slots) ? slots.length : typeof slots === 'number' ? slots : 16;
    const pct = total > 0 ? (used / total) * 100 : 0;
    return { used, total, pct };
  });

  /** Kills the current hunt started with (never less than what is left). */
  readonly huntTotal = computed(() => {
    const beat = this.beat();
    const h = beat.hunt;
    if (!h) return 0;
    const known = this.hunts.totals()[beat.name];
    return Math.max(known?.name === h.name ? known.total : h.left, h.left, 1);
  });

  /** Conditions split into debuffs, buffs and other conditions, in that order. */
  readonly buffGroups = computed(() => {
    const s = this.beat().s ?? {};
    const items = Object.entries(s).flatMap(([key, c]) => {
      if (typeof c !== 'object') return []; // plain true/false flags
      const timed = c.ms !== undefined;
      const kind: BuffKind = c.debuff ? 'debuff' : c.buff ? 'buff' : 'condition';
      const pct = timed && c.ims > 0 ? (c.ms! / c.ims) * 100 : 100;
      return [
        { key, kind, label: c.name || key, skin: c.skin ?? key, pct, time: timed ? formatMs(c.ms!) : '∞' },
      ];
    });

    return BUFF_ORDER.map((kind) => ({
      kind,
      title: BUFF_TITLES[kind],
      items: items.filter((i) => i.kind === kind).sort((a, b) => a.label.localeCompare(b.label)),
    })).filter((g) => g.items.length > 0);
  });

  /** Skill cooldowns as timer bars. The merchant also sees "Ready" for skills off cooldown. */
  readonly cooldowns = computed(() => {
    const beat = this.beat();
    const isMerchant = beat.ctype === 'merchant';
    return Object.entries(beat.cooldowns ?? {})
      .filter(([, c]) => c.ms > 0 || isMerchant)
      .map(([key, c]) => {
        const waiting = c.ms > 0;
        const pct = waiting && c.total && c.total > 0 ? Math.min(100, 100 - (c.ms / c.total) * 100) : 100;
        return {
          key,
          label: c.name,
          kind: waiting ? 'cooldown' : 'ready',
          pct,
          time: waiting ? formatMs(c.ms) : 'Ready',
        };
      });
  });

  /** Only the stats the bot actually sent, in a fixed order. */
  readonly stats = computed(() => {
    const s = this.beat().stats ?? {};
    return STAT_LABELS.filter(([key]) => s[key] !== undefined).map(([key, label]) => ({
      key,
      label,
      value: s[key],
    }));
  });

  huntDone(): number {
    const h = this.beat().hunt;
    return h ? this.huntTotal() - h.left : 0;
  }

  pct(value: number, max: number): number {
    return max > 0 ? Math.min(100, (100 * value) / max) : 0;
  }

  pctText(value: number, max: number): number {
    return Math.floor(this.pct(value, max));
  }

  openGrid(kind: 'inventory' | 'gear' | 'trades') {
    this.dialog.open(ItemGridDialogComponent, {
      data: { name: this.beat().name, kind },
      maxWidth: '95vw',
    });
  }
}
