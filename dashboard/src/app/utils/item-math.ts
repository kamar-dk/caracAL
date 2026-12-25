import { ItemData, ItemDef } from '../models/item-data.model';

export interface ItemRef {
  name: string;
  level?: number;
  p?: string | null;
  stat_type?: string;
  q?: number;
}

const ZERO_KEYS = [
  'gold','luck','xp','int','str','dex','vit','for','charisma','cuteness','awesomeness','bling',
  'hp','mp','attack','damage','range','armor','incdmgamp','resistance','pnresistance','firesistance',
  'fzresistance','phresistance','stresistance','stun','blast','explosion','breaks','stat','speed',
  'level','evasion','miss','reflection','lifesteal','manasteal','attr0','attr1','rpiercing','apiercing',
  'crit','critdamage','dreturn','frequency','mp_cost','mp_reduction','output','courage','mcourage','pcourage',
];

const MULT: Record<string, number> = {
  gold: 0.5, luck: 1, xp: 0.5, int: 1, str: 1, dex: 1, vit: 1, for: 1,
  armor: 2.25, resistance: 2.25, speed: 0.325, evasion: 0.325, reflection: 0.15,
  lifesteal: 0.15, manasteal: 0.04, rpiercing: 2.25, apiercing: 2.25, crit: 0.125,
  dreturn: 0.5, frequency: 0.325, mp_cost: -0.6, output: 0.175,
};

const NO_ROUND = new Set([
  'evasion','miss','reflection','dreturn','lifesteal','manasteal','attr0','attr1',
  'crit','critdamage','set','class','breaks',
]);

/** Port of the game's calculate_item_properties (without class/map variants). */
export function calcItem(item: ItemRef, data: ItemData): Record<string, any> | null {
  const def: ItemDef | undefined = data.items[item.name];
  if (!def) return null;

  const prop: Record<string, any> = {};
  for (const k of ZERO_KEYS) prop[k] = 0;
  prop['set'] = null;
  prop['class'] = null;

  const level = item.level || 0;

  if (item.p === 'shiny') {
    if (def.attack) {
      prop['attack'] += 4;
      if (data.doublehand.includes(def.wtype ?? '')) prop['attack'] += 3;
    } else if (def.stat) {
      prop['stat'] += 2;
    } else if (def.armor) {
      prop['armor'] += 12;
      prop['resistance'] += 10;
    } else {
      prop['dex'] += 1; prop['int'] += 1; prop['str'] += 1;
    }
  } else if (item.p === 'glitched') {
    // random +1 str/int/dex in the game, so nothing fixed to show
  } else if (item.p && data.titles[item.p]) {
    const t = data.titles[item.p];
    for (const k in t) if (k in prop && typeof t[k] === 'number') prop[k] += t[k];
  }

  const uDef = def.upgrade || def.compound;
  if (uDef) {
    prop['level'] = level;
    for (let i = 1; i <= level; i++) {
      let m = 1;
      if (def.upgrade) {
        if (i === 7) m = 1.25;
        if (i === 8) m = 1.5;
        if (i === 9) m = 2;
        if (i === 10) m = 3;
        if (i === 11) m = 1.25;
        if (i === 12) m = 1.25;
      } else {
        if (i === 5) m = 1.25;
        if (i === 6) m = 1.5;
        if (i === 7) m = 2;
        if (i >= 8) m = 3;
      }
      for (const k in uDef) {
        if (k === 'stat') prop[k] = (prop[k] ?? 0) + Math.round(uDef[k] * m);
        else prop[k] = (prop[k] ?? 0) + uDef[k] * m;
        if (k === 'stat' && i >= 7) prop['stat']++;
      }
    }
  }

  if (level === 10 && prop['stat'] && def.tier && def.tier >= 3) prop['stat'] += 2;

  for (const k in def) {
    if (prop[k] === null) prop[k] = def[k];
    else if (prop[k] !== undefined && typeof def[k] === 'number') prop[k] += def[k];
  }

  if (item.p === 'legacy' && def.legacy) {
    for (const k in def.legacy) {
      if (def.legacy[k] === null) delete prop[k];
      else prop[k] = (prop[k] ?? 0) + (def.legacy[k] as number);
    }
  }

  for (const k in prop) {
    if (!NO_ROUND.has(k) && typeof prop[k] === 'number') prop[k] = Math.round(prop[k]);
  }

  if (def.stat && item.stat_type) {
    prop[item.stat_type] = (prop[item.stat_type] ?? 0) + prop['stat'] * (MULT[item.stat_type] ?? 1);
    prop['stat'] = 0;
  }
  return prop;
}

/** Keys that hold objects inside an item definition but are not map variants. */
const NOT_MAP_KEYS = new Set(['upgrade', 'compound', 'legacy', 'class', 'gives', 'craft', 'set']);

/** The multiplier the game applies to the bonus of upgrade/compound step i. */
function levelMultiplier(isUpgrade: boolean, i: number): number {
  if (isUpgrade) {
    if (i === 7) return 1.25;
    if (i === 8) return 1.5;
    if (i === 9) return 2;
    if (i === 10) return 3;
    if (i === 11) return 1.25;
    if (i === 12) return 1.25;
    return 1;
  }
  if (i === 5) return 1.25;
  if (i === 6) return 1.5;
  if (i === 7) return 2;
  if (i >= 8) return 3;
  return 1;
}

export interface MapVariant {
  map: string;
  prop: Record<string, number>;
}

/**
 * Extra stats an item gives only on a certain map, e.g. Ice Skates in winterland:
 * def.winterland = { speed: 25, upgrade: { speed: 1 } }
 */
