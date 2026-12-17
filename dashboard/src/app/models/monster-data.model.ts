export interface MonsterData {
  monsters: Record<string, Record<string, number | string | boolean>>;
  spawns: Record<string, { map: string; count?: number }[]>;
}
