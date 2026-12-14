import { Component, computed, inject, input } from '@angular/core';
import { BeatService } from '../../services/beat.service';

@Component({
  selector: 'app-skin-icon',
  template: `
    <div class="box" [style.width.px]="size()" [style.height.px]="size()">
      @if (sprite(); as s) {
        <div
          class="sprite"
          [style.width.px]="s.size"
          [style.height.px]="s.size"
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
export class SkinIconComponent {
  readonly skin = input<string | undefined>();
  readonly size = input(24);

  private readonly beats = inject(BeatService);

  readonly sprite = computed(() => {
    const atlas = this.beats.atlas();
    const skin = this.skin();
    if (!atlas || !skin) return null;

    const position = atlas.positions[skin];
    if (!position) return null;

    const [pack, col, row] = position;
    if (pack === undefined || col === undefined || row === undefined) return null;

    const set = atlas.imagesets[pack];
    if (!set) return null;

    return {
      size: set.size,
      url: `url(${atlas.origin}${set.file})`,
      pos: `-${col * set.size}px -${row * set.size}px`,
      scale: `scale(${this.size() / set.size})`,
    };
  });
}
