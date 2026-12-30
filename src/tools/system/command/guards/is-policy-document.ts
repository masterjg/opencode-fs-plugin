import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';

const SOCKETS_KEY = 'unix_sockets';

/**
 * Structural guard for procage policy documents returned by preset JSON.
 */
export class IsPolicyDocument {
  private readonly socketsKey: string = SOCKETS_KEY;

  /**
   * Checks the ipc condition.
   *
   * @param value The value input.
   * @param socketsKey The sockets key input.
   * @returns The resulting value.
   */
  private static isIpc(value: unknown, socketsKey: string): boolean {
    return IsPolicyDocument.isRecord(value) && Array.isArray(Reflect.get(value, socketsKey));
  }

  /**
   * Checks the record condition.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }

  /**
   * Checks the policy document condition.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public isPolicyDocument(value: unknown): value is ProcagePolicyDocument {
    return IsPolicyDocument.isRecord(value)
      && typeof value.net === 'string'
      && Array.isArray(value.fs)
      && IsPolicyDocument.isIpc(value.ipc, this.socketsKey);
  }
}
