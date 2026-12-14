/** [killsNeeded, type, stat, amount], e.g. [100, 'stat', 'hp', 10] */
export type AchievementTier = [need: number, type: string, stat: string, amount: number];

export interface AchievementDef {
  name?: string;
  achievements: AchievementTier[];
}

export interface CharacterKills {
  monsters: Record<string, number>;
  max: Record<string, [number, string]>; // best kills across characters: [count, character]
  at: number;
}

export interface AchievementsSnapshot {
  defs: Record<string, AchievementDef>;
  characters: Record<string, CharacterKills>;
}

export interface SpritePicture {
  file: string;
  rows: number;
  columns: number;
  col: number;
  row: number;
  grid?: boolean; // true: the cell holds 3x4 frames (3 across, 4 directions down)
}

export interface AchievementDef {
  name?: string;
  achievements: AchievementTier[];
  picture?: SpritePicture | null;
}
