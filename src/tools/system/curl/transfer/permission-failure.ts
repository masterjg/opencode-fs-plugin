/**
 * Error wrapper carrying the original host permission failure.
 */
export class PermissionFailure extends Error {
  public readonly original: unknown;

  /**
   * Creates the permission failure instance.
   *
   * @param original The original input.
   */
  public constructor(original: unknown) {
    super('permission denied');
    this.name = 'PermissionFailure';
    this.original = original;
  }
}
