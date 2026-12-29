import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SystemRuntime } from '@/core/runtime/system-runtime.js';

/** Isolated per-test runtime with temp-root and cleanup tracking. */
export class TestRuntime implements Runtime {
  public readonly env: Readonly<Record<string, string | undefined>>;

  private readonly base: SystemRuntime = new SystemRuntime();

  private readonly cleanups: (() => void | Promise<void>)[] = [];

  private readonly roots: string[] = [];

  public constructor(env: Readonly<Record<string, string | undefined>> = {}) {
    this.env = env;
  }

  public get fetch(): Runtime['fetch'] {
    return this.base.fetch;
  }

  public get fs(): Runtime['fs'] {
    return this.base.fs;
  }

  public addCleanup(cleanup: () => void | Promise<void>): void {
    this.cleanups.push(cleanup);
  }

  public clearTimeout(handle: Ro<NodeJS.Timeout | undefined>): void {
    this.base.clearTimeout(handle);
  }

  public async createTempRoot(prefix: string = 'fs-test-'): Promise<string> {
    const root: string = await fs.mkdtemp(path.join(this.base.tmpdir(), prefix));
    this.roots.push(root);
    return root;
  }

  public async dispose(): Promise<void> {
    await this.runCleanups();
    await Promise.all(this.roots.map(async (root: string): Promise<void> => {
      await fs.rm(root, { force: true, recursive: true });
    }));
  }

  public async filesystemId(full: string): Promise<string | undefined> {
    return await this.base.filesystemId(full);
  }

  public homedir(): string {
    return this.base.homedir();
  }

  public now(): number {
    return this.base.now();
  }

  public randomBytes(size: number): Buffer {
    return this.base.randomBytes(size);
  }

  public setTimeout(callback: () => void, ms?: number): NodeJS.Timeout {
    return this.base.setTimeout(callback, ms);
  }

  public tmpdir(): string {
    return this.base.tmpdir();
  }

  public umask(): number {
    return this.base.umask();
  }

  private async runCleanups(): Promise<void> {
    const cleanup: (() => void | Promise<void>) | undefined = this.cleanups.pop();
    if (typeof cleanup === 'undefined') {
      return;
    }
    await cleanup();
    await this.runCleanups();
  }
}
