import {
  boolField,
  closedObject,
  intField,
  newlineResult,
  pathsField,
  readInputLines,
  type TextLine,
} from '../core/text-tool.js';
import type {
  IO,
  RunContext,
  ToolResult,
  ToolSpec,
} from '../core/types.js';
import {
  ONE,
  SEVEN,
  TWO,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

const inputSchema = closedObject({
  count: boolField('Prefix each line with its count (`-c`).'),
  ignoreCase: boolField('Fold case (`-i`).'),
  paths: pathsField('Files to read. Omit to read stdin.'),
  repeated: boolField('Only print repeated lines (`-d`).'),
  skipChars: intField('Skip characters when comparing (`-s`).', ZERO),
  skipFields: intField('Skip fields when comparing (`-f`).', ZERO),
  uniqueOnly: boolField('Only print unique lines (`-u`).'),
});

type Input = Static<typeof inputSchema>;

interface RowState {
  count: number;
  first: string;
  input: DeepReadonly<Input>;
  previous?: string;
}

/** @param value - @param input - @returns */
const compareKey = (value: string, input: DeepReadonly<Input>): string => {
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

const repeatedSuppressed = (input: DeepReadonly<Input>, count: number): boolean => {
  const repeated: boolean = input.repeated ?? false;
  return repeated && count < TWO;
};

const uniqueSuppressed = (input: DeepReadonly<Input>, count: number): boolean => {
  const uniqueOnly: boolean = input.uniqueOnly ?? false;
  return uniqueOnly && count > ONE;
};

const shouldFlush = (state: DeepReadonly<RowState>): boolean => {
  if (typeof state.previous === 'undefined') {
    return false;
  }
  return !repeatedSuppressed(state.input, state.count) && !uniqueSuppressed(state.input, state.count);
};

const formattedRow = (state: DeepReadonly<RowState>): string => {
  const prefix: string = state.input.count ?? false ? `${String(state.count).padStart(SEVEN)} ` : '';
  return `${prefix}${state.first}`;
};

const collectRows = async function collectRows(
  input: DeepReadonly<Input>,
  stream: DeepReadonly<AsyncIterable<TextLine>>,
): Promise<string[]> {
  const output: string[] = [];
  const state: RowState = {
    count: ZERO,
    first: '',
    input,
  };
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

export const uniqTool = {
  description: 'Filter adjacent duplicate lines with Linux `uniq` semantics (`-c`, `-d`, `-u`, `-i`, `-f`, `-s`).',
  mutates: false,
  name: 'uniq',
  pipeable: 'filter',
  async run(ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>, io: DeepReadonly<IO>): Promise<ToolResult> {
    const { stream } = await readInputLines(
      ctx,
      input.paths ?? [],
      io.stdin,
    );
    const output: string[] = await collectRows(input, stream);
    return newlineResult(output);
  },
  schema: inputSchema,
} satisfies ToolSpec<Input>;
