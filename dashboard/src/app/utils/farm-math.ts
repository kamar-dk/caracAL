export interface Fighter {
  level: number;
  hp: number;
  attack: number;
  frequency: number;
  armor: number;
  resistance: number;
  apiercing: number;
  rpiercing: number;
  evasion: number; // percent
  crit: number;    // percent
  xpm: number;     // xp multiplier, 1 = normal
  damageType: 'physical' | 'magical';
}

export const DEFAULT_FIGHTER: Fighter = {
  level: 60, hp: 5000, attack: 100, frequency: 1, armor: 0, resistance: 0,
  apiercing: 0, rpiercing: 0, evasion: 0, crit: 0, xpm: 1, damageType: 'physical',
};

export const FIELDS: { key: Exclude<keyof Fighter, 'damageType'>; label: string }[] = [
  { key: 'level', label: 'Level' },
  { key: 'hp', label: 'Max HP' },
  { key: 'attack', label: 'Attack' },
  { key: 'frequency', label: 'Attack speed' },
  { key: 'armor', label: 'Armor' },
  { key: 'resistance', label: 'Resistance' },
  { key: 'apiercing', label: 'Armor piercing' },
  { key: 'rpiercing', label: 'Res. piercing' },
  { key: 'evasion', label: 'Evasion %' },
  { key: 'crit', label: 'Crit %' },
  { key: 'xpm', label: 'XP multiplier' },
];

/** Straight port of the game's damage_multiplier(defense). */
export function damageMultiplier(d: number): number {
  const band = (from: number, w: number) => Math.max(0, Math.min(100, d - from)) * w;
  const reduction =
    band(0, 0.001) + band(100, 0.001) + band(200, 0.00095) + band(300, 0.0009) +
    band(400, 0.00082) + band(500, 0.0007) + band(600, 0.0006) + band(700, 0.0005) +
    Math.max(0, d - 800) * 0.0004;
  const bonus =
    Math.max(0, Math.min(50, 0 - d)) * 0.001 +
    Math.max(0, Math.min(50, -50 - d)) * 0.00075 +
    Math.max(0, Math.min(50, -100 - d)) * 0.0005 +
    Math.max(0, -150 - d) * 0.00025;
  return Math.min(1.32, Math.max(0.05, 1 - reduction + bonus));
}

export type Verdict = 'safe' | 'risky' | 'deadly';

export interface FarmRow {
  id: string;
  name: string;
  maps: string;
  hp: number;
  ttk: number;          // seconds to kill
  takenPerKill: number; // damage you take per kill, 1v1
  hitsToDie: number;
  xpPerKill: number;
  xpPerHour: number;
  verdict: Verdict;
}

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0);

export function assess(
  id: string,
  m: Record<string, number | string | boolean>,
  spawns: { map: string; count?: number }[],
  me: Fighter,
  overheadSec: number,
  maxLossPct: number,
): FarmRow {
  // what you do to it
  const myDefense = me.damageType === 'magical'
    ? num(m['resistance']) - me.rpiercing
    : num(m['armor']) - me.apiercing;
  const myHit = me.attack * damageMultiplier(myDefense) * (1 + me.crit / 100);
  const myDps = myHit * me.frequency;
  const hp = num(m['hp']);
  const ttk = myDps > 0 ? hp / myDps : Infinity;

  // what it does to you
  const magical = m['damage_type'] === 'magical';
  const monsterHit = num(m['attack']) * damageMultiplier(magical ? me.resistance : me.armor);
  const dodge = magical ? 0 : Math.min(me.evasion, 95) / 100;
  const monsterDps = monsterHit * (1 - dodge) * num(m['frequency']);
  const takenPerKill = monsterDps * ttk;
  const hitsToDie = monsterHit > 0 ? Math.ceil(me.hp / monsterHit) : Infinity;

  // reward
  const xpPerKill = num(m['xp']) * (me.xpm || 1);
  const killsPerHour = isFinite(ttk) ? 3600 / (ttk + overheadSec) : 0;

  let verdict: Verdict = 'safe';
  if (takenPerKill >= me.hp || hitsToDie <= 2) verdict = 'deadly';
  else if (takenPerKill > me.hp * (maxLossPct / 100) || hitsToDie <= 4) verdict = 'risky';

  return {
    id,
    name: String(m['name'] ?? id),
    maps: spawns.map((s) => s.map).join(', '),
    hp, ttk, takenPerKill, hitsToDie, xpPerKill,
    xpPerHour: xpPerKill * killsPerHour,
    verdict,
  };
}
