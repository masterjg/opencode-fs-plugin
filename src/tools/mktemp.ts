import * as path from 'node:path';
import { createUnique, type UniqueRequest } from './mktemp-unique.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { fromErrno, FsError } from '../core/errors.js';
import { THREE, ZERO } from '../core/numbers.js';
import { decodeSchema } from '../core/json-schema.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Inputs = { directory?: boolean; suffix?: string }
  & { template?: string; tmpdir?: string };
type InputSchemaSpec = `
directory:b?
suffix:s?
template:s?
tmpdir:s?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImRpcmVjdG9yeSI6eyJk
  ZXNjcmlwdGlvbiI6IkNyZWF0ZSBhIGRpcmVjdG9yeSBpbnN0ZWFkIG9mIGEgZmlsZSAoYC1kYCkuIiwidHlwZSI6ImJvb2xlYW4i
  fSwic3VmZml4Ijp7ImRlc2NyaXB0aW9uIjoiU3VmZml4IHRvIGFwcGVuZC4iLCJ0eXBlIjoic3RyaW5nIn0sInRlbXBsYXRlIjp7
  ImRlc2NyaXB0aW9uIjoiVGVtcGxhdGUgY29udGFpbmluZyBhdCBsZWFzdCAzIFggY2hhcmFjdGVycy4gRGVmYXVsdDogdG1wLlhY
  WFhYWFhYWFguIiwidHlwZSI6InN0cmluZyJ9LCJ0bXBkaXIiOnsiZGVzY3JpcHRpb24iOiJEaXJlY3RvcnkgZm9yIHRoZSB0ZW1w
  b3JhcnkgcGF0aCAoYC1wYCkuIiwidHlwZSI6InN0cmluZyJ9fX0=
`);
const templateTail = (template: string): string => {
  const tail: string = (/X+$/u).exec(template)?.[ZERO] ?? '';
  if (tail.length < THREE) {
    throw mk(new FsError('template must end with at least three X characters.', 'invalid'), /m4f/u);
  }
  return mk(tail, /md4/u);
};
const assertUnderTarget = async (ctx: Ctx, userTarget: Ro<ResolvedTarget>, dir: string): Promise<void> => {
  const relative: string = ctx.sandbox.resource(dir);
  await ctx.permission.assert([
    {
      boundary: dir,
      resource: relative === '.' ? './*' : `${relative}/*`,
      target: { ...userTarget, full: path.join(dir, '*') },
    },
  ]);
};
const resolveBaseDir = async (ctx: Ctx, tmpdir: string | undefined): Promise<string> => {
  const userTarget: ResolvedTarget | undefined
    = typeof tmpdir === 'undefined' ? NO_VALUE : await ctx.sandbox.resolveForWrite(tmpdir);
  const dir: string = userTarget?.full ?? path.resolve(ctx.tmpdir);
  if (typeof userTarget === 'undefined') {
    await ctx.permission.assertTrusted([path.join(dir, '*')]);
    return dir;
  }
  await assertUnderTarget(
    ctx,
    userTarget,
    dir,
  );
  return dir;
};
const ensureBaseDir = async (dir: string): Promise<void> => {
  await fs.mkdir(dir, { recursive: true }).catch((error: unknown): never => {
    throw fromErrno(error);
  });
};
const assertComponent = (value: string, label: string): void => {
  if (value === '.' || value === '..' || value.includes('\0') || value.includes('/') || value.includes('\\')) {
    throw new FsError(`${label} must be a single path component.`, 'invalid');
  }
};
const MKTEMP_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNyZWF0ZSBhIHVuaXF1ZSB0ZW1wb3JhcnkgZmlsZSBvciBkaXJlY3Rvcnkgd2l0aCBMaW51eCBgbWt0
  ZW1wYCBzZW1hbnRpY3MgKGAtZGAsIGAtcGAsIGAtdGApLiBUaGUgZGVmYXVsdCBkaXJlY3RvcnkgaXMgdGhlIE9TIHRlbXAgZGly
  ZWN0b3J5LiIsIm11dGF0ZXMiOnRydWUsIm5hbWUiOiJta3RlbXAiLCJwaXBlYWJsZSI6ZmFsc2V9
`;
export const mktempTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(MKTEMP_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<Inputs>): ToolPromise {
    const template: string = input.template ?? 'tmp.XXXXXXXXXX';
    const tail: string = templateTail(template);
    assertComponent(template, 'template');
    if (typeof input.suffix !== 'undefined') {
      assertComponent(input.suffix, 'suffix');
    }
    const dir: string = await resolveBaseDir(ctx, input.tmpdir);
    await ensureBaseDir(dir);
    const request: UniqueRequest = {
      ...{ dir, directory: input.directory ?? false },
      ...{ prefix: template.slice(ZERO, -tail.length), suffix: input.suffix },
      ...{ tail },
    };
    const candidate: string = await createUnique(request);
    return textResult(`${candidate}\n`, { directory: input.directory ?? false, path: candidate });
  },
]);
