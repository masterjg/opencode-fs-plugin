import {
  NUMBER_50,
  ONE,
  ZERO,
} from '../core/numbers.js';
import {
  type PipelineState,
  stageSchema,
} from './pipe-registry.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { runStages, writeFinal } from './pipe-run.js';
import type {
  Static,
  TArray,
  TBoolean,
  TObject,
  TOptional,
  TRecord,
  TString,
  TUnknown,
} from '@sinclair/typebox';
import assert from 'node:assert/strict';
import type { DeepReadonly } from '../core/readonly.js';
import { NO_VALUE } from '../core/absent.js';
import { typebox } from '../core/typebox.js';

const inputSchema: TObject<{
  append: TOptional<TBoolean>;
  input: TOptional<TString>;
  output: TOptional<TString>;
  stages: TArray<TObject<{ args: TOptional<TRecord<TString, TUnknown>>; tool: TString }>>;
}> = typebox.object(
  {
    append: typebox.optional(
      typebox.boolean({ description: 'Append to output instead of overwriting, like `>> file`.' }),
    ),
    input: typebox.optional(
      typebox.string({ description: 'Initial stdin text when the first stage reads from stdin.' }),
    ),
    output: typebox.optional(typebox.string({ description: 'Write final stdout to this file, like `> file`.' })),
    stages: typebox.array(stageSchema, { maxItems: NUMBER_50, minItems: ONE }),
  },
  { additionalProperties: false },
);
export const pipeTool: ToolSpec<Static<typeof inputSchema>> = {
  description:
    'Compose fs tools into a Linux-style pipeline. Stages run sequentially; stdin/stdout are buffers; only pipeable '
    + 'tools are allowed. `output` and `append` act as a final tee.',
  mutates: true,
  name: 'pipe',
  pipeable: false,
  async run(
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<{
      append?: boolean;
      input?: string;
      output?: string;
      stages: { args?: Record<string, unknown>; tool: string }[];
    }>,
  ): Promise<ToolResult> {
    const initialData: Buffer | undefined
      = typeof input.input === 'undefined' ? NO_VALUE : Buffer.from(input.input, 'utf8');
    const state: PipelineState = await runStages(
      ctx,
      input.stages,
      ZERO,
      { data: initialData, stages: [] },
    );

    /*
     * A stage always yields a Buffer; a non-Buffer result is normalized to an
     * Empty Buffer so the pipeline still reports an empty output.
     */
    assert(typeof state.data !== 'undefined');
    const stdout: Buffer = state.data;
    if (typeof input.output !== 'undefined') {
      await writeFinal(
        ctx,
        input.output,
        stdout,
        input.append ?? false,
      );
    }
    return textResult(stdout.toString('utf8'), { output: input.output ?? null, stages: [...state.stages] });
  },
  schema: inputSchema,
};
