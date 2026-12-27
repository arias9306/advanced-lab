import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <nav>
      <a routerLink="/research" routerLinkActive="active">Research</a>
      <a routerLink="/refunds" routerLinkActive="active">Refunds</a>
      <a routerLink="/workshop" routerLinkActive="active">Workshop</a>
      <a routerLink="/screens" routerLinkActive="active">Screens</a>
    </nav>
    <main><router-outlet /></main>
  `,
})
export class App {}
