import { ItemInstance } from './stat-beat.model';

export interface BankItem extends ItemInstance {
    gName?: string; // display name
}

export interface BankSnapshot {
    gold: number;
    packs: Record<string, (BankItem | null)[]>; // "items0", "items1", ... one entry per slot
    at: number; // when the feed last got a snapshot
    by: string; // which character saw the bank
}