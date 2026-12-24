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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJzdGFnZXMiXSwicHJvcGVy
  dGllcyI6eyJhcHBlbmQiOnsiZGVzY3JpcHRpb24iOiJBcHBlbmQgdG8gb3V0cHV0IGluc3RlYWQgb2Ygb3ZlcndyaXRpbmcsIGxp
  a2UgYD4+IGZpbGVgLiIsInR5cGUiOiJib29sZWFuIn0sImlucHV0Ijp7ImRlc2NyaXB0aW9uIjoiSW5pdGlhbCBzdGRpbiB0ZXh0
  IHdoZW4gdGhlIGZpcnN0IHN0YWdlIHJlYWRzIGZyb20gc3RkaW4uIiwidHlwZSI6InN0cmluZyJ9LCJvdXRwdXQiOnsiZGVzY3Jp
  cHRpb24iOiJXcml0ZSBmaW5hbCBzdGRvdXQgdG8gdGhpcyBmaWxlLCBsaWtlIGA+IGZpbGVgLiIsInR5cGUiOiJzdHJpbmcifSwi
  c3RhZ2VzIjp7Im1heEl0ZW1zIjo1MCwibWluSXRlbXMiOjEsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7ImFkZGl0aW9uYWxQcm9w
  ZXJ0aWVzIjpmYWxzZSwidHlwZSI6Im9iamVjdCIsInJlcXVpcmVkIjpbInRvb2wiXSwicHJvcGVydGllcyI6eyJhcmdzIjp7InR5
  cGUiOiJvYmplY3QiLCJwYXR0ZXJuUHJvcGVydGllcyI6eyJeKC4qKSQiOnt9fX0sInRvb2wiOnsiZGVzY3JpcHRpb24iOiJQaXBl
  IHN0YWdlIHRvb2wgbmFtZSwgZS5nLiBjYXQsIGdyZXAsIHNvcnQuIiwibWluTGVuZ3RoIjoxLCJ0eXBlIjoic3RyaW5nIn19fX19
  fQ==
`);
const PIPE_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNvbXBvc2UgZnMgdG9vbHMgaW50byBhIExpbnV4LXN0eWxlIHBpcGVsaW5lLiBTdGFnZXMgcnVuIHNl
  cXVlbnRpYWxseTsgc3RkaW4vc3Rkb3V0IGFyZSBidWZmZXJzOyBvbmx5IHBpcGVhYmxlIHRvb2xzIGFyZSBhbGxvd2VkLiBgb3V0
  cHV0YCBhbmQgYGFwcGVuZGAgYWN0IGFzIGEgZmluYWwgdGVlLiIsIm11dGF0ZXMiOnRydWUsIm5hbWUiOiJwaXBlIiwicGlwZWFi
  bGUiOmZhbHNlfQ==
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
