import { CurlAbortErrorMapper } from './curl-abort-error-mapper.js';
import { CurlHttpStatusChecker } from './curl-http-status-checker.js';
import type { CurlInput } from './curl-input.js';
import { CurlPermissionFailure } from './curl-permission-failure.js';
import { CurlRedirectFollower } from './curl-redirect-follower.js';
import type { CurlRedirectPolicy } from './curl-redirect-policy.js';
import { CurlRedirectResolver } from './curl-redirect-resolver.js';
import type { CurlRequest } from './curl-request.js';
import { CurlRequestBuilder } from './curl-request-builder.js';
import { CurlRequester } from './curl-requester.js';
import type { CurlRequestPerformer } from './curl-request-performer.js';
import { CurlResponseDeliverer } from './curl-response-deliverer.js';
import type { FsErrorMapper } from '../../core/execution/fs-error-mapper.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

const DEFAULT_TIMEOUT_MS = 30_000;

interface TimeoutGuard {
  readonly controller: AbortController;
  readonly isTimedOut: () => boolean;
  readonly stop: () => void;
}

/** Executes the `curl` tool with timeout, redirects, and delivery. */
export class CurlHandler implements ToolHandler<CurlInput> {
  private readonly builder: Ro<CurlRequestBuilder> = new CurlRequestBuilder();

  private readonly redirects: Ro<CurlRedirectPolicy> = new CurlRedirectResolver();

  private static failureFor(error: unknown, errors: Ro<FsErrorMapper>): unknown {
    if (error instanceof CurlPermissionFailure) {
      return error.original;
    }
    return errors.map(error);
  }

  private static startTimeout(ctx: Ro<RunContext>, timeoutMs: number): TimeoutGuard {
    const controller: AbortController = new AbortController();
    let timedOut: boolean = false;
    const timer: NodeJS.Timeout = ctx.runtime.setTimeout((): void => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const forwardAbort = (): void => {
      controller.abort();
    };
    ctx.signal.addEventListener(
      'abort',
      forwardAbort,
      { capture: false, once: true },
    );
    return {
      controller,
      isTimedOut: (): boolean => timedOut,
      stop: (): void => {
        ctx.runtime.clearTimeout(timer);
        ctx.signal.removeEventListener('abort', forwardAbort);
      },
    };
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<CurlInput>): Promise<ToolResult> {
    const url: URL = this.redirects.parseUrl(input.url);
    const prepared: CurlRequest = this.builder.prepare(input);
    const timeoutMs: number = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const guard: TimeoutGuard = CurlHandler.startTimeout(ctx, timeoutMs);
    const errors: FsErrorMapper = new CurlAbortErrorMapper(
      guard.controller,
      guard.isTimedOut,
      timeoutMs,
    );
    try {
      return await this.requesterFor(ctx).perform(ctx, {
        errors,
        input,
        prepared,
        signal: guard.controller.signal,
        url,
      });
    } catch (error: unknown) {
      throw CurlHandler.failureFor(error, errors);
    } finally {
      guard.stop();
    }
  }

  private requesterFor(ctx: Ro<RunContext>): CurlRequestPerformer {
    return new CurlRequester({
      deliverer: new CurlResponseDeliverer(ctx.runtime),
      follower: new CurlRedirectFollower(this.redirects),
      status: new CurlHttpStatusChecker(),
    });
  }
}
