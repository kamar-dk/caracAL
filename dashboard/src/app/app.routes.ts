import { Routes } from '@angular/router';
import { CharactersPageComponent } from './pages/characters/characters-page.component';
import { BankPageComponent } from './pages/bank/bank-page.component';
import { HubPageComponent } from './pages/hub/hub-page.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'characters' },
  { path: 'characters', component: CharactersPageComponent },
  { path: 'bank', component: BankPageComponent },
  { path: 'hub', component: HubPageComponent }
];
