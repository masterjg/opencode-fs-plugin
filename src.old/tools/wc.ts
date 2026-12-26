import type { Buf, Ro } from '../core/readonly.js';
import {
  collect,
  inputStream,
  readFiles,
} from '../core/stream.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import {
  type IO,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  ONE,
  SEVEN,
  ZERO,
} from '../core/numbers.js';
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { anyTrue } from '../core/text-tool.js';
import { codePointLength } from '../core/format.js';
import { eachSequential } from '../core/sequential.js';
import { sinkTool } from '../core/tool-spec.js';
import type { Static } from '@sinclair/typebox';

const COUNT_FLAGS: readonly (keyof InputSchemaInput)[] = [
  'lines',
  'words',
  'bytes',
  'chars',
  'maxLineLength',
];
type InputSchemaInput = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    bytes: schemaOptional(schemaBoolean({ description: 'Count bytes (`-c`).' })),
    chars: schemaOptional(schemaBoolean({ description: 'Count characters (`-m`).' })),
    lines: schemaOptional(schemaBoolean({ description: 'Count lines (`-l`).' })),
    maxLineLength: schemaOptional(schemaBoolean({ description: 'Print the longest line length (`-L`).' })),
    paths: schemaOptional(
      schemaArray(schemaString({ minLength: ONE }), { description: 'Files to count. Omit to read stdin.' }),
    ),
    words: schemaOptional(schemaBoolean({ description: 'Count words (`-w`).' })),
  },
  { additionalProperties: false },
);
type Counts = { bytes: number; chars: number }
  & { lines: number; maxLine: number }
  & { words: number };
interface NamedCounts {
  counts: Counts;
  name: string;
}
const sumCounts = function sumCounts(results: Ro<NamedCounts[]>): Counts {
  return results.reduce(
    (sum: Ro<Counts>, result: Ro<NamedCounts>): Counts => ({
      ...{ bytes: sum.bytes + result.counts.bytes, chars: sum.chars + result.counts.chars },
      ...{ lines: sum.lines + result.counts.lines, maxLine: Math.max(sum.maxLine, result.counts.maxLine) },
      ...{ words: sum.words + result.counts.words },
    }),
    {
      ...{ bytes: ZERO, chars: ZERO },
      ...{ lines: ZERO, maxLine: ZERO },
      ...{ words: ZERO },
    },
  );
};
const count = function count(data: Buf): Counts {
  const text: string = data.toString('utf8');
  const lines: number = text.length === ZERO ? ZERO : text.split('\n').length - (text.endsWith('\n') ? ONE : ZERO);
  const words: number = text.trim().length === ZERO ? ZERO : text.trim().split(/\s+/u).length;
  const maxLine: number = text
    .split('\n')
    .reduce((max: number, line: string): number => Math.max(max, codePointLength(line)), ZERO);
  return {
    ...{ bytes: data.length, chars: codePointLength(text) },
    ...{ lines, maxLine },
    ...{ words },
  };
};
const measureTargets = async function measureTargets(targets: Ro<InputTarget[]>, io: Ro<IO>): Promise<NamedCounts[]> {
  if (targets.length === ZERO) {
    return [{ counts: count(await collect(inputStream([], io.stdin))), name: '' }];
  }
  const results: NamedCounts[] = [];
  await eachSequential(targets, async (target): Promise<void> => {
    results.push({ counts: count(await collect(readFiles([target.full]))), name: target.requested });
  });
  return results;
};
const enabledColumn = function enabledColumn(defaults: boolean, flag: boolean | undefined): boolean {
  return defaults || (flag ?? false);
};
type ColumnCounts = Ro<Counts>;
const columns = function columns(
  counts: ColumnCounts,
  input: Ro<InputSchemaInput>,
  defaults: boolean,
): [boolean, number][] {
  return [
    [enabledColumn(defaults, input.lines), counts.lines],
    [enabledColumn(defaults, input.words), counts.words],
    [enabledColumn(defaults, input.bytes), counts.bytes],
    [input.chars ?? false, counts.chars],
    [input.maxLineLength ?? false, counts.maxLine],
  ];
};
const format = function format(
  counts: Ro<Counts>,
  name: string,
  input: Ro<InputSchemaInput>,
  defaults: boolean,
): string {
  const values: number[] = [];
  for (const [enabled, value] of columns(
    counts,
    input,
    defaults,
  )) {
    if (enabled) {
      values.push(value);
    }
  }
  const joined: string = values.map((value: number): string => String(value).padStart(SEVEN)).join(' ');
  return `${joined}${name === '' ? '' : ` ${name}`}`;
};
export const wcTool: ToolSpec<InputSchemaInput> = sinkTool<InputSchemaInput>(
  'wc',
  'Count lines, words, bytes, characters or maximum line length with Linux `wc` semantics (`-l`, '
  + '`-w`, `-c`, `-m`, `-L`).',
  [
    inputSchema,
    async (ctx, input, io): ToolPromise => {
      const paths: readonly string[] = input.paths ?? [];
      const targets: InputTarget[] = await resolveReadTargets(ctx, paths);
      const results: NamedCounts[] = await measureTargets(targets, io);
      const total: Counts = sumCounts(results);
      if (results.length > ONE) {
        results.push({ counts: total, name: 'total' });
      }
      const defaults: boolean = !anyTrue(input, COUNT_FLAGS);
      const rows: string[] = results.map((result: Ro<NamedCounts>): string => {
        const row: string = format(
          result.counts,
          result.name,
          input,
          defaults,
        );
        return row;
      });
      return textResult(`${rows.join('\n')}\n`, { total });
    },
  ],
);
