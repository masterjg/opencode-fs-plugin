import { FOUR, ONE } from '../core/numbers.js';
import {
  fs,
  getRuntime,
  type Runtime,
} from '../core/runtime.js';
import type { DeepReadonly } from '../core/readonly.js';

const mountPointCache: WeakMap<Runtime, Promise<string[]>> = new WeakMap<Runtime, Promise<string[]>>();

/** Reads and decodes the mount table. @returns Mount point list. */
const loadMountPoints = async (): Promise<string[]> => {
  const text: string = await fs.readFile('/proc/self/mountinfo', 'utf8').catch((): string => '');
  return text.split('\n').flatMap((line: string): string[] => {
    const point: string | undefined = line.split(' ')[FOUR];
    return typeof point === 'undefined'
      ? []
      : [
        point.replaceAll(/\\(?<octal>[0-7]{3})/gu, (...args: DeepReadonly<[string, string]>): string => {
          const code: number = Number.parseInt(args[ONE], 8);
          return String.fromCharCode(code);
        }),
      ];
  });
};

/** Resolves the mount point containing a path. @param full - Absolute path. @returns Deepest covering mount point. */
export const mountPoint = async (full: string): Promise<string> => {
  const runtime: Runtime = getRuntime();
  const pending: Promise<string[]> = mountPointCache.get(runtime) ?? loadMountPoints();
  mountPointCache.set(runtime, pending);
  let best: string = '/';
  for (const point of await pending) {
    if ((full === point || full.startsWith(point === '/' ? '/' : `${point}/`)) && point.length > best.length) {
      best = point;
    }
  }
  return best;
};
