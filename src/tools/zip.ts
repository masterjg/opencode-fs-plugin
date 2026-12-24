import { createFromPaths, createFromStream } from './zip-create.js';
import type {
  IO,
  RunContext,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import {
  type UnzipInput,
  unzipSchema,
  type ZipInput,
  zipSchema,
} from './zip-common.js';
import { mk } from '../core/marker.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { resolveOutputTarget } from '../core/safe-output.js';
import type { Ro } from '../core/readonly.js';
import { runUnzip } from './zip-extract.js';
import { toolSpec } from '../core/tool-spec.js';
import { ZERO } from '../core/numbers.js';
const runZip = async function runZip(...[
  ctx,
  input,
  io,
]: Ro<[
  RunContext,
  ZipInput,
  IO,
]>): ToolPromise {
  const archive: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, input.archive);
  const requestedPaths: readonly string[] = input.paths ?? [];
  if (requestedPaths.length > ZERO) {
    return await createFromPaths(
      ctx,
      input,
      mk(requestedPaths, /m16t/u),
      archive,
    );
  }
  return mk(await createFromStream({ ...{ archive, ctx }, ...{ input, io } }), /m12g/u);
};
const ZIP_META: string = `
{"description":"Create ZIP archives with common \`zip\` semantics (\`-r\` is implicit, compression level \
0-9). Accepts \`input\`/\`member\` stream data and can consume pipe stdin.","mutates":true,"name":"zip",\
"pipeable":"sink"}
`;
export const zipTool: ToolSpec<ZipInput> = toolSpec<ZipInput>(ZIP_META, [zipSchema, runZip]);
const UNZIP_META: string = `
{"description":"List or extract ZIP archives with common \`unzip\` semantics (\`-l\`, \`-d\`, \`-o\`, \
\`-n\`).","mutates":true,"name":"unzip","pipeable":false}
`;
export const unzipTool: ToolSpec<UnzipInput> = toolSpec<UnzipInput>(UNZIP_META, [unzipSchema, runUnzip]);
