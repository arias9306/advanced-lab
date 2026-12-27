import { Component, computed, signal } from '@angular/core';
import { type AbstractAgent, type AGUIEvent, compactEvents, HttpAgent } from '@ag-ui/client';
import { applyEvent, type Board, emptyBoard, type ResearchState } from './board';
import { type Recorded, ReplayAgent } from './replay-agent';

@Component({
  selector: 'app-research',
  template: `
    <h1>Research board</h1>
    <div class="row">
      <input #topic value="Should we move to signals?" aria-label="Topic" size="34" />
      <button (click)="start(topic.value)" [disabled]="running()">Start</button>
      <button class="quiet" (click)="stop()" [disabled]="!running()">Stop</button>
      <button class="quiet" (click)="replay(4)" [disabled]="running() || !recording().length">
        Replay ×4
      </button>
    </div>
    @if (error()) {
      <p class="error">{{ error() }}</p>
    }

    <div class="cards">
      @for (lane of board().lanes; track lane.id) {
        <section class="card">
          <h2>
            {{ lane.name }} ·
            {{ !running() && lane.status === 'working' ? 'stopped' : lane.status }}
          </h2>
          <p>{{ lane.text }}</p>
        </section>
      }
    </div>

    <h2>Findings: {{ state()?.findings?.length ?? 0 }}</h2>
    <ul>
      @for (finding of state()?.findings; track finding.from) {
        <li>
          <strong>{{ finding.from }}:</strong> {{ finding.text }}
        </li>
      }
    </ul>
    <p>{{ board().answer }}</p>
    @if (recording().length) {
      <p>{{ recording().length }} events recorded, {{ compactCount() }} after compacting.</p>
    }
  `,
})
export class Research {
  protected readonly board = signal<Board>(emptyBoard);
  protected readonly state = signal<ResearchState | null>(null);
  protected readonly running = signal(false);
  protected readonly error = signal('');
  protected readonly recording = signal<Recorded[]>([]);
  protected readonly compactCount = computed(
    () => compactEvents(this.recording().map((item) => item.event)).length,
  );
  private agent?: AbstractAgent;

  protected async start(topic: string): Promise<void> {
    const recording: Recorded[] = [];
    let last = performance.now();
    await this.play(
      new HttpAgent({ url: 'http://localhost:4300/research' }),
      { topic },
      (event) => {
        const now = performance.now();
        recording.push({ event, wait: now - last });
        last = now;
      },
    );
    this.recording.set(recording);
  }

  protected replay(speed: number): Promise<void> {
    return this.play(new ReplayAgent(this.recording(), speed));
  }

  protected stop(): void {
    this.agent?.abortRun();
  }

  private async play(
    agent: AbstractAgent,
    forwardedProps = {},
    record?: (event: AGUIEvent) => void,
  ): Promise<void> {
    this.agent = agent;
    this.running.set(true);
    this.error.set('');
    this.state.set(null);
    try {
      await agent.runAgent(
        { forwardedProps },
        {
          onEvent: ({ event }) => {
            record?.(event as AGUIEvent);
            this.board.update((board) => applyEvent(board, event as AGUIEvent));
          },
          onStateChanged: ({ state }) => this.state.set(state as ResearchState),
          onRunErrorEvent: ({ event }) => {
            if (event.code !== 'abort') this.error.set(event.message);
          },
        },
      );
    } catch (error) {
      this.error.set(String(error));
    } finally {
      this.running.set(false);
    }
  }
}
