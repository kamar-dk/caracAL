import { Component, input, effect } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { StatBeat } from '../../models/stat-beat.model';
import { MatCardModule } from '@angular/material/card';

@Component({
    selector: 'app-character-card',
    imports: [DecimalPipe, MatCardModule],
    templateUrl: './character-card.component.html',
    styleUrl: './character-card.component.scss',
})
export class CharacterCardComponent {
    readonly beat = input.required<StatBeat>();

    private huntName: string | null = null;
    huntTotal = 0;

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
}