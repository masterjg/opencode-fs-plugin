import { expressionsFrom, pathsFrom } from '../core/aliases.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import {
  parseSubstitution,
  rewriteInPlace,
  type Substitution,
  transform,
} from './sed-script.js';
import { resolveReadTargets as resolveTargets, type InputTarget as Target } from '../core/targets.js';
import type {
  Static,
  TArray,
  TBoolean,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { inputStream } from '../core/stream.js';
import { typebox } from '../core/typebox.js';

const inputSchema: TObject<{
  expression: TOptional<TString>;
  expressions: TOptional<TArray<TString>>;
  extendedRegexp: TOptional<TBoolean>;
  inPlace: TOptional<TBoolean>;
  path: TOptional<TString>;
  paths: TOptional<TArray<TString>>;
  quiet: TOptional<TBoolean>;
  script: TOptional<TString>;
}> = typebox.object(
  {
    expression: typebox.optional(
      typebox.string({ description: 'Alias for a single element of `expressions`.', minLength: ONE }),
    ),
    expressions: typebox.optional(
      typebox.array(typebox.string({ minLength: ONE }), { description: 'Additional -e expressions.' }),
    ),
    extendedRegexp: typebox.optional(typebox.boolean({ description: 'Use extended regular expressions (`-E`).' })),
    inPlace: typebox.optional(typebox.boolean({ description: 'Edit files in place (`-i`).' })),
    path: typebox.optional(typebox.string({ description: 'Alias for a single element of `paths`.', minLength: ONE })),
    paths: typebox.optional(
      typebox.array(typebox.string({ minLength: ONE }), { description: 'Files to process. Omit to read stdin.' }),
    ),
    quiet: typebox.optional(typebox.boolean({ description: 'Suppress automatic output (`-n`).' })),
    script: typebox.optional(typebox.string({ description: 'sed substitution, e.g. s/old/new/g.' })),
  },
  { additionalProperties: false },
);
interface SedInput {
  expression?: string;
  expressions?: string[];
  extendedRegexp?: boolean;
  inPlace?: boolean;
  path?: string;
  paths?: string[];
  quiet?: boolean;
  script?: string;
}

/** @param input - @returns */
const collectScripts = function collectScripts(input: DeepReadonly<SedInput>): string[] {
  return [input.script, ...expressionsFrom(input)].filter(
    (value: string | undefined): value is string => typeof value !== 'undefined',
  );
};

/** @param stream - @returns */
const collectText = async function collectText(stream: DeepReadonly<AsyncIterable<Buffer>>): Promise<string> {
  let text: string = '';
  for await (const chunk of stream) {
    text += chunk.toString('utf8');
  }
  return text;
};

/**
 * Applies substitutions to a file or stdin request.
 *
 * @param ctx - Run context. @param input - Validated sed input. @param io - Tool streams. @returns The tool result.
 */
const assertInPlacePaths = function assertInPlacePaths(
  input: DeepReadonly<SedInput>,
  paths: DeepReadonly<string[]>,
): void {
  if ((input.inPlace ?? false) && paths.length === ZERO) {
    throw new FsError('in-place editing requires paths.', 'invalid');
  }
};

const applyInPlace = async function applyInPlace(
  targets: DeepReadonly<Target[]>,
  substitutions: DeepReadonly<Substitution[]>,
  quiet: boolean,
  paths: DeepReadonly<string[]>,
): Promise<ToolResult> {
  await rewriteInPlace(
    targets,
    substitutions,
    quiet,
  );
  return textResult('', { files: [...paths] });
};

const applyStream = async function applyStream(
  targets: DeepReadonly<Target[]>,
  substitutions: DeepReadonly<Substitution[]>,
  quiet: boolean,
  io: DeepReadonly<IO>,
): Promise<ToolResult> {
  const stream: AsyncGenerator<Buffer> = inputStream(
    targets.map((target: DeepReadonly<Target>): string => target.full),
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
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<SedInput>,
  io: DeepReadonly<IO>,
  substitutions: DeepReadonly<Substitution[]>,
): Promise<ToolResult> => {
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

const runSed = async function runSed(
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<SedInput>,
  io: DeepReadonly<IO>,
): Promise<ToolResult> {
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
export const sedTool = {
  description:
    'Apply `s/pattern/replacement/flags` substitutions with Linux `sed` semantics for the common '
    + 'substitution form (`-e`, `-i`, `-E`, `-n`). Full sed command language is not supported.',
  mutates: false,
  name: 'sed',
  pipeable: 'filter',
  async run(ctx: DeepReadonly<RunContext>, input: DeepReadonly<SedInput>, io: DeepReadonly<IO>): Promise<ToolResult> {
    return await runSed(
      ctx,
      input,
      io,
    );
  },
  schema: inputSchema,
} satisfies ToolSpec<Static<typeof inputSchema>>;
