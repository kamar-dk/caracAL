export interface ItemDef {
  id: string;
  name: string;
  type?: string;
  grades?: number[];
  upgrade?: Record<string, number>;
  compound?: Record<string, number>;
  legacy?: Record<string, number | null>;
  stat?: number;
  attack?: number;
  armor?: number;
  tier?: number;
  wtype?: string;
  g?: number;
  [key: string]: any;
}

export interface ItemData {
  items: Record<string, ItemDef>;
  titles: Record<string, Record<string, any>>;
  doublehand: string[];
}