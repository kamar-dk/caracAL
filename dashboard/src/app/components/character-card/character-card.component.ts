import { Component, input, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Condition, StatBeat } from '../../models/stat-beat.model';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { ItemGridDialogComponent } from '../item-grid-dialog/item-grid-dialog.component';
import { formatMs } from '../../utils/item-display';
import { SkinIconComponent } from '../skin-icon/skin-icon.component';
import { MinimapComponent } from '../minimap/minimap.component';
import { HuntProgressService } from '../../services/hunt-progress.service';
import { BeatService } from '../../services/beat.service';
import { LootDialogComponent } from '../loot-dialog/loot-dialog.component';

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

const CONDITION_META = new Set(['name', 'skin', 'buff', 'debuff', 'duration', 'explanation', 'ms', 'ims', 'f', 'ex', 'sn', 'id']);

const EFFECT_LABELS = new Map<string, string>([
  ...STAT_LABELS,
  ['luck', 'Luck'], ['gold', 'Gold'], ['xp', 'XP'], ['hp', 'HP'], ['mp', 'MP'],
  ['int', 'Int'], ['str', 'Str'], ['dex', 'Dex'], ['vit', 'Vit'], ['for', 'For'],
]);

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

/** Shown when nothing is targeted, with the same shape as a real target so the layout keeps its height. */
const NO_TARGET = {
  active: false,
  name: 'No target',
  level: undefined as number | undefined,
  mtype: '',
  focus: '',
  distance: '',
  map: '',
  coords: '',
  hpPct: 0,
  hpText: '',
  hasMp: false,
  mpPct: 0,
  mpText: '',
  dpsYou: '',
  dpsAll: '',
  ttk: '',
};

@Component({
  selector: 'app-character-card',
  imports: [DecimalPipe, MatCardModule, SkinIconComponent, MinimapComponent],
  templateUrl: './character-card.component.html',
  styleUrl: './character-card.component.scss',
})
export class CharacterCardComponent {
  private readonly dialog = inject(MatDialog);
  private readonly hunts = inject(HuntProgressService);
  private readonly beats = inject(BeatService);
  readonly beat = input.required<StatBeat>();

  readonly minimap = computed(() => this.beats.minimaps()[this.beat().name]);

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
        { key, kind, label: c.name || key, skin: c.skin ?? key, pct, time: timed ? formatMs(c.ms!) : '∞', tip: this.conditionTip(key, c) },
      ];
    });

    return BUFF_ORDER.map((kind) => ({
      kind,
      title: BUFF_TITLES[kind],
      items: items.filter((i) => i.kind === kind).sort((a, b) => a.label.localeCompare(b.label)),
    })).filter((g) => g.items.length > 0);
  });

    /** Channeled actions (town teleport, revival, fishing) and progress actions (upgrade, compound, exchange). */
  readonly activities = computed(() => {
    const b = this.beat();

    const bar = (
      key: string,
      kind: 'channel' | 'progress',
      label: string,
      ms: number | undefined,
      ims: number,
    ) => ({
      key: `${kind}-${key}`,
      kind,
      label,
      // fills up as the action progresses; full when there is no timer to go by
      pct: ms !== undefined && ims > 0 ? Math.min(100, Math.max(0, 100 - (ms / ims) * 100)) : 100,
      time: ms !== undefined ? formatMs(ms) : '',
    });

    const channels = Object.entries(b.c ?? {}).map(([key, c]) =>
      bar(key, 'channel', c.name || key, c.ms, c.ims),
    );

    const progress = Object.entries(b.q ?? {}).map(([key, p]) => {
      // num is the inventory slot of the item being upgraded or compounded
      const item = p.num !== undefined ? b.items?.[p.num] : null;
      const what = item ? ` ${item.name}${item.level ? ` +${item.level}` : ''}` : '';
      return bar(key, 'progress', `${p.name || key}${what}`, p.ms, p.ims);
    });

    return [...channels, ...progress];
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

  /** The monster (or player) the character has targeted, ready to display. */
  readonly target = computed(() => {
    const b = this.beat();
    const t = b.target;
    if (!t) return NO_TARGET;

    const hp = t.hp ?? 0;
    const maxHp = t.max_hp ?? 0;
    const mp = t.mp ?? 0;
    const maxMp = t.max_mp ?? 0;
    const dist = t.distance;
    const personal = b.targetDpsPersonal;
    const total = b.targetDpsTotal;
    const ttk = b.targetTtk;

    return {
      active: true,
      name: t.name ?? t.mtype ?? '?',
      level: t.level,
      mtype: t.mtype ?? '',
      focus: t.rip ? '💀' : (t.target ?? ''),
      distance: dist === undefined ? '' : dist >= 9999999 ? '∞' : `${Math.round(dist)} px`,
      map: t.map ?? '',
      coords:
        t.real_x !== undefined && t.real_y !== undefined
          ? `${Math.round(t.real_x)}, ${Math.round(t.real_y)}`
          : '',
      hpPct: this.pct(hp, maxHp),
      hpText: `${compact.format(hp)} / ${compact.format(maxHp)}`,
      hasMp: maxMp > 0,
      mpPct: this.pct(mp, maxMp),
      mpText: `${compact.format(mp)} / ${compact.format(maxMp)}`,
      dpsYou: personal ? compact.format(personal) : '',
      dpsAll: total ? compact.format(total) : '',
      ttk: ttk && ttk > 0 ? formatMs(ttk * 1000) : '',
    };
  });

  readonly rates = computed(() => {
    const r = this.beat().rates;
    if (!r) return null;
    return {
      xp: r.xpPerHour === null ? ' ' : compact.format(r.xpPerHour),
      gold: r.goldPerHour === null ? ' ' : compact.format(r.goldPerHour),
      ttlu: r.ttlu === null ? ' ' : formatMs(r.ttlu),
    };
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

  modifierPct(value: number | undefined) {
    if (value == undefined) return `0%`;
    return `${Number((value * 100).toFixed(1))}%`;
}

  openGrid(kind: 'inventory' | 'gear' | 'trades') {
    this.dialog.open(ItemGridDialogComponent, {
      data: { name: this.beat().name, kind },
      maxWidth: '95vw',
    });
  }

  openLoot() {
    this.dialog.open(LootDialogComponent, {
      data: { name: this.beat().name },
      width: '560px',
    });
  }

  /** Tooltip text for a buff: name, the game's explanation, who applied it, and every numeric effect. */
  private conditionTip(key: string, c: Exclude<Condition, boolean>): string {
    const def = (this.beats.conditionData()?.[key] ?? {}) as Record<string, unknown>;
    const lines: string[] = [c.name || key];

    const explanation = def['explanation'];
    if (typeof explanation === 'string') lines.push(explanation);
    if (c.f) lines.push(`From ${c.f}`);

    // The beat's own values win, because auras carry their numbers there
    for (const [k, v] of Object.entries({ ...def, ...c })) {
      if (CONDITION_META.has(k) || typeof v !== 'number') continue;
      lines.push(`${EFFECT_LABELS.get(k) ?? k}: ${v > 0 ? '+' : ''}${v}`);
    }
    return lines.join('\n');
  }
}
