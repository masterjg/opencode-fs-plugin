import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { runStages, writeFinal } from './pipe-run.js';
import assert from 'node:assert/strict';
import { decodeSchema } from '../core/json-schema.js';
import { NO_VALUE } from '../core/absent.js';
import type { PipelineState } from './pipe-registry.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type InputSchemaSpec = `
append:b?
input:s?
output:s?
stages:o(args:r(u)?,tool:s)[]
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["stages"],\
"properties":{"append":{"description":"Append to output instead of overwriting, like \`>> file\`.",\
"type":"boolean"},"input":{"description":"Initial stdin text when the first stage reads from stdin.",\
"type":"string"},"output":{"description":"Write final stdout to this file, like \`> file\`.",\
"type":"string"},"stages":{"maxItems":50,"minItems":1,"type":"array",\
"items":{"additionalProperties":false,"type":"object","required":["tool"],\
"properties":{"args":{"type":"object","patternProperties":{"^(.*)$":{}}},"tool":{"description":"Pipe \
stage tool name, e.g. cat, grep, sort.","minLength":1,"type":"string"}}}}}}
`);
const PIPE_META: string = `
{"description":"Compose fs tools into a Linux-style pipeline. Stages run sequentially; stdin/stdout are \
buffers; only pipeable tools are allowed. \`output\` and \`append\` act as a final tee.","mutates":true,\
"name":"pipe","pipeable":false}
`;
export const pipeTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(PIPE_META, [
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
]);
