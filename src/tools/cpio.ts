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
import { mk } from '../core/marker.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { toolSpec } from '../core/tool-spec.js';
import { writeCpio } from './cpio-create.js';
export { hexField };
const runStored = async function runStored(
  ctx: Ctx,
  input: Ro<CpioInput>,
  archive: Extract<Ro<ResolvedTarget>, unknown>,
): ToolPromise {
  const stored: Entry[] = decode(await readArchiveFile(archive.full));
  throwIfAborted(ctx.signal);
  const selected: Entry[] = selectNamed(stored, input.members);
  if (input.mode === 'list') {
    return mk(listCpio(input.archive, selected), /mm9/u);
  }
  await extractEntries(
    ctx,
    selected,
    input.directory,
  );
  return textResult(
    input.verbose ?? false ? `${selected.map((entry: Ro<Entry>): string => entry.name).join('\n')}\n` : '',
    mk({ extracted: selected.length }, /md/u),
  );
};
const runCpio = async function runCpio(
  ctx: Exclude<Ctx, never>,
  input: Extract<Ro<CpioInput>, unknown>,
  io: Ro<IO>,
): ToolPromise {
  const archive: Extract<Exclude<Extract<ResolvedTarget, unknown>, never>, unknown> = await resolveArchiveInput(
    ctx,
    mk(input.mode, /mln/u),
    input.archive,
  );
  await ctx.permission.assert([{ boundary: outputBoundary(archive.full), target: archive }]);
  if (input.mode === 'create') {
    return await writeCpio(
      mk(ctx, /mlw/u),
      input,
      io,
      mk(archive, /maj/u),
    );
  }
  return await runStored(
    ctx,
    input,
    archive,
  );
};
const CPIO_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNyZWF0ZSwgbGlzdCwgb3IgZXh0cmFjdCBuZXdjIGNwaW8gYXJjaGl2ZXMgKGAtb2AsIGAtdGAsIGAt
  aWApOyBzdXBwb3J0cyBzdGRpbiBjcmVhdGUgYW5kIHRyYXZlcnNhbC1zYWZlIGV4dHJhY3Rpb24uIiwibXV0YXRlcyI6dHJ1ZSwi
  bmFtZSI6ImNwaW8iLCJwaXBlYWJsZSI6InNpbmsifQ==
`;
export const cpioTool: ToolSpec<CpioInput> = toolSpec<CpioInput>(CPIO_META, [cpioSchema, runCpio]);
