import {
  type CollectedEntry,
  collectEntry,
  directoryChildren,
  sourceBase,
  stdinEntry,
} from './cpio-members.js';
import {
  type Ctx,
  type IO,
  type RunContext,
  textResult,
  type ToolPromise,
} from '../core/types.js';
import { encode, type Entry } from './cpio-format.js';
import type { CpioInput } from './cpio-schema.js';
import { eachSequential } from '../core/sequential.js';
import { mk } from '../core/marker.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { throwIfAborted } from '../core/safe-output.js';
import { writeArchiveOutput } from '../core/archive-util.js';
import { ZERO } from '../core/numbers.js';
const collectEntries = async (ctx: Ctx, io: Ro<IO>, input: Ro<CpioInput>): Promise<Entry[]> => {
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
export const writeCpio = async (
  ...[
    ctx,
    input,
    io,
    archive,
  ]: Ro<[
    RunContext,
    CpioInput,
    IO,
    ResolvedTarget,
  ]>
): ToolPromise => {
  const entries: Entry[] = await collectEntries(
    mk(ctx, /mmx/u),
    io,
    input,
  );
  throwIfAborted(mk(ctx.signal, /m1cq2/u));
  await writeArchiveOutput(
    ctx,
    archive.full,
    encode(mk(entries, /m1cq/u)),
  );
  const names: string[] = entries.map((entry: Ro<Entry>): string => entry.name);
  return textResult(input.verbose ?? false ? `${names.join('\n')}\n` : '', {
    archive: input.archive,
    members: names.length,
  });
};
