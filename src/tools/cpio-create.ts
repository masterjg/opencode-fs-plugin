import {
  type CollectedEntry,
  collectEntry,
  directoryChildren,
  sourceBase,
  stdinEntry,
} from './cpio-members.js';
import { encode, type Entry } from './cpio-format.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
} from '../core/types.js';
import type { CpioInput } from './cpio-schema.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { throwIfAborted } from '../core/safe-output.js';
import { writeArchiveOutput } from '../core/archive-util.js';
import { ZERO } from '../core/numbers.js';

/**
 * Collects stream input or filesystem members for a new archive. Directory sources contribute their descendants as
 * well.
 *
 * @param ctx - Run context.
 * @param input - Validated cpio input.
 * @param io - Tool IO for stdin create.
 * @returns Encoded member records in request order.
 * @remarks Paths are walked in request order.
 */
const collectEntries = async (
  ctx: DeepReadonly<RunContext>,
  io: DeepReadonly<IO>,
  input: DeepReadonly<CpioInput>,
): Promise<Entry[]> => {
  if (typeof input.paths === 'undefined' || input.paths.length === ZERO) {
    return [await stdinEntry(input, io)];
  }
  const base: string = await sourceBase(ctx, input.directory);
  const entries: Entry[] = [];
  await eachSequential(input.paths, async (requested): Promise<void> => {
    const source: CollectedEntry = await collectEntry(
      ctx,
      base,
      requested,
    );
    entries.push(source.entry);
    if (source.directory) {
      entries.push(...await directoryChildren(
        ctx,
        source.target,
        source.entry.name,
      ));
    }
  });
  return entries;
};

/**
 * Encodes and writes the requested cpio members.
 *
 * @param ctx - Run context.
 * @param input - Validated cpio input.
 * @param io - Tool IO for stdin create.
 * @param archive - Resolved output target.
 * @returns The creation result.
 */
export const writeCpio = async (
  ...[
    ctx,
    input,
    io,
    archive,
  ]: DeepReadonly<[
    RunContext,
    CpioInput,
    IO,
    ResolvedTarget,
  ]>
): Promise<ToolResult> => {
  const entries: Entry[] = await collectEntries(
    ctx,
    io,
    input,
  );
  throwIfAborted(ctx.signal);
  await writeArchiveOutput(
    ctx,
    archive.full,
    encode(entries),
  );
  const names: string[] = entries.map((entry: DeepReadonly<Entry>): string => entry.name);
  return textResult(input.verbose ?? false ? `${names.join('\n')}\n` : '', {
    archive: input.archive,
    members: names.length,
  });
};
