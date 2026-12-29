import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';

const SOCKETS_KEY = 'unix_sockets';

/** Structural guard for procage policy documents returned by preset JSON. */
export class IsPolicyDocument {
  private readonly socketsKey: string = SOCKETS_KEY;

  private static isIpc(value: unknown, socketsKey: string): boolean {
    return IsPolicyDocument.isRecord(value) && Array.isArray(Reflect.get(value, socketsKey));
  }

  private static isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }

  public isPolicyDocument(value: unknown): value is ProcagePolicyDocument {
    return IsPolicyDocument.isRecord(value)
      && typeof value.net === 'string'
      && Array.isArray(value.fs)
      && IsPolicyDocument.isIpc(value.ipc, this.socketsKey);
  }
}
