import type { State as JobState } from '@/core/jobs/persistence/state.js';
import type { RenderedResult } from '@/core/contracts/rendered-result.js';

interface JobRecordInit {
  readonly id: string;
  readonly owner: string;
  readonly startedAt: number;
  readonly statusPath: string;
  readonly tool: string;
}

/**
 * Tracked background job with encapsulated lifecycle state.
 */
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

  /**
   * Creates the job record instance.
   *
   * @param init The init input.
   */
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

  /**
   * Gets the done value.
   *
   * @returns The resulting value.
   */
  public get done(): Promise<void> {
    return this.currentDone;
  }

  /**
   * Gets the error value.
   *
   * @returns The resulting value.
   */
  public get error(): string | undefined {
    return this.currentError;
  }

  /**
   * Gets the finished at value.
   *
   * @returns The resulting value.
   */
  public get finishedAt(): number | undefined {
    return this.currentFinishedAt;
  }

  /**
   * Gets the result value.
   *
   * @returns The resulting value.
   */
  public get result(): RenderedResult | undefined {
    return this.currentResult;
  }

  /**
   * Gets the signal value.
   *
   * @returns The resulting value.
   */
  public get signal(): AbortSignal {
    return this.controller.signal;
  }

  /**
   * Gets the state value.
   *
   * @returns The resulting value.
   */
  public get state(): JobState {
    return this.currentState;
  }

  /**
   * Gets the writing value.
   *
   * @returns The resulting value.
   */
  public get writing(): Promise<void> | undefined {
    return this.currentWriting;
  }

  /**
   * Handles the abort operation.
   */
  public abort(): void {
    this.controller.abort();
  }

  /**
   * Handles the begin operation.
   *
   * @param completion The completion input.
   */
  public begin(completion: Promise<void>): void {
    this.currentDone = completion;
  }

  /**
   * Handles the cancel operation.
   */
  public cancel(): void {
    this.currentState = 'cancelled';
  }

  /**
   * Handles the complete operation.
   *
   * @param result The result input.
   */
  public complete(result: RenderedResult): void {
    this.currentState = 'completed';
    this.currentResult = result;
  }

  /**
   * Handles the fail operation.
   *
   * @param message The message input.
   * @param aborted The aborted input.
   */
  public fail(message: string, aborted: boolean): void {
    this.currentState = aborted ? 'cancelled' : 'failed';
    this.currentError = message;
  }

  /**
   * Handles the mark finished operation.
   *
   * @param at The at input.
   */
  public markFinished(at: number): void {
    this.currentFinishedAt = at;
  }

  /**
   * Handles the track write operation.
   *
   * @param write The write input.
   */
  public trackWrite(write: Promise<void>): void {
    this.currentWriting = write;
  }
}
