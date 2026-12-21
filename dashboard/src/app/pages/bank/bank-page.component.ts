import { Component, computed, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { BeatService } from '../../services/beat.service';
import { ItemIconComponent } from '../../components/item-icon/item-icon.component';
import { ItemDialogComponent } from '../../components/item-dialog/item-dialog.component';

const PACK_SLOTS = 42;

@Component({
    selector: 'app-bank-page',
    imports: [DecimalPipe, DatePipe, MatCardModule, ItemIconComponent],
    templateUrl: './bank-page.component.html',
    styleUrl: './bank-page.component.scss',
})
export class BankPageComponent {
    private readonly dialog = inject(MatDialog);
    readonly bank = inject(BeatService).bank;

    readonly packs = computed(() => {
        const b = this.bank();
        if (!b) return [];
        return Object.entries(b.packs)
            .sort(([a], [c]) => a.localeCompare(c, undefined, { numeric: true }))
            .map(([key, slots]) => ({
                key,
                label: 'Pack ' + (Number(key.replace('items', '')) + 1),
                used: slots.filter(Boolean).length,
                slots: Array.from({ length: PACK_SLOTS }, (_, i) => slots[i] ?? null),
            }));
    });

    readonly used = computed(() => this.packs().reduce((n, p) => n + p.used, 0));
    readonly total = computed(() => this.packs().length * PACK_SLOTS);

    openItem(slot: any) {
        if (!slot?.name) return;
        this.dialog.open(ItemDialogComponent, { data: slot, autoFocus: false });
    }
}