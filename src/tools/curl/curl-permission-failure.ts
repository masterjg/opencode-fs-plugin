import type { CurlPermissionDenial } from './curl-permission-denial.js';

/** Error wrapper carrying the original host permission failure. */
export class CurlPermissionFailure extends Error implements CurlPermissionDenial {
  public readonly original: unknown;

  public constructor(original: unknown) {
    super('permission denied');
    this.name = 'CurlPermissionFailure';
    this.original = original;
  }
}
