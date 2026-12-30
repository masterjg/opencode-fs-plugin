import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SystemRuntime } from '@/core/runtime/system-runtime.js';

/**
 * Isolated per-test runtime with temp-root and cleanup tracking.
 */
export class TestRuntime implements Runtime {
  public readonly env: Readonly<Record<string, string | undefined>>;

  private readonly base: SystemRuntime = new SystemRuntime();

  private readonly cleanups: (() => void | Promise<void>)[] = [];

  private readonly roots: string[] = [];

  /**
   * Creates the test runtime instance.
   *
   * @param env The env input.
   */
  public constructor(env: Readonly<Record<string, string | undefined>> = {}) {
    this.env = env;
  }

  /**
   * Gets the fetch value.
   *
   * @returns The resulting value.
   */
  public get fetch(): Runtime['fetch'] {
    return this.base.fetch;
  }

  /**
   * Gets the fs value.
   *
   * @returns The resulting value.
   */
  public get fs(): Runtime['fs'] {
    return this.base.fs;
  }

  /**
   * Adds the cleanup.
   *
   * @param cleanup The cleanup input.
   */
  public addCleanup(cleanup: () => void | Promise<void>): void {
    this.cleanups.push(cleanup);
  }

  /**
   * Handles the clear timeout operation.
   *
   * @param handle The handle input.
   */
  public clearTimeout(handle: Ro<NodeJS.Timeout | undefined>): void {
    this.base.clearTimeout(handle);
  }

  /**
   * Creates the temp root.
   *
   * @param prefix The prefix input.
   * @returns The resulting value.
   */
  public async createTempRoot(prefix: string = 'fs-test-'): Promise<string> {
    const root: string = await fs.mkdtemp(path.join(this.base.tmpdir(), prefix));
    this.roots.push(root);
    return root;
  }

  /**
   * Handles the dispose operation.
   */
  public async dispose(): Promise<void> {
    await this.runCleanups();
    await Promise.all(this.roots.map(async (root: string): Promise<void> => {
      await fs.rm(root, { force: true, recursive: true });
    }));
  }

  /**
   * Handles the filesystem id operation.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public async filesystemId(full: string): Promise<string | undefined> {
    return await this.base.filesystemId(full);
  }

  /**
   * Handles the homedir operation.
   *
   * @returns The resulting value.
   */
  public homedir(): string {
    return this.base.homedir();
  }

  /**
   * Handles the now operation.
   *
   * @returns The resulting value.
   */
  public now(): number {
    return this.base.now();
  }

  /**
   * Handles the random bytes operation.
   *
   * @param size The size input.
   * @returns The resulting value.
   */
  public randomBytes(size: number): Buffer {
    return this.base.randomBytes(size);
  }

  /**
   * Sets the timeout.
   *
   * @param callback The callback input.
   * @param ms The ms input.
   * @returns The resulting value.
   */
  public setTimeout(callback: () => void, ms?: number): NodeJS.Timeout {
    return this.base.setTimeout(callback, ms);
  }

  /**
   * Handles the tmpdir operation.
   *
   * @returns The resulting value.
   */
  public tmpdir(): string {
    return this.base.tmpdir();
  }

  /**
   * Handles the umask operation.
   *
   * @returns The resulting value.
   */
  public umask(): number {
    return this.base.umask();
  }

  /**
   * Runs the cleanups.
   */
  private async runCleanups(): Promise<void> {
    const cleanup: (() => void | Promise<void>) | undefined = this.cleanups.pop();
    if (typeof cleanup === 'undefined') {
      return;
    }
    await cleanup();
    await this.runCleanups();
  }
}
