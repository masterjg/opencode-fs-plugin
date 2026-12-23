import {
  boolField,
  closedObject,
  defineTool,
  intField,
  joinedResult,
  mapLines,
  pathsField,
  readInputLines,
} from '../core/text-tool.js';
import {
  NUMBER_10000,
  NUMBER_80,
  ONE,
  ZERO,
} from '../core/numbers.js';

const inputSchema = closedObject({
  paths: pathsField('Files to wrap. Omit to read stdin.'),
  spaces: boolField('Break at spaces when possible (`-s`).'),
  width: intField(
    'Maximum line width. Default: 80 (`-w`).',
    ONE,
    NUMBER_10000,
  ),
});

/**
 * Wraps text at a column width.
 *
 * @param text - Text to wrap.
 * @param width - Maximum chunk width.
 * @param spaces - Whether to prefer breaking at spaces.
 * @returns The wrapped chunks.
 */
export const wrap = function wrap(text: string, width: number, spaces: boolean): string[] {
  if (text.length === ZERO) {
    return [''];
  }
  const chunks: string[] = [];
  let rest: string = text;
  while (rest.length > width) {
    let cut: number = width;
    if (spaces) {
      const space: number = rest.lastIndexOf(' ', width);
      if (space > ZERO) {
        cut = space + ONE;
      }
    }
    chunks.push(rest.slice(ZERO, cut));
    rest = rest.slice(cut);
    if (spaces) {
      rest = rest.replace(/^ +/u, '');
    }
  }
  chunks.push(rest);
  return chunks;
};
export const foldTool = defineTool(
  'source',
  'fold',
  'Wrap input lines at a fixed width, optionally at spaces (`-w`, `-s`).',
  inputSchema,
  async (ctx, input, io) => {
    const { stream } = await readInputLines(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const width: number = input.width ?? NUMBER_80;
    const rows: string[] = await mapLines(stream, (line): readonly string[] =>
      wrap(
        line.text,
        width,
        input.spaces ?? false,
      ).map((chunk: string): string => `${chunk}\n`));
    return joinedResult(rows);
  },
);
