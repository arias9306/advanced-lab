import { Component, computed, signal } from '@angular/core';
import { buildResumeArray, HttpAgent, type Interrupt, isInterruptExpired } from '@ag-ui/client';

type Choice = 'approve' | 'reject' | 'skip';
interface Row {
  interrupt: Interrupt;
  orderId: string;
  paid: number;
  amount: number;
  choice: Choice | null;
}

@Component({
  selector: 'app-refunds',
  template: `
    <h1>Refund desk</h1>
    <button (click)="ask()" [disabled]="busy()">Find refunds</button>
    @if (error()) {
      <p class="error">{{ error() }}</p>
    }

    <p>{{ text() }}</p>

    <div class="cards">
      @for (row of rows(); track row.interrupt.id; let i = $index) {
        <section class="card">
          <h2>{{ row.orderId }}</h2>
          <p>{{ row.interrupt.message }}</p>
          <label
            >Amount
            <input
              type="number"
              min="1"
              [max]="row.paid"
              [value]="row.amount"
              (input)="edit(i, { amount: $any($event.target).valueAsNumber })"
            />
          </label>
          <p class="row">
            @for (choice of choices; track choice) {
              <button [class.quiet]="row.choice !== choice" (click)="edit(i, { choice })">
                {{ choice }}
              </button>
            }
          </p>
        </section>
      }
    </div>
    @if (rows().length) {
      <button (click)="send()" [disabled]="busy() || !ready()">Send all answers</button>
    }
    <ul>
      @for (result of results(); track $index) {
        <li>{{ result }}</li>
      }
    </ul>
  `,
})
export class Refunds {
  protected readonly choices: Choice[] = ['approve', 'reject', 'skip'];
  protected readonly rows = signal<Row[]>([]);
  protected readonly results = signal<string[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly text = signal('');
  protected readonly ready = computed(() =>
    this.rows().every((row) => row.choice && row.amount > 0),
  );
  private agent = this.newAgent();

  protected ask(): Promise<void> {
    this.agent = this.newAgent(); // a new conversation, without old questions
    this.results.set([]);
    return this.run();
  }

  protected edit(index: number, change: Partial<Row>): void {
    this.rows.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  }

  protected async send(): Promise<void> {
    const rows = this.rows();
    if (rows.some((row) => isInterruptExpired(row.interrupt))) {
      this.error.set('These approvals have expired. Find the refunds again.');
      return;
    }
    const answers = Object.fromEntries(rows.map((row) => [row.interrupt.id, this.answer(row)]));
    await this.run(
      buildResumeArray(
        rows.map((row) => row.interrupt),
        answers,
      ),
    );
  }

  private answer(row: Row) {
    if (row.choice === 'skip') return { status: 'cancelled' as const };
    if (row.choice === 'reject')
      return { status: 'resolved' as const, payload: { approved: false } };
    const editedArgs = { orderId: row.orderId, amount: row.amount }; // the full arguments, not only the change
    return { status: 'resolved' as const, payload: { approved: true, editedArgs } };
  }

  private async run(resume?: ReturnType<typeof buildResumeArray>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.text.set('');
    try {
      await this.agent.runAgent(
        { resume },
        {
          onToolCallResultEvent: ({ event }) => {
            this.results.update((list) => [...list, String(event.content)]);
          },
          onTextMessageEndEvent: ({ textMessageBuffer }) => this.text.set(textMessageBuffer),
          onRunErrorEvent: ({ event }) => this.error.set(event.message),
        },
      );
      if (!this.error()) {
        this.rows.set(this.agent.pendingInterrupts.map((interrupt) => this.toRow(interrupt)));
      }
    } catch (error) {
      this.error.set(String(error));
    } finally {
      this.busy.set(false);
    }
  }

  private toRow(interrupt: Interrupt): Row {
    const { args, paid } = interrupt.metadata as {
      args: { orderId: string; amount: number };
      paid: number;
    };
    return { interrupt, orderId: args.orderId, amount: args.amount, paid, choice: null };
  }

  private newAgent(): HttpAgent {
    return new HttpAgent({ url: 'http://localhost:4300/refunds' });
  }
}
