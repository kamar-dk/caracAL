import { Component, computed, inject, input } from '@angular/core';
import { BeatService } from '../../services/beat.service';
import { ItemInstance } from '../../models/stat-beat.model';
import { TITLE_BORDER, abbreviate, levelColor, levelText } from '../../utils/item-display';

@Component({
    selector: 'app-item-icon',
    templateUrl: './item-icon.component.html',
    styleUrl: './item-icon.component.scss',
})
export class ItemIconComponent {
    private readonly atlas = inject(BeatService).atlas;

    readonly item = input<ItemInstance | null>(null);
    readonly size = input(48); // on-screen size in px

    private readonly gItem = computed(() => {
        const it = this.item();
        return it ? this.atlas()?.items[it.name] : undefined;
    });

    readonly sprite = computed(() => {
        const a = this.atlas();
        const it = this.item();
        if (!a || !it) return null;
        const skin = this.gItem()?.skin ?? it.name;
        const pos = a.positions[skin] ?? a.positions['placeholder'];
        if (!pos) return null;
        const pack = a.imagesets[pos[0] || 'pack_20'];
        if (!pack) return null;
        const file = pack.file.startsWith('/') ? pack.file : '/' + pack.file;
        return {
            url: a.origin.replace(/\/$/, '') + file,
            x: pos[1] * pack.size,
            y: pos[2] * pack.size,
            size: pack.size,
        };
    });

    readonly scale = computed(() => {
        const s = this.sprite();
        return s ? this.size() / s.size : 1;
    });

    readonly level = computed(() => levelText(this.gItem(), this.item()?.level));
    readonly levelColor = computed(() => levelColor(this.gItem(), this.item()?.level));
    readonly qty = computed(() => {
        const q = this.item()?.q;
        return q && q > 1 ? abbreviate(q) : '';
    });
    readonly border = computed(() => {
        const p = this.item()?.p;
        return (p && TITLE_BORDER[p]) || '#2e2e38';
    });
    readonly tooltip = computed(() => {
        const it = this.item();
        if (!it) return '';
        const name = this.gItem()?.name ?? it.name;
        return it.level ? `${name} +${it.level}` : name;
    });
}