import { SettingsValues } from './settings.model';

/** Slim item as sent by the bot: slimItemInstance() */
export interface ItemInstance {
  name: string;
  level?: number;
  q?: number; // quantity
  p?: string; // special property, e.g. "shiny", "glitched"
  slot?: string; // only on gear entries
  stat_type?: string;
}

/** hpPot / mpPot: best potion type plus the total quantity across all stacks */
export interface PotSummary extends ItemInstance {
  q: number;
  showQuantity: true;
}

export interface TradeListing {
  slot: string; // "trade1" ...
  side: 'buy' | 'sell' | 'swap';
  name: string;
  showQuantity: boolean;
  price?: number;
  level?: number;
  q?: number;
  p?: string;
  want?: { name: string; level?: number; q?: number; p?: string };
}

/** Buffs and debuffs ("s"). A plain boolean for simple flags, an object when it has a timer. */
export type Condition =
  | boolean
  | {
    name: string;
    skin?: string;
    buff?: boolean;
    debuff?: boolean;
    ms?: number; // milliseconds left
    ims: number; // the condition's full duration
    f?: string; // who applied it (e.g. a merchant's mluck)
    [key: string]: unknown;
  };

/** Channeled actions ("c"): town teleport, revival, fishing */
export interface Channel {
  name: string;
  ims: number;
  ms?: number;
  f?: string;
}

/** Progress actions ("q"): upgrade, compound, exchange */
export interface Progress {
  name: string;
  ims: number;
  ms?: number;
  len?: number;
  num?: number; // inventory slot
}

export interface SkillCooldown {
  name: string;
  ms: number; // time left, 0 when ready
  total?: number; // full cooldown
}

export interface Hunt {
  name: string;
  left: number;
  ms?: number; // unverified: may not exist
}

export interface LootItem {
  time: string; // a Date on the bot, an ISO string by the time it reaches the dashboard
  name: string;
  gName: string; // display name from G
  gTitle?: string;
  q: number;
  level?: number;
  p?: string;
  looter?: string;
  [key: string]: unknown;
}

export interface PartyEntity {
  name: string;
  hp?: number;
  max_hp?: number;
  mp?: number;
  max_mp?: number;
}

/** What the bot reports about its current target (monster or player) */
export interface TargetEntity {
  id?: string;
  name?: string;
  mtype?: string;
  ctype?: string;
  rip?: boolean;
  hp?: number;
  max_hp?: number;
  mp?: number;
  max_mp?: number;
  level?: number;
  xp?: number;
  max_xp?: number;
  target?: string; // who the target is attacking
  s?: Record<string, Condition>;
  c?: Record<string, Channel>;
  q?: Record<string, Progress>;
  party?: string;
  x?: number;
  y?: number;
  real_x?: number;
  real_y?: number;
  map?: string;
  distance: number;
}

/** Minimap payload. Only present when enable_minimap is on AND the feed passes it on. */
export interface Minimap {
  lines: unknown[]; // wall segments, shape unverified
  markers: [number, number, string, string?, number?][]; // x, y, style, label?, hp fraction?
  trail: [number, number][];
  title: string;
  map: string;
  origin: [number, number];
  scale: number;
  width: number;
  height: number;
  vision: number[];
}

export interface StatBeat {
  // Identity
  id?: string;
  name: string;
  mtype?: string;
  ctype?: string; // class: warrior, mage, priest, ranger, rogue, paladin, merchant
  rip?: boolean; // dead
  level: number;
  party?: string;

  // Vitals
  hp: number;
  max_hp: number;
  mp: number;
  max_mp: number;
  xp: number;
  max_xp: number;

  // Position
  map: string;
  x?: number;
  y?: number;
  real_x?: number;
  real_y?: number;

  // Economy and multipliers
  gold: number;
  goldm?: number;
  luckm?: number;
  xpm?: number;
  stats?: Record<string, number>;
  rates?: { xpPerHour: number | null; goldPerHour: number | null; ttlu: number | null } | null;

  // Connection
  ping?: number;
  pings?: Record<string, number>; // unverified shape
  server_players?: number;

  // Buffs, channels, progress actions (absent when empty)
  s?: Record<string, Condition>;
  c?: Record<string, Channel>;
  q?: Record<string, Progress>;
  cooldowns?: Record<string, SkillCooldown>;

  // Inventory and gear
  items: (ItemInstance | null)[]; // one entry per inventory slot, null = empty
  favorites: ItemInstance[]; // weapon, offhand, best HP and MP potion
  gear: (ItemInstance | null)[]; // 16 slots in a fixed order, each with .slot
  trades: TradeListing[];
  trade_slots: number;
  isize?: number; // inventory size
  esize?: number; // empty inventory slots
  hpPot: PotSummary;
  mpPot: PotSummary;

  // Bank (counts only; no bank gold yet)
  bank_free_count: number;
  bank_used_count: number;
  bank_total_count: number;

  // Loot and hunt
  loot: LootItem[];
  chests: number;
  hunt: Hunt | null;

  // Combat. The `target` key is the target's entity (the character's own target id is overwritten)
  target?: TargetEntity;
  targetDps: number | null;
  targetDpsPersonal: number | null;
  targetDpsTotal: number | null;
  targetTtk: number | null; // seconds

  // Party and status
  partyEntities: PartyEntity[];
  current_status?: string;
  mmapInfo?: { left?: string; middle?: string; right?: string }; // unverified shape
  mmap?: Minimap;

  settings?: SettingsValues | null;
  effective?: Record<string, unknown> | null;
}
