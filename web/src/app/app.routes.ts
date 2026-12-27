import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'research' },
  { path: 'research', loadComponent: () => import('./research/research').then((m) => m.Research) },
];
