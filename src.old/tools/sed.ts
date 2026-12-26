import {
  type Ctx,
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { expressionsFrom, pathsFrom } from '../core/aliases.js';
import { ONE, ZERO } from '../core/numbers.js';
import { optionalStringArray, PATHS_ALIAS_FIELD } from '../core/schema-fields.js';
import {
  parseSubstitution,
  rewriteInPlace,
  type Substitution,
  transform,
} from './sed-script.js';
import { resolveReadTargets as resolveTargets, type InputTarget as Target } from '../core/targets.js';
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { filterTool } from '../core/tool-spec.js';
import { FsError } from '../core/errors.js';
import { inputStream } from '../core/stream.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    expression: schemaOptional(
      schemaString({ description: 'Alias for a single element of `expressions`.', minLength: ONE }),
    ),
    expressions: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Additional -e expressions.' }),
    ),
    extendedRegexp: schemaOptional(schemaBoolean({ description: 'Use extended regular expressions (`-E`).' })),
    inPlace: schemaOptional(schemaBoolean({ description: 'Edit files in place (`-i`).' })),
    path: PATHS_ALIAS_FIELD,
    paths: optionalStringArray('Files to process. Omit to read stdin.'),
    quiet: schemaOptional(schemaBoolean({ description: 'Suppress automatic output (`-n`).' })),
    script: schemaOptional(schemaString({ description: 'sed substitution, e.g. s/old/new/g.' })),
  },
  { additionalProperties: false },
);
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
  for await (const chunk of stream) {
    text += chunk.toString('utf8');
  }
  return text;
};
const assertInPlacePaths = function assertInPlacePaths(input: Ro<SedInput>, paths: Ro<string[]>): void {
  if ((input.inPlace ?? false) && paths.length === ZERO) {
    throw new FsError('in-place editing requires paths.', 'invalid');
  }
};
const applyInPlace = async function applyInPlace(
  targets: Ro<Target[]>,
  substitutions: Ro<Substitution[]>,
  quiet: boolean,
  paths: Ro<string[]>,
): ToolPromise {
  await rewriteInPlace(
    targets,
    substitutions,
    quiet,
  );
  return textResult('', { files: [...paths] });
};
const applyStream = async function applyStream(
  targets: Ro<Target[]>,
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
  ctx: Ctx,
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
      paths,
    );
  }
  return await applyStream(
    targets,
    substitutions,
    quiet,
    io,
  );
};
const runSed = async function runSed(ctx: Ctx, input: Ro<SedInput>, io: Ro<IO>): ToolPromise {
  const scripts: string[] = collectScripts(input);
  if (scripts.length === ZERO) {
    throw new FsError('sed needs script, expression, or expressions', 'invalid');
  }
  const extended: boolean = input.extendedRegexp ?? false;
  const substitutions: Substitution[] = scripts.map(
    (script: string): Substitution => parseSubstitution(script, extended),
  );
  return await runTargets(
    ctx,
    input,
    io,
    substitutions,
  );
};
export const sedTool: ToolSpec<InputSchemaInput> = filterTool<InputSchemaInput>(
  'sed',
  'Apply `s/pattern/replacement/flags` substitutions with Linux `sed` semantics for the common '
  + 'substitution form (`-e`, `-i`, `-E`, `-n`). Full sed command language is not supported.',
  [
    inputSchema,
    async function runTool(ctx: Ctx, input: Ro<SedInput>, io: Ro<IO>): ToolPromise {
      return await runSed(
        ctx,
        input,
        io,
      );
    },
  ],
);
