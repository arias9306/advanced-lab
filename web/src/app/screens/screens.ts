import { Component, inject } from '@angular/core';
import { SurfaceComponent } from '@a2ui/angular';
import { A2uiLink } from '../a2ui/a2ui-link';

const URL = 'http://localhost:4300/screens';

@Component({
  selector: 'app-screens',
  imports: [SurfaceComponent],
  providers: [A2uiLink],
  template: `
    <h1>Ask for a screen</h1>
    <div class="row">
      <input #question value="Which budgets are nearly used up?" aria-label="Question" size="40" />
      <button (click)="ask(question.value)" [disabled]="link.busy()">Ask</button>
    </div>
    @if (link.busy()) {
      <p>{{ link.step() }}…</p>
    }
    @if (link.error()) {
      <p class="error">{{ link.error() }}</p>
    }
    @if (link.surfaceId(); as id) {
      <a2ui-surface [surfaceId]="id" />
    }
  `,
})
export class Screens {
  protected readonly link = inject(A2uiLink);

  protected ask(question: string): void {
    this.link.close(); // do not leave the old answer under a new question
    void this.link.run(URL, { question });
  }
}
