import { Component, inject } from '@angular/core';
import { BeatService } from '../../services/beat.service';
import { CharacterCardComponent } from '../../components/character-card/character-card.component';

@Component({
  selector: 'app-characters-page',
  imports: [CharacterCardComponent],
  templateUrl: './characters-page.component.html',
  styleUrl: './characters-page.component.scss',
})
export class CharactersPageComponent {
  readonly beats = inject(BeatService);
}