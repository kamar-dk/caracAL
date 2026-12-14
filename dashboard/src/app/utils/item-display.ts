import { AtlasItem } from '../models/atlas.model';

export const TITLE_BORDER: Record<string, string> = {
  festive: '#79ff7e',
  firehazard: '#f79b11',
  glitched: '#6b7280',
  gooped: '#64B867',
  legacy: '#ffffff',
  lucky: '#00f3ff',
  shiny: '#99b2d8',
  superfast: '#c681dc',
};

/** Upgradable items show 10/11/12 as X/Y/Z, compounds 5/6/7 as V/S/R. */
export function levelText(g: AtlasItem | undefined, level: number | undefined): string | undefined {
  if (!g || !level) return undefined;
  if (g.upgrade) {
    const c = Math.min(level, 13);
    if (c === 12) return 'Z';
    if (c === 11) return 'Y';
    if (c === 10) return 'X';
    return String(c);
  }
  if (g.compound) {
    const c = Math.min(level, 7);
    if (c === 7) return 'R';
    if (c === 6) return 'S';
    if (c === 5) return 'V';
    return String(c);
  }
  return undefined;
}

export function levelColor(g: AtlasItem | undefined, level: number | undefined): string {
  if (g?.compound) {
    if (level === 4) return '#FFC949';
    if (level === 5) return '#B753C7';
  } else if (g?.upgrade && level !== undefined) {
    if (level === 8) return '#FFC949';
    if (level === 9) return '#E64D31';
    if (level >= 10) return '#B753C7';
  }
  return '#d1d5db';
}

/** 1700 -> "1.7k", 10000 -> "10.0k" */
export function abbreviate(n: number): string {
  const symbols = ['', 'k', 'M', 'G', 'T', 'P', 'E'];
  const tier = (Math.log10(Math.abs(n)) / 3) | 0;
  if (tier === 0) return String(n);
  return (n / Math.pow(10, tier * 3)).toFixed(1) + (symbols[tier] ?? '');
}

export function formatMs(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor(total / 60) % 60;
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
