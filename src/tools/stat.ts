import type {
  BigIntStats,
  Stats,
  StatsFs,
} from 'node:fs';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { type FileStats, formatEntry } from './stat-format.js';
import { decodeSchema } from '../core/json-schema.js';
import { eachSequential } from '../core/sequential.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { num } from '../core/fsutil.js';
import { requiredPaths } from '../core/aliases.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { SIXTEEN } from '../core/numbers.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
filesystem:b?
follow:b?
format:s?
path:s?
paths:s[]?
terse:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImZpbGVzeXN0ZW0iOnsi
  ZGVzY3JpcHRpb24iOiJTaG93IGZpbGVzeXN0ZW0gc3RhdHVzIChgLWZgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJmb2xsb3ciOnsi
  ZGVzY3JpcHRpb24iOiJGb2xsb3cgc3ltbGlua3MgKGAtTGApLiIsInR5cGUiOiJib29sZWFuIn0sImZvcm1hdCI6eyJkZXNjcmlw
  dGlvbiI6InByaW50Zi1zdHlsZSBmb3JtYXQgc3RyaW5nIChgLWNgLCBgLS1wcmludGZgKS4iLCJ0eXBlIjoic3RyaW5nIn0sInBh
  dGgiOnsiZGVzY3JpcHRpb24iOiJBbGlhcyBmb3IgYSBzaW5nbGUgZWxlbWVudCBvZiBgcGF0aHNgLiIsInR5cGUiOiJzdHJpbmci
  fSwicGF0aHMiOnsibWluSXRlbXMiOjEsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbkxlbmd0aCI6MSwidHlwZSI6InN0cmlu
  ZyJ9fSwidGVyc2UiOnsiZGVzY3JpcHRpb24iOiJUZXJzZSBzaW5nbGUtbGluZSBvdXRwdXQgKGAtdGApLiIsInR5cGUiOiJib29s
  ZWFuIn19fQ==
`);
type Input = InputSchemaInput;
const readLink = async (
  path: Ro<{ readonly full: string; readonly stats: FileStats }>,
): Promise<string | undefined> => {
  if (!path.stats.isSymbolicLink()) {
    return NO_VALUE;
  }
  return await fs.readlink(path.full).catch((): undefined => NO_VALUE);
};
const formatFilesystem = async (requested: string, full: string): Promise<string> => {
  const stats: StatsFs = await fs.statfs(full).catch((error: unknown): never => {
    throw fromErrno(error, 'access');
  });
  return [
    `  File: "${requested}"`,
    `    ID: ${num(stats.type).toString(SIXTEEN)} Namelen: 255 Type: ${num(stats.type).toString(SIXTEEN)}`,
    `Block size: ${String(num(stats.bsize))}       Fundamental block size: ${String(num(stats.bsize))}`,
    `Blocks: Total: ${String(num(stats.blocks))} Free: ${String(num(stats.bfree))} `
    + `Available: ${String(num(stats.bavail))}`,
    `Inodes: Total: ${String(num(stats.files))} Free: ${String(num(stats.ffree))}`,
  ].join('\n');
};
const formatTarget = async (
  ctx: Extract<Extract<Ctx, unknown>, unknown>,
  input: Ro<Input>,
  requested: string,
  target: Ro<ResolvedTarget>,
): Promise<string> => {
  if (input.filesystem ?? false) {
    return await formatFilesystem(requested, target.full);
  }
  const stats: Stats | BigIntStats
    = input.follow ?? false
      ? await ctx.sandbox.stat(target.full, requested)
      : await ctx.sandbox.lstat(target.full, requested);
  const link: string | undefined = await readLink({ full: target.full, stats });
  return await formatEntry({
    ...{ full: target.full, input },
    ...{ link, requested },
    ...mk({ stats }, /m15s/u),
  });
};
const statBlocks = async (
  ctx: Readonly<Ctx>,
  input: Ro<Input>,
  paths: Ro<string[]>,
): Promise<string[]> => {
  const blocks: string[] = [];
  await eachSequential(paths, async (requested): Promise<void> => {
    const target: ResolvedTarget
      = input.follow ?? false
        ? await ctx.sandbox.resolveFollow(requested)
        : await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
    await ctx.permission.assert([{ boundary: target.full, target }]);
    blocks.push(await formatTarget(
      ctx,
      input,
      requested,
      target,
    ));
  });
  return mk(blocks, /mx8/u);
};
const run = async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
  const paths: string[] = requiredPaths(input, 'stat');
  const blocks: string[] = await statBlocks(
    mk(ctx, /mm/u),
    mk(input, /m13k/u),
    paths,
  );
  return textResult(blocks.join('\n'), { paths });
};
const STAT_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkRpc3BsYXkgZmlsZSBvciBmaWxlc3lzdGVtIHN0YXR1cyB3aXRoIExpbnV4IGBzdGF0YCBzZW1hbnRp
  Y3MgKGAtTGAsIGAtY2AsIGAtdGAsIGAtZmApLiBTdXBwb3J0cyBjb21tb24gYW5kIGV4dGVuZGVkIHRva2VucyBmb3IgcGF0aCwg
  c2l6ZSwgdHlwZSwgbW9kZSwgb3duZXIsIHRpbWVzLCBiaXJ0aCB0aW1lLCBkZXZpY2UsIGlub2RlLCBtb3VudCBwb2ludCwgZmls
  ZXN5c3RlbSB0eXBlIGFuZCBTRUxpbnV4IGNvbnRleHQuIiwibXV0YXRlcyI6ZmFsc2UsIm5hbWUiOiJzdGF0IiwicGlwZWFibGUi
  OmZhbHNlfQ==
`;
export const statTool: ToolSpec<Input> = toolSpec<Input>(STAT_META, [inputSchema, run]);
