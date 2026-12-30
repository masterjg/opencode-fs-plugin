import { AbortErrorMapper as CurlAbortErrorMapper } from '@/tools/system/curl/transfer/abort-error-mapper.js';
import { StatusChecker as CurlHttpStatusChecker } from '@/tools/system/curl/http/status-checker.js';
import type { Input as CurlInput } from '@/tools/system/curl/input.js';
import { PermissionFailure as CurlPermissionFailure } from '@/tools/system/curl/transfer/permission-failure.js';
import { Follower as CurlRedirectFollower } from '@/tools/system/curl/redirect/follower.js';
import { Resolver as CurlRedirectResolver } from '@/tools/system/curl/redirect/resolver.js';
import type { Request as CurlRequest } from '@/tools/system/curl/request.js';
import { RequestBuilder as CurlRequestBuilder } from '@/tools/system/curl/request-builder.js';
import { Requester as CurlRequester } from '@/tools/system/curl/requester.js';
import { Deliverer as CurlResponseDeliverer } from '@/tools/system/curl/response/deliverer.js';
import type { FsErrorMapper } from '@/core/execution/fs-error-mapper.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_TIMEOUT_MS = 30_000;

interface TimeoutGuard {
  readonly controller: AbortController;
  readonly isTimedOut: () => boolean;
  readonly stop: () => void;
}

/**
 * Executes the `curl` tool with timeout, redirects, and delivery.
 */
export class Handler implements ToolHandler<CurlInput> {
  private readonly builder: CurlRequestBuilder = new CurlRequestBuilder();

  private readonly redirects: CurlRedirectResolver = new CurlRedirectResolver();

  /**
   * Handles the failure for operation.
   *
   * @param error The error input.
   * @param errors The errors input.
   * @returns The resulting value.
   */
  private static failureFor(error: unknown, errors: Ro<FsErrorMapper>): unknown {
    if (error instanceof CurlPermissionFailure) {
      return error.original;
    }
    return errors.map(error);
  }

  /**
   * Starts the timeout.
   *
   * @param ctx The ctx input.
   * @param timeoutMs The timeout ms input.
   * @returns The resulting value.
   */
  private static startTimeout(ctx: Ro<RunContext>, timeoutMs: number): TimeoutGuard {
    const controller: AbortController = new AbortController();
    let timedOut: boolean = false;
    const timer: NodeJS.Timeout = ctx.runtime.setTimeout((): void => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    /**
     * Handles the forward abort operation.
     */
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

      /**
       * Checks the timed out condition.
       *
       * @returns The resulting value.
       */
      isTimedOut: (): boolean => timedOut,

      /**
       * Stops the configured value.
       */
      stop: (): void => {
        ctx.runtime.clearTimeout(timer);
        ctx.signal.removeEventListener('abort', forwardAbort);
      },
    };
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<CurlInput>): Promise<ToolResult> {
    const url: URL = this.redirects.parseUrl(input.url);
    const prepared: CurlRequest = this.builder.prepare(input);
    const timeoutMs: number = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const guard: TimeoutGuard = Handler.startTimeout(ctx, timeoutMs);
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
      throw Handler.failureFor(error, errors);
    } finally {
      guard.stop();
    }
  }

  /**
   * Handles the requester for operation.
   *
   * @param ctx The ctx input.
   * @returns The resulting value.
   */
  private requesterFor(ctx: Ro<RunContext>): CurlRequester {
    return new CurlRequester({
      deliverer: new CurlResponseDeliverer(ctx.runtime),
      follower: new CurlRedirectFollower(this.redirects),
      status: new CurlHttpStatusChecker(),
    });
  }
}
