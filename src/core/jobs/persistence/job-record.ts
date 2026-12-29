import type { State as JobState } from '@/core/jobs/persistence/state.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';

interface JobRecordInit {
  readonly id: string;
  readonly owner: string;
  readonly startedAt: number;
  readonly statusPath: string;
  readonly tool: string;
}

/** Tracked background job with encapsulated lifecycle state. */
export class JobRecord {
  public readonly id: string;

  public readonly owner: string;

  public readonly startedAt: number;

  public readonly statusPath: string;

  public readonly tool: string;

  private readonly controller: AbortController = new AbortController();

  private currentDone: Promise<void> = Promise.resolve();

  private currentError: string | undefined;

  private currentFinishedAt: number | undefined;

  private currentResult: RenderedResult | undefined;

  private currentState: JobState = 'running';

  private currentWriting: Promise<void> | undefined;

  public constructor(init: JobRecordInit) {
    const {
      id,
      owner,
      startedAt,
      statusPath,
      tool,
    } = init;
    this.id = id;
    this.owner = owner;
    this.startedAt = startedAt;
    this.statusPath = statusPath;
    this.tool = tool;
  }

  public get done(): Promise<void> {
    return this.currentDone;
  }

  public get error(): string | undefined {
    return this.currentError;
  }

  public get finishedAt(): number | undefined {
    return this.currentFinishedAt;
  }

  public get result(): RenderedResult | undefined {
    return this.currentResult;
  }

  public get signal(): AbortSignal {
    return this.controller.signal;
  }

  public get state(): JobState {
    return this.currentState;
  }

  public get writing(): Promise<void> | undefined {
    return this.currentWriting;
  }

  public abort(): void {
    this.controller.abort();
  }

  public begin(completion: Promise<void>): void {
    this.currentDone = completion;
  }

  public cancel(): void {
    this.currentState = 'cancelled';
  }

  public complete(result: RenderedResult): void {
    this.currentState = 'completed';
    this.currentResult = result;
  }

  public fail(message: string, aborted: boolean): void {
    this.currentState = aborted ? 'cancelled' : 'failed';
    this.currentError = message;
  }

  public markFinished(at: number): void {
    this.currentFinishedAt = at;
  }

  public trackWrite(write: Promise<void>): void {
    this.currentWriting = write;
  }
}
