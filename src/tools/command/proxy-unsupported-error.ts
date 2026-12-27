import type { ProxyUnsupportedFailure } from './proxy-unsupported-failure.js';

/** Signals that a proxied procage policy cannot be built on this host. */
export class ProxyUnsupportedError extends Error implements ProxyUnsupportedFailure {
  public override readonly name: string = 'ProxyUnsupportedError';
}
