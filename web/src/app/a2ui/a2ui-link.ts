import { inject, Injectable, Service, signal } from '@angular/core';
import {
  A2uiRendererService,
  BasicCatalogBase,
  createComponentImplementation,
  provideA2UI,
} from '@a2ui/angular';
import { HttpAgent } from '@ag-ui/client';
import { Subject } from 'rxjs';
import { Meter, MeterApi } from './meter';

const CATALOG_ID = 'https://example.com/catalogs/lab/v1'; // the same ID as on the server

@Service()
export class Outbox {
  readonly messages = new Subject<unknown>();
}

export const a2uiProviders = provideA2UI(() => {
  const outbox = inject(Outbox);
  return {
    catalogs: [
      new BasicCatalogBase({
        id: CATALOG_ID,
        extraComponents: [createComponentImplementation(MeterApi, Meter)],
      }),
    ],
    processorOptions: {
      // Clicks, function calls and errors all leave through this one door.
      outboundListener: (message) => outbox.messages.next(message),
      unifiedOutbound: true,
    },
  };
});

// Connects one page to one server address.
@Injectable()
export class A2uiLink {
  readonly surfaceId = signal('');
  readonly busy = signal(false);
  readonly error = signal('');
  readonly step = signal('');
  private readonly renderer = inject(A2uiRendererService);

  async run(url: string, forwardedProps: Record<string, unknown> = {}): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await new HttpAgent({ url }).runAgent(
        { forwardedProps },
        {
          onActivitySnapshotEvent: ({ event }) => {
            if (event.activityType === 'a2ui-surface')
              this.receive(event.content['a2ui_operations']);
          },
          onStepStartedEvent: ({ event }) => this.step.set(event.stepName),
          onRunErrorEvent: ({ event }) => this.error.set(event.message),
        },
      );
    } catch (error) {
      this.error.set(String(error));
    } finally {
      this.busy.set(false);
    }
  }

  close(): void {
    const surfaceId = this.surfaceId();
    if (surfaceId)
      this.renderer.processMessages([{ version: '1.0', deleteSurface: { surfaceId } }]);
    this.surfaceId.set('');
  }

  private receive(messages: { createSurface?: { surfaceId: string } }[]): void {
    const created = messages.find((message) => message.createSurface)?.createSurface;
    if (created) this.close();
    this.renderer.processMessages(messages);
    if (created) this.surfaceId.set(created.surfaceId);
  }
}
