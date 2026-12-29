import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { BeatService } from '../../services/beat.service';
import { GoldSampleRow } from '../../models/history.model';

const W = 900;
const H = 320;
const PAD = { left: 64, right: 16, top: 16, bottom: 30 };
const REFRESH_MS = 5 * 60 * 1000;
const COMPACT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

interface Sample { t: number; gold: number; }
interface Point extends Sample { x: number; y: number; }
interface Tick { x: number; y: number; label: string; anchor: string; }

interface Chart {
  points: Point[];
  line: string;
  area: string;
  yTicks: Tick[];
  xTicks: Tick[];
}

const EMPTY_CHART: Chart = { points: [], line: '', area: '', yTicks: [], xTicks: [] };

function timeLabel(t: number, days: number): string {
  const d = new Date(t);
  return days <= 1
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

@Component({
  selector: 'app-overview-page',
  imports: [DecimalPipe, MatCardModule],
  templateUrl: './overview-page.component.html',
  styleUrl: './overview-page.component.scss',
})
export class OverviewPageComponent {
  private readonly service = inject(BeatService);

  readonly W = W;
  readonly H = H;
  readonly pad = PAD;
  readonly ranges = [
    { days: 1, label: '24 hours' },
    { days: 7, label: '7 days' },
    { days: 30, label: '30 days' },
  ];

  readonly days = signal(1);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly hoverIdx = signal<number | null>(null);
  private readonly rows = signal<GoldSampleRow[]>([]);

  constructor() {
    this.load();
    const timer = setInterval(() => this.load(), REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  setRange(days: number): void {
    this.days.set(days);
    this.hoverIdx.set(null);
    this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    const reply = await this.service.loadHistory(this.days());
    this.loading.set(false);
    if (reply.ok) {
      this.error.set('');
      this.rows.set(reply.rows ?? []);
    } else {
      this.error.set(reply.error ?? 'Could not load the history');
    }
  }

  /** Total gold of all characters per time bucket. A character with no sample in a bucket keeps its last known value. */
  readonly total = computed<Sample[]>(() => {
    const rows = this.rows();
    if (rows.length === 0) return [];

    // Rows come sorted by time, so the first row of a character is its oldest.
    // Characters that show up later are counted from their first value, so they don't look like income.
    const first = new Map<string, number>();
    const byTime = new Map<number, GoldSampleRow[]>();
    for (const r of rows) {
      if (!first.has(r.name)) first.set(r.name, r.gold);
      const list = byTime.get(r.ts);
      if (list) list.push(r);
      else byTime.set(r.ts, [r]);
    }

    const last = new Map(first);
    const out: Sample[] = [];
    for (const [t, list] of byTime) {
      for (const r of list) last.set(r.name, r.gold);
      let sum = 0;
      for (const v of last.values()) sum += v;
      out.push({ t, gold: sum });
    }
    return out;
  });

  readonly stats = computed(() => {
    const s = this.total();
    const first = s[0];
    const last = s[s.length - 1];
    if (!first || !last || s.length < 2) return null;
    const hours = (last.t - first.t) / 3600000;
    const change = last.gold - first.gold;
    return { now: last.gold, change, perHour: hours > 0 ? change / hours : null };
  });

  readonly chart = computed<Chart>(() => {
    const series = this.total();
    const first = series[0];
    const last = series[series.length - 1];
    if (!first || !last) return EMPTY_CHART;

    const span = Math.max(1, last.t - first.t);
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of series) {
      if (p.gold < lo) lo = p.gold;
      if (p.gold > hi) hi = p.gold;
    }
    const margin = Math.max(1, (hi - lo) * 0.08);
    lo = Math.max(0, lo - margin);
    hi = hi + margin;

    const plotW = W - PAD.left - PAD.right;
    const plotH = H - PAD.top - PAD.bottom;
    const x = (t: number) => PAD.left + ((t - first.t) / span) * plotW;
    const y = (g: number) => PAD.top + (1 - (g - lo) / (hi - lo)) * plotH;

    const points = series.map((p) => ({ ...p, x: x(p.t), y: y(p.gold) }));
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const bottom = H - PAD.bottom;
    const area = `${line} L${x(last.t).toFixed(1)} ${bottom} L${x(first.t).toFixed(1)} ${bottom} Z`;

    const days = this.days();
    const yTicks: Tick[] = Array.from({ length: 5 }, (_, i) => {
      const v = lo + ((hi - lo) * i) / 4;
      return { x: PAD.left, y: y(v), label: COMPACT.format(v), anchor: 'end' };
    });
    const xTicks: Tick[] = Array.from({ length: 5 }, (_, i) => {
      const t = first.t + (span * i) / 4;
      return { x: x(t), y: bottom, label: timeLabel(t, days), anchor: i === 0 ? 'start' : i === 4 ? 'end' : 'middle' };
    });

    return { points, line, area, yTicks, xTicks };
  });

  readonly hovered = computed(() => {
    const i = this.hoverIdx();
    const p = i === null ? undefined : this.chart().points[i];
    return p ? { ...p, label: new Date(p.t).toLocaleString() } : null;
  });

  onMove(ev: MouseEvent): void {
    const pts = this.chart().points;
    if (pts.length === 0) return;
    const rect = (ev.currentTarget as SVGSVGElement).getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * W;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (!p) continue;
      const d = Math.abs(p.x - x);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    this.hoverIdx.set(best);
  }
}