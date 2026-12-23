import { type CpioInput, cpioSchema } from './cpio-schema.js';
import {
  decode,
  type Entry,
  hexField,
} from './cpio-format.js';
import { extractEntries, listCpio } from './cpio-extract.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { outputBoundary, throwIfAborted } from '../core/safe-output.js';
import {
  readArchiveFile,
  resolveArchiveInput,
  selectNamed,
} from '../core/archive-util.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { writeCpio } from './cpio-create.js';
export { hexField };

/** Executes one cpio request. Resolves the archive and dispatches the requested operation. @param ctx - Run context. @param input - Validated cpio input. @param io - Tool IO for stdin create. @returns The tool result. @remarks Stdin is read only for create requests without paths. */
const runCpio = async function runCpio(
  ...[
    ctx,
    input,
    io,
  ]: DeepReadonly<[
    RunContext,
    CpioInput,
    IO,
AbortSignal?,
  ]>
): Promise<ToolResult> {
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
    input.verbose ?? false ? `${selected.map((entry: DeepReadonly<Entry>): string => entry.name).join('\n')}\n` : '',
    { extracted: selected.length },
  );
};
export const cpioTool = {
  description:
    'Create, list, or extract newc cpio archives (`-o`, `-t`, `-i`); supports stdin create and traversal-safe extraction.',
  mutates: true,
  name: 'cpio',
  pipeable: 'sink',
  run: runCpio,
  schema: cpioSchema,
} satisfies ToolSpec<CpioInput>;
