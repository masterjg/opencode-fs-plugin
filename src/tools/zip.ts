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
  eyJkZXNjcmlwdGlvbiI6IkNyZWF0ZSBaSVAgYXJjaGl2ZXMgd2l0aCBjb21tb24gYHppcGAgc2VtYW50aWNzIChgLXJgIGlzIGlt
  cGxpY2l0LCBjb21wcmVzc2lvbiBsZXZlbCAwLTkpLiBBY2NlcHRzIGBpbnB1dGAvYG1lbWJlcmAgc3RyZWFtIGRhdGEgYW5kIGNh
  biBjb25zdW1lIHBpcGUgc3RkaW4uIiwibXV0YXRlcyI6dHJ1ZSwibmFtZSI6InppcCIsInBpcGVhYmxlIjoic2luayJ9
`;
export const zipTool: ToolSpec<ZipInput> = toolSpec<ZipInput>(ZIP_META, [zipSchema, runZip]);
const UNZIP_META: string = `
  eyJkZXNjcmlwdGlvbiI6Ikxpc3Qgb3IgZXh0cmFjdCBaSVAgYXJjaGl2ZXMgd2l0aCBjb21tb24gYHVuemlwYCBzZW1hbnRpY3Mg
  KGAtbGAsIGAtZGAsIGAtb2AsIGAtbmApLiIsIm11dGF0ZXMiOnRydWUsIm5hbWUiOiJ1bnppcCIsInBpcGVhYmxlIjpmYWxzZX0=
`;
export const unzipTool: ToolSpec<UnzipInput> = toolSpec<UnzipInput>(UNZIP_META, [unzipSchema, runUnzip]);
