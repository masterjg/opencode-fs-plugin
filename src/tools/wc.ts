import {
  anyTrue,
  boolField,
  closedObject,
  defineTool,
  pathsField,
} from '../core/text-tool.js';
import {
  collect,
  inputStream,
  readFiles,
} from '../core/stream.js';
import { type InputTarget, resolveReadTargets } from '../core/targets.js';
import { type IO, textResult } from '../core/types.js';
import {
  ONE,
  SEVEN,
  ZERO,
} from '../core/numbers.js';
import { codePointLength } from '../core/format.js';
import type { DeepReadonly } from '../core/readonly.js';
import { eachSequential } from '../core/sequential.js';
import type { Static } from '@sinclair/typebox';

const COUNT_FLAGS: readonly (keyof Static<typeof inputSchema>)[] = [
  'lines',
  'words',
  'bytes',
  'chars',
  'maxLineLength',
];

const inputSchema = closedObject({
  bytes: boolField('Count bytes (`-c`).'),
  chars: boolField('Count characters (`-m`).'),
  lines: boolField('Count lines (`-l`).'),
  maxLineLength: boolField('Print the longest line length (`-L`).'),
  paths: pathsField('Files to count. Omit to read stdin.'),
  words: boolField('Count words (`-w`).'),
});

interface Counts {
  bytes: number;
  chars: number;
  lines: number;
  maxLine: number;
  words: number;
}
interface NamedCounts {
  counts: Counts;
  name: string;
}

/**
 * Sums several count records, taking the maximum line length.
 *
 * @param results - Named counts. @returns The combined counts.
 */
const sumCounts = function sumCounts(results: DeepReadonly<NamedCounts[]>): Counts {
  return results.reduce(
    (sum: DeepReadonly<Counts>, result: DeepReadonly<NamedCounts>): Counts => ({
      bytes: sum.bytes + result.counts.bytes,
      chars: sum.chars + result.counts.chars,
      lines: sum.lines + result.counts.lines,
      maxLine: Math.max(sum.maxLine, result.counts.maxLine),
      words: sum.words + result.counts.words,
    }),
    {
      bytes: ZERO,
      chars: ZERO,
      lines: ZERO,
      maxLine: ZERO,
      words: ZERO,
    },
  );
};

/** Counts one buffer. @param data - Input bytes. @returns The count record. */
const count = function count(data: DeepReadonly<Buffer>): Counts {
  const text: string = data.toString('utf8');
  const lines: number = text.length === ZERO ? ZERO : text.split('\n').length - (text.endsWith('\n') ? ONE : ZERO);
  const words: number = text.trim().length === ZERO ? ZERO : text.trim().split(/\s+/u).length;
  const maxLine: number = text
    .split('\n')
    .reduce((max: number, line: string): number => Math.max(max, codePointLength(line)), ZERO);
  return {
    bytes: data.length,
    chars: codePointLength(text),
    lines,
    maxLine,
    words,
  };
};

/**
 * Counts stdin once or every target in input order.
 *
 * @param targets - Resolved targets. @param io - IO streams. @returns Named counts.
 */
const measureTargets = async function measureTargets(
  targets: DeepReadonly<InputTarget[]>,
  io: DeepReadonly<IO>,
): Promise<NamedCounts[]> {
  if (targets.length === ZERO) {
    return [{ counts: count(await collect(inputStream([], io.stdin))), name: '' }];
  }
  const results: NamedCounts[] = [];
  await eachSequential(targets, async (target): Promise<void> => {
    results.push({ counts: count(await collect(readFiles([target.full]))), name: target.requested });
  });
  return results;
};

/**
 * Lists each count column in output order with its enabled flag.
 *
 * @param counts - Count record. @param input - Tool input. @param defaults - Whether the default columns are enabled.
 * @returns Enabled flags paired with values.
 */
const enabledColumn = function enabledColumn(defaults: boolean, flag: boolean | undefined): boolean {
  return defaults || (flag ?? false);
};

const columns = function columns(
  counts: DeepReadonly<Counts>,
  input: DeepReadonly<Static<typeof inputSchema>>,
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

/**
 * Formats one count record as padded columns and an optional name.
 *
 * @param counts - Count record. @param name - Input name, or an empty string for stdin. @param input - Tool input.
 * @param defaults - Whether the default columns are enabled. @returns The formatted row.
 */
const format = function format(
  counts: DeepReadonly<Counts>,
  name: string,
  input: DeepReadonly<Static<typeof inputSchema>>,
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
export const wcTool = defineTool(
  'sink',
  'wc',
  'Count lines, words, bytes, characters or maximum line length with Linux `wc` semantics '
  + '(`-l`, `-w`, `-c`, `-m`, `-L`).',
  inputSchema,
  async (ctx, input, io) => {
    const paths: readonly string[] = input.paths ?? [];
    const targets: InputTarget[] = await resolveReadTargets(ctx, paths);
    const results: NamedCounts[] = await measureTargets(targets, io);
    const total: Counts = sumCounts(results);
    if (results.length > ONE) {
      results.push({ counts: total, name: 'total' });
    }

    const defaults: boolean = !anyTrue(input, COUNT_FLAGS);
    const rows: string[] = results.map((result: DeepReadonly<NamedCounts>): string => {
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
);
