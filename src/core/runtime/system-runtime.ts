import * as fsPromises from 'node:fs/promises';
import * as os from 'node:os';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import { LinuxFilesystemIdReader } from '@/core/fs/paths/metadata/linux-filesystem-id-reader.js';
import { randomBytes as nodeRandomBytes } from 'node:crypto';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/**
 * Platform runtime backed by Node.js filesystem, OS, clock, and crypto APIs.
 */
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

  /**
   * Handles the clear timeout operation.
   *
   * @param handle The handle input.
   */
  public clearTimeout(handle: Ro<NodeJS.Timeout | undefined>): void {
    this.nodeClearTimeout(handle);
  }

  /**
   * Reads the native filesystem ID formatted like GNU stat -f.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public async filesystemId(full: string): Promise<string | undefined> {
    return await Promise.resolve(this.filesystemIdReader.read(full));
  }

  /**
   * Handles the homedir operation.
   *
   * @returns The resulting value.
   */
  public homedir(): string {
    return this.systemHomedir();
  }

  /**
   * Handles the now operation.
   *
   * @returns The resulting value.
   */
  public now(): number {
    return this.clockNow();
  }

  /**
   * Handles the random bytes operation.
   *
   * @param size The size input.
   * @returns The resulting value.
   */
  public randomBytes(size: number): Buffer {
    return this.nodeRandomBytes(size);
  }

  /**
   * Sets the timeout.
   *
   * @param callback The callback input.
   * @param ms The ms input.
   * @returns The resulting value.
   */
  public setTimeout(callback: () => void, ms?: number): NodeJS.Timeout {
    return this.nodeSetTimeout(callback, ms);
  }

  /**
   * Handles the tmpdir operation.
   *
   * @returns The resulting value.
   */
  public tmpdir(): string {
    return this.systemTmpdir();
  }

  /**
   * Handles the umask operation.
   *
   * @returns The resulting value.
   */
  public umask(): number {
    return this.processUmask;
  }
}
