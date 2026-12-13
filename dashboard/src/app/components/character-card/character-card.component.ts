import { Component, input } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { StatBeat } from '../../models/stat-beat.model';

@Component({
    selector: 'app-character-card',
    imports: [DecimalPipe],
    templateUrl: './character-card.component.html',
    styleUrl: './character-card.component.scss',
})
export class CharacterCardComponent {
    readonly beat = input.required<StatBeat>();

    pct(value: number, max: number): number {
        return max > 0 ? Math.min(100, (100 * value) / max) : 0;
    }
}