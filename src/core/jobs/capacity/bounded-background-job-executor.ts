
import type { BoundedJobResultBounder } from './bounded-job-result-bounder.js';
import type { RenderedResult } from '../../contracts/rendered-result.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Executes a background job body and bounds its rendered result. */
export class BoundedBackgroundJobExecutor {
  private readonly bounder: BoundedJobResultBounder;

  public constructor(bounder: BoundedJobResultBounder) {
    this.bounder = bounder;
  }

  public async execute(
    run: (jobSignal: Ro<AbortSignal>) => Promise<RenderedResult>,
    signal: Ro<AbortSignal>,
  ): Promise<RenderedResult> {
    const result: RenderedResult = await run(signal);
    return this.bounder.bound(result);
  }
}
