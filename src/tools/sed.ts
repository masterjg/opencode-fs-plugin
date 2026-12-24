import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { expressionsFrom, pathsFrom } from '../core/aliases.js';
import {
  parseSubstitution,
  rewriteInPlace,
  type Substitution,
  transform,
} from './sed-script.js';
import { resolveReadTargets as resolveTargets, type InputTarget as Target } from '../core/targets.js';
import { decodeSchema } from '../core/json-schema.js';
import { FsError } from '../core/errors.js';
import { inputStream } from '../core/stream.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type InputSchemaSpec = `
expression:s?
expressions:s[]?
extendedRegexp:b?
inPlace:b?
path:s?
paths:s[]?
quiet:b?
script:s?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImV4cHJlc3Npb24iOnsi
  ZGVzY3JpcHRpb24iOiJBbGlhcyBmb3IgYSBzaW5nbGUgZWxlbWVudCBvZiBgZXhwcmVzc2lvbnNgLiIsIm1pbkxlbmd0aCI6MSwi
  dHlwZSI6InN0cmluZyJ9LCJleHByZXNzaW9ucyI6eyJkZXNjcmlwdGlvbiI6IkFkZGl0aW9uYWwgLWUgZXhwcmVzc2lvbnMuIiwi
  dHlwZSI6ImFycmF5IiwiaXRlbXMiOnsibWluTGVuZ3RoIjoxLCJ0eXBlIjoic3RyaW5nIn19LCJleHRlbmRlZFJlZ2V4cCI6eyJk
  ZXNjcmlwdGlvbiI6IlVzZSBleHRlbmRlZCByZWd1bGFyIGV4cHJlc3Npb25zIChgLUVgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJp
  blBsYWNlIjp7ImRlc2NyaXB0aW9uIjoiRWRpdCBmaWxlcyBpbiBwbGFjZSAoYC1pYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwicGF0
  aCI6eyJkZXNjcmlwdGlvbiI6IkFsaWFzIGZvciBhIHNpbmdsZSBlbGVtZW50IG9mIGBwYXRoc2AuIiwibWluTGVuZ3RoIjoxLCJ0
  eXBlIjoic3RyaW5nIn0sInBhdGhzIjp7ImRlc2NyaXB0aW9uIjoiRmlsZXMgdG8gcHJvY2Vzcy4gT21pdCB0byByZWFkIHN0ZGlu
  LiIsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbkxlbmd0aCI6MSwidHlwZSI6InN0cmluZyJ9fSwicXVpZXQiOnsiZGVzY3Jp
  cHRpb24iOiJTdXBwcmVzcyBhdXRvbWF0aWMgb3V0cHV0IChgLW5gKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJzY3JpcHQiOnsiZGVz
  Y3JpcHRpb24iOiJzZWQgc3Vic3RpdHV0aW9uLCBlLmcuIHMvb2xkL25ldy9nLiIsInR5cGUiOiJzdHJpbmcifX19
`);
type SedInput = { expression?: string; expressions?: string[] }
  & { extendedRegexp?: boolean; inPlace?: boolean }
  & { path?: string; paths?: string[] }
  & { quiet?: boolean; script?: string };
const collectScripts = function collectScripts(input: Ro<SedInput>): string[] {
  return [input.script, ...expressionsFrom(input)].filter(
    (value: string | undefined): value is string => typeof value !== 'undefined',
  );
};
const collectText = async function collectText(stream: Ro<AsyncIterable<Buffer>>): Promise<string> {
  let text: string = '';
  for await (const chunk of mk(stream, /meg/u)) {
    text += chunk.toString('utf8');
  }
  return mk(text, /m12j/u);
};
const assertInPlacePaths = function assertInPlacePaths(input: Ro<SedInput>, paths: Ro<string[]>): void {
  if ((input.inPlace ?? false) && paths.length === ZERO) {
    throw mk(new FsError('in-place editing requires paths.', 'invalid'), /m147/u);
  }
};
const applyInPlace = async function applyInPlace(
  targets: Ro<Target[]>,
  substitutions: Exclude<Extract<Exclude<Extract<Ro<Substitution[]>, unknown>, never>, unknown>, never>,
  quiet: boolean,
  paths: Ro<string[]>,
): ToolPromise {
  await rewriteInPlace(
    targets,
    substitutions,
    quiet,
  );
  return mk(textResult('', { files: [...paths] }), /m148/u);
};
const applyStream = async function applyStream(
  targets: Exclude<Extract<Exclude<Extract<Ro<Target[]>, unknown>, never>, unknown>, never>,
  substitutions: Ro<Substitution[]>,
  quiet: boolean,
  io: Ro<IO>,
): ToolPromise {
  const stream: AsyncGenerator<Buffer> = inputStream(
    targets.map((target: Ro<Target>): string => target.full),
    io.stdin,
  );
  const source: string = await collectText(stream);
  return textResult(transform(
    source,
    substitutions,
    quiet,
  ), { lines: source.split('\n').length });
};
const runTargets = async (
  ctx: Exclude<Extract<Exclude<Extract<Ctx, unknown>, never>, unknown>, never>,
  input: Ro<SedInput>,
  io: Ro<IO>,
  substitutions: Ro<Substitution[]>,
): ToolPromise => {
  const paths: string[] = pathsFrom(input) ?? [];
  assertInPlacePaths(input, paths);
  const targets: Target[] = await resolveTargets(ctx, paths);
  const quiet: boolean = input.quiet ?? false;
  if (input.inPlace ?? false) {
    return await applyInPlace(
      targets,
      substitutions,
      quiet,
      mk(paths, /mun/u),
    );
  }
  return await applyStream(
    mk(targets, /mat/u),
    mk(substitutions, /m117/u),
    mk(quiet, /msg/u),
    mk(io, /ma/u),
  );
};
const runSed = async function runSed(ctx: Ctx, input: Extract<Ro<SedInput>, unknown>, io: Ro<IO>): ToolPromise {
  const scripts: string[] = mk(collectScripts(input), /m1l8/u);
  if (scripts.length === ZERO) {
    throw mk(new FsError('sed needs script, expression, or expressions', 'invalid'), /mrk/u);
  }
  const extended: boolean = input.extendedRegexp ?? false;
  const substitutions: Substitution[] = scripts.map(
    (script: string): Substitution => parseSubstitution(script, extended),
  );
  return await runTargets(
    ctx,
    input,
    mk(io, /msa/u),
    substitutions,
  );
};
const SED_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkFwcGx5IGBzL3BhdHRlcm4vcmVwbGFjZW1lbnQvZmxhZ3NgIHN1YnN0aXR1dGlvbnMgd2l0aCBMaW51
  eCBgc2VkYCBzZW1hbnRpY3MgZm9yIHRoZSBjb21tb24gc3Vic3RpdHV0aW9uIGZvcm0gKGAtZWAsIGAtaWAsIGAtRWAsIGAtbmAp
  LiBGdWxsIHNlZCBjb21tYW5kIGxhbmd1YWdlIGlzIG5vdCBzdXBwb3J0ZWQuIiwibXV0YXRlcyI6ZmFsc2UsIm5hbWUiOiJzZWQi
  LCJwaXBlYWJsZSI6ImZpbHRlciJ9
`;
export const sedTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(SED_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<SedInput>, io: Ro<IO>): ToolPromise {
    return await runSed(
      mk(ctx, /mqb/u),
      input,
      io,
    );
  },
]);
