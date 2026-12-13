import { Routes } from '@angular/router';
import { CharactersPageComponent } from './pages/characters/characters-page.component';
import { BankPageComponent } from './pages/bank/bank-page.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'characters' },
  { path: 'characters', component: CharactersPageComponent },
  { path: 'bank', component: BankPageComponent },
];