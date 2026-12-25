export interface DropEntry {
  count: number; // how many times it dropped
  qty: number; // total quantity (differs from count for stackables)
}

export interface DropBucket {
  kills: number;
  items: Record<string, DropEntry>; // key is the item name, or "name:title" for shiny/glitched etc.
}

export interface DropMonster {
  luck: Record<string, DropBucket>; // luck multiplier, e.g. "1.52"
}

export interface DropsSnapshot {
  version: number;
  since: string;
  monsters: Record<string, DropMonster>;
}