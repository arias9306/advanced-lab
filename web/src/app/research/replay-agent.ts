import { AbstractAgent, type BaseEvent } from '@ag-ui/client';
import { concatMap, delay, from, type Observable, of } from 'rxjs';

export interface Recorded {
  event: BaseEvent;
  wait: number; // milliseconds since the event before it
}

// An agent without a server. It plays back events that you saved.
export class ReplayAgent extends AbstractAgent {
  constructor(
    private readonly recording: Recorded[],
    private readonly speed: number,
  ) {
    super();
  }

  run(): Observable<BaseEvent> {
    return from(this.recording).pipe(
      concatMap(({ event, wait }) => of(event).pipe(delay(wait / this.speed))),
    );
  }
}
