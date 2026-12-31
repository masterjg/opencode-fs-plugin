import type { MountInfo } from '@/core/fs/mountinfo/mount-info.js';
import { LineParser as MountInfoLineParser } from '@/core/fs/mountinfo/line-parser.js';
import { ProcMountInfoReader } from '@/core/fs/mountinfo/proc-mount-info-reader.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const EMPTY = '';

const NEWLINE = '\n';

const ROOT = '/';

const SPACE = ' ';

/**
 * Resolves the best matching mountinfo entry for absolute paths.
 */
export class Resolver {
  private readonly cache: WeakMap<Ro<Runtime>, Promise<readonly MountInfo[]>> = new WeakMap<
    Ro<Runtime>,
    Promise<readonly MountInfo[]>
  >();

  private readonly parser: MountInfoLineParser = new MountInfoLineParser();

  private readonly reader: ProcMountInfoReader = new ProcMountInfoReader();

  /**
   * Reports whether a path is at or below one mount target.
   *
   * @param full The full input.
   * @param target The target input.
   * @returns The resulting value.
   */
  private static matches(full: string, target: string): boolean {
    if (full === target) {
      return true;
    }
    return full.startsWith(target === ROOT ? ROOT : `${target}/`);
  }

  /**
   * Returns all parsed mount entries.
   *
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  public async all(runtime: Ro<Runtime>): Promise<readonly MountInfo[]> {
    return await this.load(runtime);
  }

  /**
   * Returns the longest mount entry containing the path, if any.
   *
   * @param runtime The runtime input.
   * @param full The full input.
   * @returns The resulting value.
   */
  public async resolve(runtime: Ro<Runtime>, full: string): Promise<MountInfo | undefined> {
    const mounts: readonly MountInfo[] = await this.load(runtime);
    let best: MountInfo | undefined;
    for (const mount of mounts) {
      if (Resolver.matches(full, mount.target)
        && (typeof best === 'undefined' || mount.target.length > best.target.length)) {
        best = mount;
      }
    }
    return best;
  }

  /**
   * Loads and caches parsed mount entries for one runtime.
   *
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  private async load(runtime: Ro<Runtime>): Promise<readonly MountInfo[]> {
    const cached: Promise<readonly MountInfo[]> | undefined = this.cache.get(runtime);
    if (typeof cached !== 'undefined') {
      return await cached;
    }
    const pending: Promise<readonly MountInfo[]> = this.readMounts(runtime);
    this.cache.set(runtime, pending);
    return await pending;
  }

  /**
   * Parses mountinfo rows while tolerating read failures.
   *
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  private async readMounts(runtime: Ro<Runtime>): Promise<readonly MountInfo[]> {
    const text: string = await this.reader.read(runtime).catch((): string => EMPTY);
    const mounts: MountInfo[] = [];
    for (const line of text.split(NEWLINE)) {
      const fields: string[] = line.split(SPACE);
      if (fields.indexOf('-') > SequenceIndexes.first) {
        mounts.push(this.parser.parse(line));
      }
    }
    return mounts;
  }
}
