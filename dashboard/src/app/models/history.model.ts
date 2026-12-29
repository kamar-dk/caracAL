export interface GoldSampleRow {
  name: string;
  ts: number; // start of the time bucket, ms since 1970
  gold: number;
}

export interface HistoryReply {
  ok: boolean;
  error?: string;
  days?: number;
  bucketSeconds?: number;
  rows?: GoldSampleRow[];
}