import { type CpioInput, cpioSchema } from './cpio-schema.js';
import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  decode,
  type Entry,
  hexField,
} from './cpio-format.js';
import { extractEntries, listCpio } from './cpio-extract.js';
import { outputBoundary, throwIfAborted } from '../core/safe-output.js';
import {
  readArchiveFile,
  resolveArchiveInput,
  selectNamed,
} from '../core/archive-util.js';
import { mutatingSinkTool } from '../core/tool-spec.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { writeCpio } from './cpio-create.js';

export { hexField };
const runStored = async function runStored(
  ctx: Ctx,
  input: Ro<CpioInput>,
  archive: Ro<ResolvedTarget>,
): ToolPromise {
  const stored: Entry[] = decode(await readArchiveFile(archive.full));
  throwIfAborted(ctx.signal);
  const selected: Entry[] = selectNamed(stored, input.members);
  if (input.mode === 'list') {
    return listCpio(input.archive, selected);
  }
  await extractEntries(
    ctx,
    selected,
    input.directory,
  );
  return textResult(
    input.verbose ?? false ? `${selected.map((entry: Ro<Entry>): string => entry.name).join('\n')}\n` : '',
    { extracted: selected.length },
  );
};
const runCpio = async function runCpio(
  ctx: Ctx,
  input: Ro<CpioInput>,
  io: Ro<IO>,
): ToolPromise {
  const archive: ResolvedTarget = await resolveArchiveInput(
    ctx,
    input.mode,
    input.archive,
  );
  await ctx.permission.assert([{ boundary: outputBoundary(archive.full), target: archive }]);
  if (input.mode === 'create') {
    return await writeCpio(
      ctx,
      input,
      io,
      archive,
    );
  }
  return await runStored(
    ctx,
    input,
    archive,
  );
};
export const cpioTool: ToolSpec<CpioInput> = mutatingSinkTool<CpioInput>(
  'cpio',
  'Create, list, or extract newc cpio archives (`-o`, `-t`, `-i`); supports stdin create and '
  + 'traversal-safe extraction.',
  [cpioSchema, runCpio],
);
