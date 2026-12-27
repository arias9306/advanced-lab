import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SurfaceComponent } from '@a2ui/angular';
import { A2uiLink, Outbox } from '../a2ui/a2ui-link';

const URL = 'http://localhost:4300/workshop';

@Component({
  selector: 'app-workshop',
  imports: [SurfaceComponent],
  providers: [A2uiLink],
  template: `
    <h1>Workshop sign-up</h1>
    <button (click)="link.run(url)">Show the form</button>
    @if (link.error()) {
      <p class="error">{{ link.error() }}</p>
    }
    @if (link.surfaceId(); as id) {
      <a2ui-surface [surfaceId]="id" />
    }
  `,
})
export class Workshop {
  protected readonly link = inject(A2uiLink);
  protected readonly url = URL;

  constructor() {
    // Everything the screen says goes to the server as a new run.
    inject(Outbox)
      .messages.pipe(takeUntilDestroyed())
      .subscribe((a2uiMessage) => {
        void this.link.run(URL, { a2uiMessage });
      });
  }
}
