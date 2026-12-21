import { Component, computed, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { BeatService } from '../../services/beat.service';
import { ItemIconComponent } from '../item-icon/item-icon.component';
import { abbreviate } from '../../utils/item-display';
import { TradeListing } from '../../models/stat-beat.model';
import { MatDialog } from '@angular/material/dialog';
import { ItemDialogComponent } from '../item-dialog/item-dialog.component';

export interface ItemGridDialogData {
  name: string;
  kind: 'inventory' | 'gear' | 'trades';
}

@Component({
  selector: 'app-item-grid-dialog',
  imports: [MatDialogModule, MatButtonModule, ItemIconComponent],
  templateUrl: './item-grid-dialog.component.html',
  styleUrl: './item-grid-dialog.component.scss',
})
export class ItemGridDialogComponent {
  private readonly dialog = inject(MatDialog);
  readonly data = inject<ItemGridDialogData>(MAT_DIALOG_DATA);
  private readonly beats = inject(BeatService);

  readonly title = { inventory: 'Inventory', gear: 'Gear', trades: 'Trades' }[this.data.kind];
  readonly columns = this.data.kind === 'gear' ? 4 : 7;
  /** Size of one slot in pixels. */
  readonly cell = { inventory: 60, gear: 76, trades: 60 }[this.data.kind];
  /** Size of the wanted-item badge on swap listings. */
  readonly wantSize = Math.round(this.cell * 0.5);

  private readonly beat = computed(() =>
    this.beats.characters().find((c) => c.name === this.data.name),
  );

  itemTitle(slot: unknown): string | null {
    const i = slot as { name?: string; level?: number; q?: number; p?: string } | null;
    if (!i?.name) return null;
    return `${i.name}${i.level ? ` +${i.level}` : ''}${i.q && i.q > 1 ? ` x${i.q}` : ''}${i.p ? ` (${i.p})` : ''}`;
  }

  readonly slots = computed(() => {
    const b = this.beat();
    if (!b) return [];
    switch (this.data.kind) {
      case 'gear':
        return b.gear;
      case 'trades':
        return b.trades;
      default:
        return b.items;
    }
  });

  priceOf(slot: unknown): string | undefined {
    const price = (slot as { price?: number } | null)?.price;
    return price ? abbreviate(price) : undefined;
  }

  /** The slot as a trade listing, or null when this isn't the trades dialog. */
  tradeOf(slot: unknown): TradeListing | null {
    return this.data.kind === 'trades' ? (slot as TradeListing | null) : null;
  }

  tradeTitle(t: TradeListing): string {
    const fmt = (i: { name: string; level?: number; q?: number }) =>
      `${i.name}${i.level ? ` +${i.level}` : ''}${i.q && i.q > 1 ? ` x${i.q}` : ''}`;
    if (t.side === 'swap' && t.want) return `Swap ${fmt(t)} for ${fmt(t.want)}`;
    const verb = t.side === 'buy' ? 'Buying' : 'Selling';
    return `${verb} ${fmt(t)}${t.price ? ` for ${t.price.toLocaleString()}` : ''}`;
  }

  openItem(slot: any) {
    if (!slot?.name) return;
    this.dialog.open(ItemDialogComponent, { data: slot, autoFocus: false });
  }
}
