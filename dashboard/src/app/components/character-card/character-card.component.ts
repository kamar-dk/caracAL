import { Component, input, effect, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { StatBeat } from '../../models/stat-beat.model';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { ItemGridDialogComponent } from '../item-grid-dialog/item-grid-dialog.component';
import { formatMs } from '../../utils/item-display';
import { SkinIconComponent } from '../skin-icon/skin-icon.component';

@Component({
  selector: 'app-character-card',
  imports: [DecimalPipe, MatCardModule, SkinIconComponent],
  templateUrl: './character-card.component.html',
  styleUrl: './character-card.component.scss',
})
export class CharacterCardComponent {
  private readonly dialog = inject(MatDialog);
  readonly beat = input.required<StatBeat>();
  private readonly maxMs = new Map<string, number>();

  private huntName: string | null = null;
  huntTotal = 0;

  readonly inv = computed(() => {
    const b = this.beat();
    const total = b.isize ?? 0;
    const empty = b.esize ?? 0;
    return { used: total - empty, total };
  });

  readonly gear = computed(() => {
    const slots = this.beat().gear ?? [];
    return {
      used: slots.filter((s) => s !== null).length,
      total: slots.length || 16,
    };
  });

  readonly shop = computed(() => {
    const b = this.beat();
    const used = b.trades.length;
    const slots = b.trade_slots as unknown;
    const total = Array.isArray(slots) ? slots.length : typeof slots === 'number' ? slots : 16;
    const pct = total > 0 ? (used / total) * 100 : 0;
    return { used, total, pct };
  });

  readonly buffs = computed(() => {
    const s = this.beat().s ?? {};
    return Object.entries(s)
      .flatMap(([key, c]) => {
        if (typeof c !== 'object') return []; // plain true/false flags
        const timed = c.ms !== undefined;
        const kind = !timed ? 'permanent' : c.debuff ? 'debuff' : 'buff';
        const pct = timed && c.ims > 0 ? (c.ms! / c.ims) * 100 : 100;
        return [{ key, label: c.name || key, skin: c.skin ?? key, kind, pct, time: timed ? formatMs(c.ms!) : '∞' }];
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  });

  constructor() {
    effect(() => {
      const h = this.beat().hunt;
      if (!h) {
        this.huntName = null;
        this.huntTotal = 0;
      } else if (this.huntName !== h.name || h.left > this.huntTotal) {
        this.huntName = h.name;
        this.huntTotal = h.left;
      }
    });
  }



  huntDone(): number {
    const h = this.beat().hunt;
    return h ? this.huntTotal - h.left : 0;
  }

  pct(value: number, max: number): number {
    return max > 0 ? Math.min(100, (100 * value) / max) : 0;
  }

  pctText(value: number, max: number): number {
    return Math.floor(this.pct(value, max));
  }

  openGrid(kind: 'inventory' | 'gear' | 'trades') {
    this.dialog.open(ItemGridDialogComponent, {
      data: { name: this.beat().name, kind },
      maxWidth: '95vw',
    });
  }
}
