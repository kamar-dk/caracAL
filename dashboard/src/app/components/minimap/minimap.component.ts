import { Component, ElementRef, effect, input, viewChild } from '@angular/core';
import { Minimap } from '../../models/minimap.model';

interface MarkerStyle {
  shape: 'cross' | 'dot' | 'ring';
  fill?: string;
  stroke?: string;
  lineWidth?: number;
}

const CLASS_COLOR: Record<string, string> = {
  merchant: '#7f7f7f',
  mage: '#3e6eed',
  warrior: '#f07f2f',
  priest: '#eb4d82',
  ranger: '#8a512b',
  paladin: '#a3b4b9',
  rogue: '#44b75c',
};

// Same styles as minimapStyles() in monitoring_util.js
const STYLES: Record<string, MarkerStyle> = {
  self: { shape: 'cross', fill: '#32b1f5' },
  sit: { shape: 'ring', stroke: '#f59e0b', lineWidth: 1.75 },
  foe: { shape: 'cross', fill: '#b14f1d' },
  alert: { shape: 'cross', fill: '#c10037' },
  other: { shape: 'cross', fill: '#284af4' },
  party: { shape: 'dot', fill: '#1bd545' },
  focus: { shape: 'ring', stroke: '#c10037', lineWidth: 1 },
};
for (const [ctype, fill] of Object.entries(CLASS_COLOR)) {
  STYLES[ctype] = { shape: 'cross', fill };
  STYLES['party:' + ctype] = { shape: 'dot', fill };
}

/** Markers that never get a name label (monsters would clutter the map). */
const NO_LABEL = new Set(['self', 'sit', 'foe', 'alert', 'focus']);

/** Draw at 2x so it stays sharp when the canvas is scaled to the card width. */
const RES = 2;

@Component({
  selector: 'app-minimap',
  template: `<canvas #c></canvas>`,
  styles: `
    canvas {
      display: block;
      width: 100%;
      height: auto;
      border-radius: 4px;
    }
  `,
})
export class MinimapComponent {
  readonly data = input.required<Minimap>();
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');

  constructor() {
    effect(() => this.draw(this.data()));
  }

  private draw(m: Minimap) {
    const canvas = this.canvas().nativeElement;
    canvas.width = m.width * RES; // resizing also clears the canvas
    canvas.height = m.height * RES;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(RES, RES);

    ctx.fillStyle = '#101015';
    ctx.fillRect(0, 0, m.width, m.height);

    // walls
    ctx.strokeStyle = 'rgba(226,232,240,0.92)';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of m.lines) {
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.stroke();

    // markers (the bot already puts "self" last)
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    for (const [x, y, style, label] of m.markers) {
      const st = STYLES[style] ?? STYLES['other'];

      if (st.shape === 'cross') {
        ctx.strokeStyle = st.fill!;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - 3, y - 3);
        ctx.lineTo(x + 3, y + 3);
        ctx.moveTo(x + 3, y - 3);
        ctx.lineTo(x - 3, y + 3);
        ctx.stroke();
      } else if (st.shape === 'dot') {
        ctx.fillStyle = st.fill!;
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = st.stroke!;
        ctx.lineWidth = st.lineWidth ?? 1;
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
}
