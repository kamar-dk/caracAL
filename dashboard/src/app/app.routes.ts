import { Routes } from '@angular/router';
import { CharactersPageComponent } from './pages/characters/characters-page.component';
import { BankPageComponent } from './pages/bank/bank-page.component';
import { HubPageComponent } from './pages/hub/hub-page.component';
import { AchievementsPageComponent } from './pages/achievements/achievements-page.component';
import { FarmPageComponent } from './pages/farm/farm-page.component';
import { DropsPageComponent } from './pages/drops/drops-page.component';
import { ControlsPageComponent } from './pages/controls/controls-page.component';
import { OverviewPageComponent } from './pages/overview/overview-page.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'characters' },
  { path: 'characters', component: CharactersPageComponent },
  { path: 'overview', component: OverviewPageComponent },
  { path: 'bank', component: BankPageComponent },
  { path: 'hub', component: HubPageComponent },
  { path: 'achievements', component: AchievementsPageComponent },
  { path: 'farm', component: FarmPageComponent },
  { path: 'drops', component: DropsPageComponent},
  { path: 'controls', component: ControlsPageComponent },
];