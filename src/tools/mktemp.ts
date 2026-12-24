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
{"additionalProperties":false,"type":"object","properties":{"directory":{"description":"Create a \
directory instead of a file (\`-d\`).","type":"boolean"},"suffix":{"description":"Suffix to append.",\
"type":"string"},"template":{"description":"Template containing at least 3 X characters. Default: \
tmp.XXXXXXXXXX.","type":"string"},"tmpdir":{"description":"Directory for the temporary path (\`-p\`).",\
"type":"string"}}}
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
{"description":"Create a unique temporary file or directory with Linux \`mktemp\` semantics (\`-d\`, \
\`-p\`, \`-t\`). The default directory is the OS temp directory.","mutates":true,"name":"mktemp",\
"pipeable":false}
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
