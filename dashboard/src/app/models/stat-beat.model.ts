export interface StatBeat {
    name: string;
    hp: number;
    max_hp: number;
    mp: number;
    max_mp: number;
    gold: number;
    level?: number;
    map?: string;
    hunt?: { name: string; left: number; ms?: number } | null;
    [key: string]: unknown;
}