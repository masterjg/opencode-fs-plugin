import {
  blockResult,
  mapLines,
  readInput,
} from '../core/text-tool.js';
import type {
  Ctx,
  IO,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import { lines, singleChunk } from '../core/stream.js';
import { READ_PATHS_FIELD } from '../core/schema-fields.js';
import type { Ro } from '../core/readonly.js';
import { schemaObject } from '../core/schema-builder.js';
import { sourceTool } from '../core/tool-spec.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject({ paths: READ_PATHS_FIELD }, { additionalProperties: false });
const runTac = async (ctx: Ctx, input: Ro<InputSchemaInput>, io: Ro<IO>): ToolPromise => {
  const { data } = await readInput(ctx, { input, io });
  const rows: string[] = (await mapLines(lines(singleChunk(data)), (line): string => line.text)).reverse();
  return blockResult(rows);
};
export const tacTool: ToolSpec<InputSchemaInput> = sourceTool<InputSchemaInput>(
  'tac',
  'Print files or stdin with the line order reversed.',
  [inputSchema, runTac],
);
