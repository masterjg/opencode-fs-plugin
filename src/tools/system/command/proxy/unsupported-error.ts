/**
 * Signals that a proxied procage policy cannot be built on this host.
 */
export class UnsupportedError extends Error {
  public override readonly name: string = 'UnsupportedError';
}
