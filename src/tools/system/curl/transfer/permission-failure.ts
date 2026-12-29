/** Error wrapper carrying the original host permission failure. */
export class CurlPermissionFailure extends Error {
  public readonly original: unknown;

  public constructor(original: unknown) {
    super('permission denied');
    this.name = 'CurlPermissionFailure';
    this.original = original;
  }
}
