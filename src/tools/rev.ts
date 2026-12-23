import {
  defineTool,
  joinedResult,
  mapLines,
  pathsSchema,
  readInputLines,
} from '../core/text-tool.js';
import { codePoints } from '../core/format.js';

const inputSchema = pathsSchema('Files to read. Omit to read stdin.');
export const revTool = defineTool(
  'source',
  'rev',
  'Reverse the characters of every line from files or stdin.',
  inputSchema,
  async (ctx, input, io) => {
    const { stream } = await readInputLines(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const rows: string[] = await mapLines(
      stream,
      (line): string => codePoints(line.text).reverse()
        .join('') + (line.newline ? '\n' : ''),
    );
    return joinedResult(rows);
  },
);
