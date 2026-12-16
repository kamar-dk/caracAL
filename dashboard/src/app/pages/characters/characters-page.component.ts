import { Component, inject } from '@angular/core';
import { BeatService } from '../../services/beat.service';
import { CharacterCardComponent } from '../../components/character-card/character-card.component';
import { PartyCardComponent } from '../../components/party-card/party-card.component';

@Component({
  selector: 'app-characters-page',
  imports: [CharacterCardComponent, PartyCardComponent],
  templateUrl: './characters-page.component.html',
  styleUrl: './characters-page.component.scss',
})
export class CharactersPageComponent {
  readonly beats = inject(BeatService);
}
