import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: 'research', loadComponent: () => import('./research/research').then((m) => m.Research) },
  { path: 'refunds', loadComponent: () => import('./refunds/refunds').then((m) => m.Refunds) },
  { path: 'workshop', loadComponent: () => import('./workshop/workshop').then((m) => m.Workshop) },
  { path: 'screens', loadComponent: () => import('./screens/screens').then((m) => m.Screens) },
  { path: '', pathMatch: 'full', redirectTo: 'research' },
];
