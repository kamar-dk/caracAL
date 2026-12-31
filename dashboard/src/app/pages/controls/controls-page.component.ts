import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { BeatService } from '../../services/beat.service';
import { CommandService } from '../../services/command.service';
import { ControlsCardComponent } from '../../components/controls-card/controls-card.component';
import { SharedCardComponent } from '../../components/shared-card/shared-card.component';

@Component({
  selector: 'app-controls-page',
  imports: [FormsModule, MatCardModule, ControlsCardComponent, SharedCardComponent],
  templateUrl: './controls-page.component.html',
  styleUrl: './controls-page.component.scss',
})
export class ControlsPageComponent {
  readonly commands = inject(CommandService);
  readonly characters = inject(BeatService).characters;

  readonly tokenText = signal(this.commands.token());
  readonly remember = signal(this.commands.remember());

  saveToken() {
    this.commands.setToken(this.tokenText().trim(), this.remember());
  }
}