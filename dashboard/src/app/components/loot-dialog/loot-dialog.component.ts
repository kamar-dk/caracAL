import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { BeatService } from '../../services/beat.service';
import { ItemIconComponent } from '../item-icon/item-icon.component';

export interface LootDialogData {
  name: string;
}

interface TotalRow {
  key: string;
  name: string;
  gName: string;
  level?: number;
  p?: string;
  q: number;
  drops: number;
}

@Component({
  selector: 'app-loot-dialog',
  standalone: true,
  imports: [FormsModule, MatDialogModule, MatButtonModule, ItemIconComponent],
  templateUrl: './loot-dialog.component.html',
  styleUrl: './loot-dialog.component.scss',
})
export class LootDialogComponent {
  readonly data = inject<LootDialogData>(MAT_DIALOG_DATA);
  private readonly beats = inject(BeatService);

  readonly view = signal<'recent' | 'totals'>('recent');
  readonly query = signal('');

  private readonly beat = computed(() =>
    this.beats.characters().find((c) => c.name === this.data.name),
  );

  /** This character's drops, newest first, filtered by the search box. */
  readonly drops = computed(() => {
    const q = this.query().trim().toLowerCase();
    return [...(this.beat()?.loot ?? [])]
      .filter((l) => !q || l.gName.toLowerCase().includes(q) || l.name.toLowerCase().includes(q))
      .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  });

  readonly totals = computed(() => {
    const map = new Map<string, TotalRow>();
    for (const l of this.drops()) {
      const key = `${l.name}|${l.level ?? 0}|${l.p ?? ''}`;
      const row = map.get(key) ?? {
        key, name: l.name, gName: l.gName, level: l.level, p: l.p, q: 0, drops: 0,
      };
      row.q += l.q || 1;
      row.drops += 1;
      map.set(key, row);
    }
    return [...map.values()].sort((a, b) => b.q - a.q || a.gName.localeCompare(b.gName));
  });

  clock(time: string): string {
    const t = Date.parse(time);
    if (!t) return '';
    const d = new Date(t);
    const clock = d.toLocaleTimeString('da-DK');
    return d.toDateString() === new Date().toDateString()
      ? clock
      : `${d.toLocaleDateString('da-DK')} ${clock}`;
  }
}
