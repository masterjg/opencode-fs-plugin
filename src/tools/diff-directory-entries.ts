import type {
  DiffItem,
  DirPair,
  Step,
} from './diff-common.js';
import { outputBoundary, throwIfAborted } from '../core/safe-output.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { fs } from '../core/runtime.js';
import type { ResolvedTarget } from '../core/sandbox.js';

/**
 * Builds the "Only in" entry for a name that exists on one side only.
 *
 * @param pair - The two directory roots.
 * @param request - Entry name and existence flag.
 * @returns The informational entry.
 */
export const missingItem = (
  pair: DeepReadonly<DirPair>,
  { leftExists, name }: DeepReadonly<{ leftExists: boolean; name: string }>,
): DiffItem => {
  const source: string = leftExists ? pair.left : pair.right;
  return { kind: 'text', text: `Only in ${source}: ${name}\n` };
};

/**
 * Returns true when the entry name contains one of the exclusion globs.
 *
 * @param name - Entry name.
 * @param exclude - Exclusion globs.
 * @returns Whether the name is excluded.
 */
const isExcluded = (name: string, exclude: DeepReadonly<string[] | undefined>): boolean => {
  const patterns: readonly string[] = exclude ?? [];
  return patterns.some((pattern: string): boolean => name.includes(pattern.replaceAll('*', '')));
};

/**
 * Collects the union of both directory listings, applying exclusion globs.
 *
 * @param request - Directory roots with the run context and tool input.
 * @returns The union of entry names.
 */
export const collectNames = async (request: DeepReadonly<Step<readonly string[]>>): Promise<Set<string>> => {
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
  return names;
};

/**
 * Recursive diff reads regular children directly. A symlink child is resolved and gated first, so an external link
 * cannot be read without permission.
 *
 * @param request - Run context, tool input and child path.
 * @returns The child bytes.
 */
export const readDiffFile = async (request: DeepReadonly<Step<string>>): Promise<Buffer> => {
  if ((await fs.lstat(request.value)).isSymbolicLink()) {
    const { call, value: file } = request;
    const target: ResolvedTarget = await call.ctx.sandbox.resolveFollow(file);
    await call.ctx.permission.assert([{ boundary: outputBoundary(target.full), target }]);
    return await fs.readFile(target.full);
  }
  return await fs.readFile(request.value);
};
