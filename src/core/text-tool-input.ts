import {
  collect,
  inputStream,
  lines,
} from './stream.js';
import { type InputTarget, resolveReadTargets } from './targets.js';
import type { DeepReadonly } from './readonly.js';
import type { RunContext } from './types.js';
import type { TextLine } from './text-tool-output.js';

interface WithTargets {
  readonly targets: InputTarget[];
}
interface OpenInput extends WithTargets {
  readonly stream: AsyncIterable<Buffer>;
}
interface CollectedInput extends WithTargets {
  readonly data: Buffer;
}
interface LineInput extends WithTargets {
  readonly stream: AsyncIterable<TextLine>;
}
type ByteSource = AsyncIterable<Buffer> | undefined;

/**
 * Maps resolved targets to their full paths.
 * @param targets - Resolved input targets.
 * @returns Full paths in caller order.
 */
const fullPaths = function fullPaths(targets: DeepReadonly<readonly InputTarget[]>): string[] {
  return targets.map((target: DeepReadonly<InputTarget>): string => target.full);
};

/**
 * Resolves read targets and opens their combined byte stream.
 * @param ctx - Context carrying the sandbox and concurrency limit.
 * @param paths - Requested input paths.
 * @param stdin - Piped bytes used when no path is given.
 * @returns Targets paired with the open stream.
 */
export const openInput = async function openInput(
  ctx: DeepReadonly<RunContext>,
  paths: readonly string[],
  stdin?: DeepReadonly<ByteSource>,
): Promise<OpenInput> {
  const targets: InputTarget[] = await resolveReadTargets(ctx, paths);
  return { stream: inputStream(fullPaths(targets), stdin), targets };
};

/**
 * Collects all input into one buffer.
 * @param ctx - Context carrying the sandbox and concurrency limit.
 * @param paths - Requested input paths.
 * @param stdin - Piped bytes used when no path is given.
 * @returns Targets paired with the collected buffer.
 */
export const readInput = async function readInput(
  ...[
    ctx,
    paths,
    stdin,
  ]: DeepReadonly<[
    RunContext,
    readonly string[],
    ByteSource,
  ]>
): Promise<CollectedInput> {
  const { targets, stream } = await openInput(
    ctx,
    paths,
    stdin,
  );
  return { data: await collect(stream), targets };
};

/**
 * Splits the selected input into text lines.
 * @param ctx - Context carrying the sandbox and concurrency limit.
 * @param paths - Requested input paths.
 * @param stdin - Piped bytes used when no path is given.
 * @returns Targets paired with the line stream.
 */
export const readInputLines = async (
  ctx: DeepReadonly<RunContext>,
  paths: readonly string[],
  stdin: DeepReadonly<AsyncIterable<Buffer> | undefined>,
): Promise<LineInput> => {
  const { targets, stream } = await openInput(
    ctx,
    paths,
    stdin,
  );
  return { stream: lines(stream), targets };
};
