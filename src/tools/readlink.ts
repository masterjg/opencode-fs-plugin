import {
  type Mode,
  resolveLink,
  resolveRequested,
} from './readlink-resolve.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TLiteral,
  TObject,
  TOptional,
  TString,
  TUnion,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import { ONE } from '../core/numbers.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { typebox } from '../core/typebox.js';
const MODES: ReadonlySet<Mode> = new Set([
  'raw',
  'canonical',
  'existing',
  'missing',
]);
const inputSchema: TObject<{
  mode: TOptional<TUnion<TLiteral<Mode>[]>>;
  noNewline: TOptional<TBoolean>;
  paths: TArray<TString>;
}> = typebox.object(
  {
    mode: typebox.optional(
      typebox.union(
        [...MODES].map((value: Mode): TLiteral<Mode> => typebox.literal(value)),
        { description: 'raw, canonical (-f), existing (-e), or missing (-m). Default: raw.' },
      ),
    ),
    noNewline: typebox.optional(typebox.boolean({ description: 'Do not append a newline (`-n`).' })),
    paths: typebox.array(typebox.string({ minLength: ONE }), { minItems: ONE }),
  },
  { additionalProperties: false },
);
const DEFAULT_MODE = 'raw';
type Input = Static<typeof inputSchema>;

export const readlinkTool = {
  description:
    'Print symbolic-link targets or canonical paths with Linux `readlink` semantics (`-f`, `-e`, `-m`, `-n`).',
  mutates: false,
  name: 'readlink',
  pipeable: false,
  async run(ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> {
    const mode: Mode = input.mode ?? DEFAULT_MODE;
    const results: string[] = [];
    await eachSequential(input.paths, async (requested): Promise<void> => {
      const target: ResolvedTarget = await resolveRequested(ctx, { mode, requested });
      await ctx.permission.assert([{ boundary: target.full, target }]);
      results.push(
        await resolveLink({
          ctx,
          full: target.full,
          mode,
          requested,
        }),
      );
    });
    const text: string = results.join(input.noNewline ?? false ? '' : '\n');
    return textResult(input.noNewline ?? false ? text : `${text}\n`, { mode, paths: input.paths });
  },
  schema: inputSchema,
} satisfies ToolSpec<Input>;
