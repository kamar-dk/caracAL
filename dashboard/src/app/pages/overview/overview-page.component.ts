import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { BeatService } from '../../services/beat.service';
import { GoldSampleRow } from '../../models/history.model';

const W = 900;
const H = 360;
const PAD = { left: 64, right: 16, top: 16, bottom: 30 };
const REFRESH_MS = 5 * 60 * 1000;
const COMPACT = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

const TOTAL_NAME = 'Total';
const TOTAL_COLOR = '#ffd24d';
const PALETTE = ['#5b8cff', '#ff6b6b', '#5bd96b', '#c792ea', '#2fd4b0', '#ff9f43', '#ff5b8a', '#9aa0a6'];

interface Sample { t: number; gold: number; }
interface Tick { x: number; y: number; label: string; anchor: string; }
interface SeriesIn { name: string; color: string; thick: boolean; values: number[]; }
interface Line { name: string; color: string; thick: boolean; path: string; ys: number[]; }

interface Chart {
  xs: number[]; // x position of every time bucket, the same for all lines
  lines: Line[];
  area: string; // area under the total line, empty when the total is hidden
  yTicks: Tick[];
  xTicks: Tick[];
}

interface Timeline {
  times: number[];
  names: string[];
  values: Map<string, number[]>; // gold per character, one value per time bucket
}

const EMPTY_CHART: Chart = { xs: [], lines: [], area: '', yTicks: [], xTicks: [] };

function timeLabel(t: number, days: number): string {
  const d = new Date(t);
  return days <= 1
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/** Lays out all lines on a shared time axis and a shared gold axis. */
function buildChart(times: number[], series: SeriesIn[], days: number): Chart {
  const firstT = times[0];
  const lastT = times[times.length - 1];
  if (firstT === undefined || lastT === undefined || series.length === 0) return EMPTY_CHART;

  const span = Math.max(1, lastT - firstT);
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series) {
    for (const v of s.values) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return EMPTY_CHART;

  const margin = Math.max(1, (hi - lo) * 0.08);
  lo = Math.max(0, lo - margin);
  hi = hi + margin;

  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const bottom = H - PAD.bottom;
  const x = (t: number) => PAD.left + ((t - firstT) / span) * plotW;
  const y = (g: number) => PAD.top + (1 - (g - lo) / (hi - lo)) * plotH;

  const xs = times.map(x);
  const lines: Line[] = series.map((s) => {
    const ys = s.values.map(y);
    const path = ys.map((yy, i) => `${i ? 'L' : 'M'}${(xs[i] ?? 0).toFixed(1)} ${yy.toFixed(1)}`).join(' ');
    return { name: s.name, color: s.color, thick: s.thick, path, ys };
  });

  const total = lines.find((l) => l.thick);
  const area = total
    ? `${total.path} L${x(lastT).toFixed(1)} ${bottom} L${x(firstT).toFixed(1)} ${bottom} Z`
    : '';

  const yTicks: Tick[] = Array.from({ length: 5 }, (_, i) => {
    const v = lo + ((hi - lo) * i) / 4;
    return { x: PAD.left, y: y(v), label: COMPACT.format(v), anchor: 'end' };
  });
  const xTicks: Tick[] = Array.from({ length: 5 }, (_, i) => {
    const t = firstT + (span * i) / 4;
    return { x: x(t), y: bottom, label: timeLabel(t, days), anchor: i === 0 ? 'start' : i === 4 ? 'end' : 'middle' };
  });

  return { xs, lines, area, yTicks, xTicks };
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
  readonly totalName = TOTAL_NAME;
  readonly totalColor = TOTAL_COLOR;
  readonly ranges = [
    { days: 1, label: '24 hours' },
    { days: 7, label: '7 days' },
    { days: 30, label: '30 days' },
  ];

  readonly days = signal(1);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly hoverIdx = signal<number | null>(null);
  readonly showTotal = signal(true);
  /** Characters whose line is switched on. None at first, so only the total is drawn. */
  readonly shown = signal<ReadonlySet<string>>(new Set());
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

  toggle(name: string): void {
    this.shown.update((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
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

  /**
   * Gold per character for every time bucket. A character with no sample in a bucket keeps its last
   * known value, and one that shows up later is counted from its first value, so it doesn't look like income.
   */
  readonly timeline = computed<Timeline>(() => {
    const rows = this.rows();
    const first = new Map<string, number>();
    const byTime = new Map<number, GoldSampleRow[]>();
    for (const r of rows) {
      if (!first.has(r.name)) first.set(r.name, r.gold); // rows come sorted by time
      const list = byTime.get(r.ts);
      if (list) list.push(r);
      else byTime.set(r.ts, [r]);
    }

    const names = [...first.keys()].sort();
    const times = [...byTime.keys()].sort((a, b) => a - b);
    const last = new Map(first);
    const values = new Map<string, number[]>(names.map((n) => [n, []]));
    for (const t of times) {
      for (const r of byTime.get(t) ?? []) last.set(r.name, r.gold);
      for (const n of names) values.get(n)?.push(last.get(n) ?? 0);
    }
    return { times, names, values };
  });

  /** Total gold of all characters per time bucket. */
  readonly total = computed<Sample[]>(() => {
    const tl = this.timeline();
    return tl.times.map((t, i) => {
      let sum = 0;
      for (const n of tl.names) sum += tl.values.get(n)?.[i] ?? 0;
      return { t, gold: sum };
    });
  });

  /** One entry per character for the legend, with a fixed colour. */
  readonly characters = computed(() => {
    const tl = this.timeline();
    const shown = this.shown();
    return tl.names.map((name, i) => {
      const v = tl.values.get(name);
      return {
        name,
        color: PALETTE[i % PALETTE.length] ?? TOTAL_COLOR,
        hidden: !shown.has(name),
        now: v ? (v[v.length - 1] ?? 0) : 0,
      };
    });
  });

  readonly totalNow = computed(() => this.total()[this.total().length - 1]?.gold ?? 0);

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
    const tl = this.timeline();
    const series: SeriesIn[] = [];
    if (this.showTotal()) {
      series.push({ name: TOTAL_NAME, color: TOTAL_COLOR, thick: true, values: this.total().map((p) => p.gold) });
    }
    for (const c of this.characters()) {
      if (!c.hidden) series.push({ name: c.name, color: c.color, thick: false, values: tl.values.get(c.name) ?? [] });
    }
    return buildChart(tl.times, series, this.days());
  });

  /** What the cursor is pointing at. */
  readonly hover = computed(() => {
    const i = this.hoverIdx();
    if (i === null) return null;
    const x = this.chart().xs[i];
    const t = this.timeline().times[i];
    if (t === undefined || x === undefined) return null;

    const dots = this.chart().lines.map((l) => ({
      name: l.name,
      color: l.color,
      y: l.ys[i],
      gold: l.name === TOTAL_NAME && l.thick
        ? this.total()[i]?.gold ?? 0
        : this.timeline().values.get(l.name)?.[i] ?? 0,
    }));

    return { label: new Date(t).toLocaleString(), x, dots };
  });

  onMove(ev: MouseEvent): void {
    const xs = this.chart().xs;
    if (xs.length === 0) return;
    const rect = (ev.currentTarget as SVGSVGElement).getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * W;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < xs.length; i++) {
      const d = Math.abs((xs[i] ?? Infinity) - x);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    this.hoverIdx.set(best);
  }
}