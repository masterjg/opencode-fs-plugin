import * as fsPromises from 'node:fs/promises';
import * as os from 'node:os';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import { LinuxFilesystemIdReader } from '@/core/fs/paths/metadata/linux-filesystem-id-reader.js';
import { randomBytes as nodeRandomBytes } from 'node:crypto';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/** Platform runtime backed by Node.js filesystem, OS, clock, and crypto APIs. */
export class SystemRuntime implements Runtime {
  public readonly env = process.env;

  public readonly fetch = globalThis.fetch.bind(globalThis);

  public readonly fs = fsPromises;

  private readonly clockNow = Date.now;

  private readonly filesystemIdReader: LinuxFilesystemIdReader = new LinuxFilesystemIdReader();

  private readonly nodeClearTimeout = globalThis.clearTimeout.bind(globalThis);

  private readonly nodeRandomBytes: (size: number) => Buffer = nodeRandomBytes;

  private readonly nodeSetTimeout = globalThis.setTimeout.bind(globalThis);

  private readonly processUmask: number;

  private readonly systemHomedir = os.homedir;

  private readonly systemTmpdir = os.tmpdir;

  public constructor() {
    const current: number = process.umask(FileModeMasks.defaultUmask);
    process.umask(current);
    this.processUmask = current;
  }

  public clearTimeout(handle: Ro<NodeJS.Timeout | undefined>): void {
    this.nodeClearTimeout(handle);
  }

  /** Reads the native filesystem ID formatted like GNU stat -f. */
  public async filesystemId(full: string): Promise<string | undefined> {
    return await Promise.resolve(this.filesystemIdReader.read(full));
  }

  public homedir(): string {
    return this.systemHomedir();
  }

  public now(): number {
    return this.clockNow();
  }

  public randomBytes(size: number): Buffer {
    return this.nodeRandomBytes(size);
  }

  public setTimeout(callback: () => void, ms?: number): NodeJS.Timeout {
    return this.nodeSetTimeout(callback, ms);
  }

  public tmpdir(): string {
    return this.systemTmpdir();
  }

  public umask(): number {
    return this.processUmask;
  }
}
