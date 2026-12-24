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
{"additionalProperties":false,"type":"object","properties":{"expression":{"description":"Alias for a \
single element of \`expressions\`.","minLength":1,"type":"string"},\
"expressions":{"description":"Additional -e expressions.","type":"array","items":{"minLength":1,\
"type":"string"}},"extendedRegexp":{"description":"Use extended regular expressions (\`-E\`).",\
"type":"boolean"},"inPlace":{"description":"Edit files in place (\`-i\`).","type":"boolean"},\
"path":{"description":"Alias for a single element of \`paths\`.","minLength":1,"type":"string"},\
"paths":{"description":"Files to process. Omit to read stdin.","type":"array","items":{"minLength":1,\
"type":"string"}},"quiet":{"description":"Suppress automatic output (\`-n\`).","type":"boolean"},\
"script":{"description":"sed substitution, e.g. s/old/new/g.","type":"string"}}}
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
{"description":"Apply \`s/pattern/replacement/flags\` substitutions with Linux \`sed\` semantics for the \
common substitution form (\`-e\`, \`-i\`, \`-E\`, \`-n\`). Full sed command language is not supported.",\
"mutates":false,"name":"sed","pipeable":"filter"}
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
