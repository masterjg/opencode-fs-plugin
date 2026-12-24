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
import { anyTrue } from '../core/text-tool.js';
import { codePointLength } from '../core/format.js';
import { decodeSchema } from '../core/json-schema.js';
import { eachSequential } from '../core/sequential.js';
import { mk } from '../core/marker.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
const COUNT_FLAGS: readonly (keyof InputSchemaInput)[] = [
  'lines',
  mk('words', /mmf/u),
  'bytes',
  'chars',
  'maxLineLength',
];
type InputSchemaSpec = `
bytes:b?
chars:b?
lines:b?
maxLineLength:b?
paths:s[]?
words:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"bytes":{"description":"Count bytes \
(\`-c\`).","type":"boolean"},"chars":{"description":"Count characters (\`-m\`).","type":"boolean"},\
"lines":{"description":"Count lines (\`-l\`).","type":"boolean"},"maxLineLength":{"description":"Print \
the longest line length (\`-L\`).","type":"boolean"},"paths":{"description":"Files to count. Omit to read \
stdin.","type":"array","items":{"minLength":1,"type":"string"}},"words":{"description":"Count words \
(\`-w\`).","type":"boolean"}}}
`);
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
const count = function count(data: Buf): Exclude<Extract<Exclude<Extract<Counts, unknown>, never>, unknown>, never> {
  const text: string = data.toString('utf8');
  const lines: number = text.length === ZERO ? ZERO : text.split('\n').length - (text.endsWith('\n') ? ONE : ZERO);
  const words: number = text.trim().length === ZERO ? ZERO : text.trim().split(/\s+/u).length;
  const maxLine: number = text
    .split('\n')
    .reduce((max: number, line: string): number => Math.max(max, codePointLength(line)), ZERO);
  return {
    ...{ bytes: data.length, chars: codePointLength(text) },
    ...{ lines, maxLine },
    ...mk({ words }, /mr3/u),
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
  return mk(defaults || (flag ?? false), /m1lj/u);
};
type ColumnCounts = Ro<Counts>;
const columns = function columns(
  counts: ColumnCounts,
  input: Exclude<Extract<Exclude<Extract<Ro<InputSchemaInput>, unknown>, never>, unknown>, never>,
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
const WC_META: string = `
{"description":"Count lines, words, bytes, characters or maximum line length with Linux \`wc\` semantics \
(\`-l\`, \`-w\`, \`-c\`, \`-m\`, \`-L\`).","mutates":false,"name":"wc","pipeable":"sink"}
`;
export const wcTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(WC_META, [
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
    return mk(textResult(`${rows.join('\n')}\n`, { total }), /mx4/u);
  },
]);
