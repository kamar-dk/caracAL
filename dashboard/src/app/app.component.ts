import { Component, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { BeatService } from './services/beat.service';
import { CharacterCardComponent } from './components/character-card/character-card.component';

@Component({
  selector: 'app-root',
  imports: [DecimalPipe, CharacterCardComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  readonly beats = inject(BeatService);
}