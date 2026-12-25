import { Component, computed, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { BeatService } from '../../services/beat.service';
import { ItemRef, STAT_ROWS, calcItem, calcMapVariants, formatStat, gradeOf, titleOf } from '../../utils/item-math';

@Component({
  selector: 'app-item-dialog',
  standalone: true,
  imports: [MatDialogModule],
  templateUrl: './item-dialog.component.html',
  styleUrl: './item-dialog.component.scss',
})
export class ItemDialogComponent {
  private readonly beat = inject(BeatService);
  readonly item = inject<ItemRef>(MAT_DIALOG_DATA);

  readonly info = computed(() => {
    const data = this.beat.itemData();
    if (!data) return null;
    const def = data.items[this.item.name];
    const prop = calcItem(this.item, data);
    if (!def || !prop) return null;

    const level = this.item.level ?? 0;
    const prefix = titleOf(this.item.p, data);
    const stats = STAT_ROWS
      .filter(r => typeof prop[r.key] === 'number' && prop[r.key] !== 0)
      .map(r => ({ label: r.label, color: r.color, value: formatStat(prop[r.key], r.fmt) }));

    // Bonuses that only apply on a certain map, shown as their own block
    const variants = calcMapVariants(this.item, data).map(v => ({
      map: v.map.charAt(0).toUpperCase() + v.map.slice(1),
      stats: STAT_ROWS
        .filter(r => typeof v.prop[r.key] === 'number' && v.prop[r.key] !== 0)
        .map(r => ({ label: r.label, color: r.color, value: formatStat(v.prop[r.key], r.fmt) })),
    }));

    const notes: string[] = [];
    if (def.upgrade) notes.push('Upgradeable');
    if (def.compound) notes.push('Compoundable');

    return {
      title: `${prefix} ${def.name}`.trim(),
      level,
      stats,
      variants,
      grade: gradeOf(def, level),
      type: def.type ? def.type.replace(/_/g, ' ') : '',
      notes,
      qty: this.item.q && this.item.q > 1 ? this.item.q : 0,
      stat_type: this.item.stat_type,
    };
  });
}