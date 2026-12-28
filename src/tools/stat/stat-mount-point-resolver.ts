import { FOUR } from '@/core/support/numbers/four.js';
import { MountInfoLineParser } from '@/tools/shared/mountinfo/mount-info-line-parser.js';
import type { MountInfoParser } from '@/tools/shared/mountinfo/mount-info-parser.js';
import type { MountInfoReader } from '@/tools/shared/mountinfo/mount-info-reader.js';
import { ProcMountInfoReader } from '@/tools/shared/mountinfo/proc-mount-info-reader.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const EMPTY = '';
const NEWLINE = '\n';
const ROOT = '/';
const SPACE = ' ';

/** Resolves the best matching mount point for stat paths from mountinfo. */
export class StatMountPointResolver {
  private readonly cache: WeakMap<Ro<Runtime>, Promise<string[]>> = new WeakMap<
    Ro<Runtime>,
    Promise<string[]>
  >();

  private readonly parser: MountInfoParser = new MountInfoLineParser();

  private readonly reader: MountInfoReader = new ProcMountInfoReader();

  /** Reports whether a path is at or below one mount point. */
  private static matches(full: string, point: string): boolean {
    if (full === point) {
      return true;
    }
    return full.startsWith(point === ROOT ? ROOT : `${point}/`);
  }

  /** Returns the longest mount point containing the path. */
  public async resolve(runtime: Ro<Runtime>, full: string): Promise<string> {
    const targets: string[] = await this.load(runtime);
    let best: string = ROOT;
    for (const target of targets) {
      if (StatMountPointResolver.matches(full, target) && target.length > best.length) {
        best = target;
      }
    }
    return best;
  }

  /** Loads and caches mount targets for one runtime. */
  private async load(runtime: Ro<Runtime>): Promise<string[]> {
    const cached: Promise<string[]> | undefined = this.cache.get(runtime);
    if (typeof cached !== 'undefined') {
      return await cached;
    }
    const pending: Promise<string[]> = this.readMountPoints(runtime);
    this.cache.set(runtime, pending);
    return await pending;
  }

  /** Parses mount targets from mountinfo, tolerating read failures. */
  private async readMountPoints(runtime: Ro<Runtime>): Promise<string[]> {
    const text: string = await this.reader.read(runtime).catch((): string => EMPTY);
    const targets: string[] = [];
    for (const line of text.split(NEWLINE)) {
      const fields: string[] = line.split(SPACE);
      if (fields.length > FOUR) {
        targets.push(this.parser.parse(line).target);
      }
    }
    return targets;
  }
}
