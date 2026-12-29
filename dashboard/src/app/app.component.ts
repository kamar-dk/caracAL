import { Component, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { BeatService } from './services/beat.service';
import { HuntProgressService } from './services/hunt-progress.service';

@Component({
  selector: 'app-root',
  imports: [DecimalPipe, RouterOutlet, RouterLink, RouterLinkActive, MatListModule, MatIconModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  readonly beats = inject(BeatService);
  private readonly hunts = inject(HuntProgressService);

  readonly links = [
    { path: '/characters', label: 'Characters', icon: 'groups' },
    { path: '/overview', label: 'Overview', icon: 'show_chart' },
    { path: '/controls', label: 'Controls', icon: 'tune'},
    { path: '/bank', label: 'Bank', icon: 'account_balance' },
    { path: '/hub', label: 'Hub', icon: 'assistant_on_hub' },
    { path: '/achievements', label: 'Achievements', icon: 'emoji_events' },
    { path: '/farm', label: 'Farm Calculator', icon: 'agriculture' },
    { path: '/drops', label: 'Drop Chance', icon: 'casino' },
  ];
}