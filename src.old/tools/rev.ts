import type {
  Ctx,
  IO,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import {
  joinedResult,
  mapLines,
  readInputLines,
} from '../core/text-tool.js';
import { codePoints } from '../core/format.js';
import { READ_PATHS_FIELD } from '../core/schema-fields.js';
import type { Ro } from '../core/readonly.js';
import { schemaObject } from '../core/schema-builder.js';
import { sourceTool } from '../core/tool-spec.js';
import type { Static } from '@sinclair/typebox';

type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject({ paths: READ_PATHS_FIELD }, { additionalProperties: false });
const runRev = async (ctx: Ctx, input: Ro<InputSchemaInput>, io: Ro<IO>): ToolPromise => {
  const { stream } = await readInputLines(ctx, { input, io });
  const rows: string[] = await mapLines(
    stream,
    (line): string => codePoints(line.text).reverse()
      .join('') + (line.newline ? '\n' : ''),
  );
  return joinedResult(rows);
};
export const revTool: ToolSpec<InputSchemaInput> = sourceTool<InputSchemaInput>(
  'rev',
  'Reverse the characters of every line from files or stdin.',
  [inputSchema, runRev],
);
