import { CollectionSizes } from '@/core/collection-sizes.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { GapDetector as ProxyGapDetector } from '@/tools/system/command/proxy/gap-detector.js';

const DEFAULT_REASON = "procage's egress proxy is unavailable on this host";

const PROXY_CONSTRUCT = 'net-proxy';

/**
 * Extracts a net-proxy capability gap reason from a procage policy failure.
 */
export class GapReason implements ProxyGapDetector {
  private readonly defaultReason: string = DEFAULT_REASON;

  private readonly proxyConstruct: string = PROXY_CONSTRUCT;

  /**
   * Checks the gap array.
   *
   * @param error The error input.
   * @returns The resulting value.
   */
  private static checkGapArray(error: unknown): error is Error & { readonly gaps: readonly unknown[] } {
    return error instanceof Error
      && 'gaps' in error
      && Array.isArray(Reflect.get(error, 'gaps'));
  }

  /**
   * Checks the gap error.
   *
   * @param error The error input.
   * @param api The api input.
   * @returns The resulting value.
   */
  private static checkGapError(error: unknown, api: unknown): boolean {
    if (typeof api !== 'object' || api === null || !('capabilityGapError' in api)) {
      return false;
    }
    const gapErrorClass: unknown = Reflect.get(api, 'capabilityGapError');
    if (typeof gapErrorClass !== 'function') {
      return false;
    }
    return error instanceof gapErrorClass;
  }

  /**
   * Handles the reason operation.
   *
   * @param error The error input.
   * @param api The api input.
   * @returns The resulting value.
   */
  public reason(error: unknown, api: unknown): string | undefined {
    if (!GapReason.checkGapError(error, api) || !GapReason.checkGapArray(error)) {
      return NO_VALUE;
    }
    if (!error.gaps.some((gap: unknown): boolean => this.isProxyGap(gap))) {
      return NO_VALUE;
    }
    const message: string = error.message.trim();
    return message.length > CollectionSizes.empty ? message : this.defaultReason;
  }

  /**
   * Checks the proxy gap condition.
   *
   * @param gap The gap input.
   * @returns The resulting value.
   */
  private isProxyGap(gap: unknown): boolean {
    if (typeof gap !== 'object' || gap === null) {
      return false;
    }
    return 'construct' in gap && gap.construct === this.proxyConstruct;
  }
}
