import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { BeatService } from '../../services/beat.service';
import { SpritePicture } from '../../models/achievements.model';
import { MonsterPictureComponent } from '../../components/monster-picture/monster-picture.component';

interface ItemRow {
  key: string;
  itemId: string;
  label: string;
  event: boolean; // an event item, from the game data or marked by you
  auto: boolean; // flagged by the game data, so it can't be unmarked
  count: number;
  qty: number;
  chance: string; // "0.123%"
  oneIn: number; // "1 in N kills"
}

interface MonsterRow {
  mtype: string;
  name: string;
  picture: SpritePicture | null | undefined;
  kills: number;
  thin: boolean; // too few kills for the chances to mean much
  items: ItemRow[];
}

const THIN_BELOW_KILLS = 100;
const SHOW_EVENT_KEY = 'dashboard.drops.showEvent';
const EVENT_ITEMS_KEY = 'dashboard.drops.eventItems';

/** Starting guess, only used until you mark or unmark something yourself. */
const DEFAULT_EVENT_ITEMS = ['mistletoe', 'candycane', 'ornament', 'xmashat', 'xmaspants', 'xmasshoes', 'mittens'];

function formatChance(p: number): string {
  const pct = p * 100;
  if (pct >= 10) return pct.toFixed(1) + '%';
  if (pct >= 1) return pct.toFixed(2) + '%';
  return pct.toFixed(3) + '%';
}

function loadShowEvent(): boolean {
  try {
    return localStorage.getItem(SHOW_EVENT_KEY) !== 'false';
  } catch {
    return true;
  }
}

function loadEventItems(): Set<string> {
  try {
    const raw = localStorage.getItem(EVENT_ITEMS_KEY);
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) return new Set(list.filter((x): x is string => typeof x === 'string'));
    }
  } catch {
    // fall through to the starting list
  }
  return new Set(DEFAULT_EVENT_ITEMS);
}

@Component({
  selector: 'app-drops-page',
  imports: [DatePipe, DecimalPipe, MatCardModule, MonsterPictureComponent],
  templateUrl: './drops-page.component.html',
  styleUrl: './drops-page.component.scss',
})
export class DropsPageComponent {
  private readonly service = inject(BeatService);

  readonly drops = this.service.drops;

  /** '' = all luck levels combined, otherwise one luck bucket like "1.52". */
  readonly luck = signal('');
  readonly filter = signal('');

  /** Whether event items are listed. */
  readonly showEvent = signal(loadShowEvent());

  /** Item ids the user has marked as event items (on top of what the game data says). */
  readonly eventItems = signal<Set<string>>(loadEventItems());

  setShowEvent(show: boolean): void {
    this.showEvent.set(show);
    try {
      localStorage.setItem(SHOW_EVENT_KEY, String(show));
    } catch {
      // light convenience only, so ignore storage problems
    }
  }

  toggleEventItem(itemId: string): void {
    const next = new Set(this.eventItems());
    if (next.has(itemId)) next.delete(itemId);
    else next.add(itemId);
    this.eventItems.set(next);
    try {
      localStorage.setItem(EVENT_ITEMS_KEY, JSON.stringify([...next]));
    } catch {
      // ignore storage problems
    }
  }

  /** Every luck level seen for any monster, lowest first. */
  readonly luckKeys = computed(() => {
    const keys = new Set<string>();
    for (const m of Object.values(this.drops()?.monsters ?? {})) {
      for (const k of Object.keys(m.luck)) keys.add(k);
    }
    return [...keys].sort((a, b) => Number(a) - Number(b));
  });

  /** The chosen luck level, or '' if it isn't there (any more). */
  readonly activeLuck = computed(() => {
    const l = this.luck();
    return l && this.luckKeys().includes(l) ? l : '';
  });

  readonly rows = computed<MonsterRow[]>(() => {
    const snap = this.drops();
    if (!snap) return [];

    const only = this.activeLuck();
    const text = this.filter().trim().toLowerCase();
    const showEvent = this.showEvent();
    const eventItems = this.eventItems();
    const defs = this.service.achievements()?.defs ?? {};
    const itemData = this.service.itemData();
    const titles = (itemData?.titles ?? {}) as Record<string, { title?: string }>;

    const rows: MonsterRow[] = [];
    for (const [mtype, monster] of Object.entries(snap.monsters)) {
      let kills = 0;
      const items = new Map<string, { count: number; qty: number }>();

      for (const [luck, bucket] of Object.entries(monster.luck)) {
        if (only && luck !== only) continue;
        kills += bucket.kills;
        for (const [key, e] of Object.entries(bucket.items)) {
          const cur = items.get(key) ?? { count: 0, qty: 0 };
          cur.count += e.count;
          cur.qty += e.qty;
          items.set(key, cur);
        }
      }
      if (kills === 0 && items.size === 0) continue;

      const name = defs[mtype]?.name ?? mtype;
      if (text && !name.toLowerCase().includes(text) && !mtype.toLowerCase().includes(text)) continue;

      const itemRows: ItemRow[] = [...items.entries()]
        .map(([key, e]) => {
          const [itemId, p] = key.split(':');
          const def = itemData?.items?.[itemId];
          const itemName = def?.name ?? itemId;
          const title = p ? titles[p]?.title ?? p : '';
          const auto = !!def?.['event'];
          return {
            key,
            itemId,
            label: title ? `${title} ${itemName}` : itemName,
            event: auto || eventItems.has(itemId),
            auto,
            count: e.count,
            qty: e.qty,
            chance: kills > 0 ? formatChance(e.count / kills) : '-',
            oneIn: kills > 0 && e.count > 0 ? Math.round(kills / e.count) : 0,
          };
        })
        .filter(r => showEvent || !r.event)
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

      rows.push({
        mtype,
        name,
        picture: defs[mtype]?.picture,
        kills,
        thin: kills < THIN_BELOW_KILLS,
        items: itemRows,
      });
    }
    return rows.sort((a, b) => b.kills - a.kills);
  });
}