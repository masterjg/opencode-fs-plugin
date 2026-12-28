/** Signals that a proxied procage policy cannot be built on this host. */
export class ProxyUnsupportedError extends Error {
  public override readonly name: string = 'ProxyUnsupportedError';
}
