import {
  boolField,
  closedObject,
  intField,
  newlineResult,
  pathsField,
  readInputLines,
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

const repeatedSuppressed = (input: DeepReadonly<Input>, count: number): boolean =>
  (input.repeated ?? false) && count < TWO;

const uniqueSuppressed = (input: DeepReadonly<Input>, count: number): boolean =>
  (input.uniqueOnly ?? false) && count > ONE;

const shouldFlush = (input: DeepReadonly<Input>, previous: string | undefined, count: number): boolean => {
  if (typeof previous === 'undefined') {
    return false;
  }
  return !repeatedSuppressed(input, count) && !uniqueSuppressed(input, count);
};

const formattedRow = (input: DeepReadonly<Input>, count: number, first: string): string =>
  `${input.count ?? false ? `${String(count).padStart(SEVEN)} ` : ''}${first}`;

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
    const output: string[] = [];
    let previous: string | undefined;
    let count: number = 0;
    let first: string = '';

    /** Flush. */
    const flush: () => void = (): void => {
      if (shouldFlush(
        input,
        previous,
        count,
      )) {
        output.push(formattedRow(
          input,
          count,
          first,
        ));
      }
    };
    for await (const line of stream) {
      const comparable: string = compareKey(line.text, input);
      if (comparable === previous) {
        count += ONE;
      } else {
        flush();
        previous = comparable;
        count = ONE;
        first = line.text;
      }
    }
    flush();
    return newlineResult(output);
  },
  schema: inputSchema,
} satisfies ToolSpec<Input>;
