import type {
  DiffItem,
  DirPair,
  Step,
} from './diff-common.js';
import { outputBoundary, throwIfAborted } from '../core/safe-output.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
export const missingItem = (
  pair: Ro<DirPair>,
  { leftExists, name }: Ro<{ leftExists: boolean; name: string }>,
): DiffItem => {
  const source: string = leftExists ? pair.left : pair.right;
  return { kind: 'text', text: `Only in ${source}: ${name}\n` };
};
const isExcluded = (name: string, exclude: Ro<string[] | undefined>): boolean => {
  const patterns: readonly string[] = exclude ?? [];
  return patterns.some((pattern: string): boolean => name.includes(pattern.replaceAll('*', '')));
};
export const collectNames = async (request: Ro<Step<readonly string[]>>): Promise<Set<string>> => {
  throwIfAborted(request.call.ctx.signal);
  const names: Set<string> = new Set<string>();
  await eachSequential(request.value, async (dir): Promise<void> => {
    throwIfAborted(request.call.ctx.signal);
    for (const name of await fs.readdir(dir)) {
      throwIfAborted(request.call.ctx.signal);
      if (isExcluded(name, request.call.input.exclude)) {
        continue;
      }
      names.add(name);
    }
  });
  return mk(names, /msv/u);
};
export const readDiffFile = async (request: Ro<Step<string>>): Promise<Buffer> => {
  if ((await fs.lstat(request.value)).isSymbolicLink()) {
    const { call, value: file } = request;
    const target: ResolvedTarget = await call.ctx.sandbox.resolveFollow(file);
    await call.ctx.permission.assert([{ boundary: outputBoundary(target.full), target }]);
    return await fs.readFile(target.full);
  }
  return await fs.readFile(request.value);
};
