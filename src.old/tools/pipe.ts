import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  NUMBER_50,
  ONE,
  ZERO,
} from '../core/numbers.js';
import { runStages, writeFinal } from './pipe-run.js';
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaRecord,
  schemaString,
  schemaUnknown,
} from '../core/schema-builder.js';
import assert from 'node:assert/strict';
import { mutatingTool } from '../core/tool-spec.js';
import { NO_VALUE } from '../core/absent.js';
import type { PipelineState } from './pipe-registry.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    append: schemaOptional(
      schemaBoolean({ description: 'Append to output instead of overwriting, like `>> file`.' }),
    ),
    input: schemaOptional(
      schemaString({ description: 'Initial stdin text when the first stage reads from stdin.' }),
    ),
    output: schemaOptional(schemaString({ description: 'Write final stdout to this file, like `> file`.' })),
    stages: schemaArray(
      schemaObject(
        {
          args: schemaOptional(schemaRecord('^(.*)$', schemaUnknown())),
          tool: schemaString({ description: 'Pipe stage tool name, e.g. cat, grep, sort.', minLength: ONE }),
        },
        { additionalProperties: false },
      ),
      { maxItems: NUMBER_50, minItems: ONE },
    ),
  },
  { additionalProperties: false },
);
export const pipeTool: ToolSpec<InputSchemaInput> = mutatingTool<InputSchemaInput>(
  'pipe',
  'Compose fs tools into a Linux-style pipeline. Stages run sequentially; stdin/stdout are buffers; '
  + 'only pipeable tools are allowed. `output` and `append` act as a final tee.',
  [
    inputSchema,
    async function runTool(
      ctx: Ctx,
      input: Ro<{
        append?: boolean;
        input?: string;
        output?: string;
        stages: { args?: Record<string, unknown>; tool: string }[];
      }>,
    ): ToolPromise {
      const initialData: Buffer | undefined
        = typeof input.input === 'undefined' ? NO_VALUE : Buffer.from(input.input, 'utf8');
      const state: PipelineState = await runStages(
        ctx,
        input.stages,
        ZERO,
        { data: initialData, stages: [] },
      );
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
  ],
);