export function calcMapVariants(item: ItemRef, data: ItemData): MapVariant[] {
  const def: ItemDef | undefined = data.items[item.name];
  if (!def) return [];

  const level = item.level || 0;
  const variants: MapVariant[] = [];

  for (const [map, value] of Object.entries(def)) {
    if (NOT_MAP_KEYS.has(map) || !value || typeof value !== 'object' || Array.isArray(value)) continue;
    const variant = value as Record<string, any>;

    const prop: Record<string, number> = {};
    for (const k of Object.keys(variant)) {
      if (ZERO_KEYS.includes(k) && typeof variant[k] === 'number') prop[k] = variant[k];
    }
    if (Object.keys(prop).length === 0) continue; // not a map variant (for example class variants)

    const isUpgrade = !!variant['upgrade'];
    const uDef: Record<string, any> | undefined = variant['upgrade'] || variant['compound'];
    if (uDef) {
      for (let i = 1; i <= level; i++) {
        const m = levelMultiplier(isUpgrade, i);
        for (const k in uDef) {
          if (k === 'stat' || typeof uDef[k] !== 'number') continue;
          prop[k] = (prop[k] ?? 0) + uDef[k] * m;
        }
      }
    }

    for (const k in prop) {
      if (!NO_ROUND.has(k)) prop[k] = Math.round(prop[k]);
    }
    variants.push({ map, prop });
  }
  return variants;
}

export type StatFmt = 'plain' | 'plus' | 'pct' | 'pluspct';

export interface StatRow { key: string; label: string; color: string; fmt: StatFmt; }

/** Display order, labels and colours. Rows whose value is 0 are skipped. */
export const STAT_ROWS: StatRow[] = [
  { key: 'attack',      label: 'Attack',           color: '#ff6b6b', fmt: 'plain' },
  { key: 'range',       label: 'Range',            color: '#d0d0d0', fmt: 'plain' },
  { key: 'frequency',   label: 'Attack speed',     color: '#2fd4b0', fmt: 'plus' },
  { key: 'str',         label: 'Strength',         color: '#ff8a5b', fmt: 'plain' },
  { key: 'int',         label: 'Intelligence',     color: '#5b8cff', fmt: 'plain' },
  { key: 'dex',         label: 'Dexterity',        color: '#5bd96b', fmt: 'plain' },
  { key: 'vit',         label: 'Vitality',         color: '#ff5b8a', fmt: 'plain' },
  { key: 'for',         label: 'Fortitude',        color: '#c9a45b', fmt: 'plain' },
  { key: 'hp',          label: 'HP',               color: '#ff5b5b', fmt: 'plus' },
  { key: 'mp',          label: 'MP',               color: '#5b8cff', fmt: 'plus' },
  { key: 'armor',       label: 'Armor',            color: '#9aa0a6', fmt: 'plain' },
  { key: 'resistance',  label: 'Resistance',       color: '#8e7be0', fmt: 'plain' },
  { key: 'speed',       label: 'Speed',            color: '#2fd4b0', fmt: 'plus' },
  { key: 'evasion',     label: 'Evasion',          color: '#2fd4b0', fmt: 'pct' },
  { key: 'miss',        label: 'Miss',             color: '#9aa0a6', fmt: 'pct' },
  { key: 'reflection',  label: 'Reflection',       color: '#8e7be0', fmt: 'pct' },
  { key: 'lifesteal',   label: 'Lifesteal',        color: '#ff5b8a', fmt: 'pct' },
  { key: 'manasteal',   label: 'Manasteal',        color: '#5b8cff', fmt: 'pct' },
  { key: 'crit',        label: 'Critical',         color: '#ffb84d', fmt: 'pct' },
  { key: 'critdamage',  label: 'Crit damage',      color: '#ffb84d', fmt: 'pct' },
  { key: 'dreturn',     label: 'Damage return',    color: '#8e7be0', fmt: 'pct' },
  { key: 'rpiercing',   label: 'Resistance pierce', color: '#8e7be0', fmt: 'plain' },
  { key: 'apiercing',   label: 'Armor pierce',     color: '#9aa0a6', fmt: 'plain' },
  { key: 'mp_cost',     label: 'MP cost',          color: '#5b8cff', fmt: 'plain' },
  { key: 'output',      label: 'Output',           color: '#d0d0d0', fmt: 'pct' },
  { key: 'luck',        label: 'Luck',             color: '#5bd96b', fmt: 'pluspct' },
  { key: 'gold',        label: 'Gold',             color: '#ffd24d', fmt: 'pluspct' },
  { key: 'xp',          label: 'XP',               color: '#5bd96b', fmt: 'pluspct' },
];

export function formatStat(v: number, fmt: StatFmt): string {
  const n = Math.round(v * 100) / 100;
  const sign = n > 0 ? '+' : '';
  switch (fmt) {
    case 'plus': return `${sign}${n}`;
    case 'pct': return `${n}%`;
    case 'pluspct': return `${sign}${n}%`;
    default: return `${n}`;
  }
}

const TITLE_FALLBACK: Record<string, string> = { shiny: 'Shiny', glitched: 'Glitched', legacy: 'Legacy' };

export function titleOf(p: string | null | undefined, data: ItemData): string {
  if (!p) return '';
  return data.titles[p]?.['title'] ?? TITLE_FALLBACK[p] ?? p;
}

/** Guess: number of thresholds in def.grades that the level reaches (1 = High, 2 = Rare, ...). */
const GRADE_NAMES = ['', 'High', 'Rare', 'Legendary', 'Celestial'];

export function gradeOf(def: ItemDef, level: number): string {
  if (!def.upgrade && !def.compound) return '';
  const reached = (def.grades ?? []).filter(g => level >= g).length;
  return GRADE_NAMES[reached] ?? '';
}