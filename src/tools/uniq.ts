import type {
  Ctx,
  IO,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import {
  newlineResult,
  readInputLines,
  type TextLine,
} from '../core/text-tool.js';
import {
  ONE,
  SEVEN,
  TWO,
  ZERO,
} from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { filterTool } from '../core/tool-spec.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    count: schemaOptional(schemaBoolean({ description: 'Prefix each line with its count (`-c`).' })),
    ignoreCase: schemaOptional(schemaBoolean({ description: 'Fold case (`-i`).' })),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Files to read. Omit to read stdin.' }),
    ),
    repeated: schemaOptional(schemaBoolean({ description: 'Only print repeated lines (`-d`).' })),
    skipChars: schemaOptional(
      schemaInteger({ description: 'Skip characters when comparing (`-s`).', minimum: ZERO }),
    ),
    skipFields: schemaOptional(
      schemaInteger({ description: 'Skip fields when comparing (`-f`).', minimum: ZERO }),
    ),
    uniqueOnly: schemaOptional(schemaBoolean({ description: 'Only print unique lines (`-u`).' })),
  },
  { additionalProperties: false },
);

type RowState = { count: number; first: string }
  & { input: Ro<Input>; previous?: string };
const compareKey = (value: string, input: Ro<Input>): string => {
  let text: string = value;
  if (typeof input.skipFields !== 'undefined' && input.skipFields > ZERO) {
    text = text.split(/\s+/u).slice(input.skipFields)
      .join(' ');
  }
  if (typeof input.skipChars !== 'undefined' && input.skipChars > ZERO) {
    text = text.slice(input.skipChars);
  }
  return input.ignoreCase ?? false ? text.toLowerCase() : text;
};
const repeatedSuppressed = (input: Ro<Input>, count: number): boolean => {
  const repeated: boolean = input.repeated ?? false;
  return repeated && count < TWO;
};
const uniqueSuppressed = (input: Ro<Input>, count: number): boolean => {
  const uniqueOnly: boolean = input.uniqueOnly ?? false;
  return uniqueOnly && count > ONE;
};
const shouldFlush = (state: Ro<RowState>): boolean => {
  if (typeof state.previous === 'undefined') {
    return false;
  }
  return !repeatedSuppressed(state.input, state.count) && !uniqueSuppressed(state.input, state.count);
};
const formattedRow = (state: Ro<RowState>): string => {
  const prefix: string = state.input.count ?? false ? `${String(state.count).padStart(SEVEN)} ` : '';
  return `${prefix}${state.first}`;
};
const collectRows = async function collectRows(
  input: Extract<Ro<Input>, object>,
  stream: Ro<AsyncIterable<TextLine>>,
): Promise<string[]> {
  const output: string[] = [];
  const state: RowState = { ...{ count: ZERO, first: '' }, ...{ input } };
  const flush: () => void = (): void => {
    if (shouldFlush(state)) {
      output.push(formattedRow(state));
    }
  };
  for await (const line of stream) {
    const comparable: string = compareKey(line.text, input);
    if (comparable === state.previous) {
      state.count += ONE;
    } else {
      flush();
      state.previous = comparable;
      state.count = ONE;
      state.first = line.text;
    }
  }
  flush();
  return output;
};
export const uniqTool: ToolSpec<Input> = filterTool<Input>(
  'uniq',
  'Filter adjacent duplicate lines with Linux `uniq` semantics (`-c`, `-d`, `-u`, `-i`, `-f`, `-s`).',
  [
    inputSchema,
    async function runTool(ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise {
      const { stream } = await readInputLines(ctx, { input, io });
      const output: string[] = await collectRows(input, stream);
      return newlineResult(output);
    },
  ],
);
