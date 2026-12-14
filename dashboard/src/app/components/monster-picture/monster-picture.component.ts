import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { BeatService } from '../../services/beat.service';
import { SpritePicture } from '../../models/achievements.model';

@Component({
  selector: 'app-monster-picture',
  template: `
    <div class="box" [style.width.px]="size()" [style.height.px]="size()">
      @if (sprite(); as s) {
        <div
          class="sprite"
          [style.width.px]="s.w"
          [style.height.px]="s.h"
          [style.background-image]="s.url"
          [style.background-position]="s.pos"
          [style.transform]="s.scale"
        ></div>
      }
    </div>
  `,
  styles: `
    .box {
      overflow: hidden;
      flex: none;
    }
    .sprite {
      transform-origin: 0 0;
      image-rendering: pixelated;
    }
  `,
})
export class MonsterPictureComponent {
  readonly picture = input<SpritePicture | null | undefined>();
  readonly size = input(64);

  private readonly beats = inject(BeatService);
  private readonly natural = signal<{ url: string; w: number; h: number } | null>(null);

  constructor() {
    // load the sheet once to learn its size, so we know how big one frame is
    effect(() => {
      const p = this.picture();
      const atlas = this.beats.atlas();
      if (!p || !atlas) {
        this.natural.set(null);
        return;
      }
      const url = atlas.origin + p.file;
      const img = new Image();
      img.onload = () => this.natural.set({ url, w: img.naturalWidth, h: img.naturalHeight });
      img.src = url;
    });
  }

  readonly sprite = computed(() => {
    const p = this.picture();
    const n = this.natural();
    const atlas = this.beats.atlas();
    if (!p || !n || !atlas || n.url !== atlas.origin + p.file) return null;

    // A monster cell holds 3 frames across and 4 directions down.
    // Show the middle frame of the top row: standing, facing down.
    // (Before the bot sends the flag, a 1x1 sheet is treated as a cell too.)
    const grid = p.grid ?? (p.columns === 1 && p.rows === 1);
    const perCol = grid ? 3 : 1;
    const perRow = grid ? 4 : 1;

    const fw = n.w / p.columns / perCol;
    const fh = n.h / p.rows / perRow;
    const col = p.col * perCol + (grid ? 1 : 0);
    const row = p.row * perRow;

    return {
      w: fw,
      h: fh,
      url: `url(${n.url})`,
      pos: `-${col * fw}px -${row * fh}px`,
      scale: `scale(${this.size() / Math.max(fw, fh)})`,
    };
  });
}
