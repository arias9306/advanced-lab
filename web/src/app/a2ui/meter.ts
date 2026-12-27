import { Component, computed } from '@angular/core';
import { CatalogComponent } from '@a2ui/angular';
import type { ComponentApi } from '@a2ui/web_core';
import { DynamicNumberSchema } from '@a2ui/web_core/v1_0';
import { z } from 'zod'; // version 3 schemas, for A2UI

export const MeterApi = {
  name: 'Meter',
  schema: z.object({ value: DynamicNumberSchema, max: DynamicNumberSchema }),
} satisfies ComponentApi;

@Component({
  selector: 'app-meter',
  template: `
    <div
      class="track"
      role="meter"
      [attr.aria-valuenow]="value()"
      aria-valuemin="0"
      [attr.aria-valuemax]="max()"
    >
      <div class="fill" [class.full]="value() >= max()" [style.width.%]="percent()"></div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .track {
      height: 0.6rem;
      border-radius: 1rem;
      background: #dde1e7;
      overflow: hidden;
    }
    .fill {
      height: 100%;
      background: #1f5fbf;
      transition: width 0.4s;
    }
    .fill.full {
      background: #b3261e;
    }
  `,
})
export class Meter extends CatalogComponent<typeof MeterApi> {
  protected readonly value = computed(() => Number(this.props().value?.value() ?? 0));
  protected readonly max = computed(() => Number(this.props().max?.value() ?? 0));
  protected readonly percent = computed(() =>
    this.max() > 0 ? Math.min(100, (this.value() / this.max()) * 100) : 0,
  );
}
