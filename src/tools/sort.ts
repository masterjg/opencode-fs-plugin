import {
  applyReverse,
  compareValue,
  compareWholeLine,
  key,
  keyText,
  parseKey,
  versionCompare,
} from './sort-compare.js';
import {
  type Input,
  inputSchema,
  type KeySpec,
} from './sort-schema.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import { resolveReadTargets as resolveTargets, type InputTarget as Target } from '../core/targets.js';
import type { DeepReadonly } from '../core/readonly.js';
import { inputStream } from '../core/stream.js';
import { NO_VALUE } from '../core/absent.js';

export { versionCompare };

/** Collects every record from the input stream. @param stream - Input byte stream. @param separator - Record separator. @returns Records in input order. */
const readRecords = async (stream: DeepReadonly<AsyncIterable<Buffer>>, separator: string): Promise<string[]> => {
  const rows: string[] = [];
  let buffer: string = '';
  for await (const chunk of stream) {
    const parts: string[] = (buffer + chunk.toString('utf8')).split(separator);
    buffer = String(parts.pop());
    rows.push(...parts);
  }
  if (buffer.length > ZERO) {
    rows.push(buffer);
  }
  return rows;
};

/** Compares all keys in order until one differs. @param a - Left record. @param b - Right record. @param keys - Parsed sort keys. @param input - Tool input. @returns Sort order. */
const reverseFor = (spec: DeepReadonly<KeySpec>, input: DeepReadonly<Input>): boolean => {
  if (spec.modifiers.has('r')) {
    return !(input.reverse ?? false);
  }
  return input.reverse ?? false;
};

const keyOrder = (left: string, right: string, spec: DeepReadonly<KeySpec>, input: DeepReadonly<Input>): number => {
  const value: number = compareValue(
    keyText(
      left,
      spec,
      input,
    ),
    keyText(
      right,
      spec,
      input,
    ),
    input,
    spec,
  );
  if (value === ZERO) {
    return ZERO;
  }
  return reverseFor(spec, input) ? -value : value;
};

const compareKeys = (
  left: string,
  right: string,
  keys: DeepReadonly<KeySpec[]>,
  input: DeepReadonly<Input>,
): number => {
  for (const spec of keys) {
    const value: number = keyOrder(
      left,
      right,
      spec,
      input,
    );
    if (value !== ZERO) {
      return value;
    }
  }
  return ZERO;
};

/** Compares two records using keys or the whole line. @param a - Left record. @param b - Right record. @param input - Tool input. @param keys - Parsed sort keys. @returns Sort order. */
const compare = (
  left: string,
  right: string,
  input: DeepReadonly<Input>,
  keys: DeepReadonly<KeySpec[] | undefined>,
): number => {
  if (typeof keys === 'undefined' || keys.length === ZERO) {
    const comparison: number = compareValue(
      key(left, input),
      key(right, input),
      input,
    );
    return comparison === ZERO
      ? compareWholeLine(
        left,
        right,
        input,
      )
      : applyReverse(comparison, input);
  }
  const keysComparison: number = compareKeys(
    left,
    right,
    keys,
    input,
  );
  return keysComparison === ZERO
    ? compareWholeLine(
      left,
      right,
      input,
    )
    : keysComparison;
};

/** Checks adjacent records and reports the first disorder. @param rows - Input records. @param input - Tool input. @param keys - Parsed sort keys. @returns The check result. */
const checkRows = (
  rows: DeepReadonly<string[]>,
  input: DeepReadonly<Input>,
  keys: DeepReadonly<KeySpec[] | undefined>,
): ToolResult => {
  for (let index: number = 1; index < rows.length; index += ONE) {
    if (compare(
      String(rows[index - ONE]),
      String(rows[index]),
      input,
      keys,
    ) > ZERO) {
      return textResult(
        input.checkQuiet ?? false ? '' : `sort: disorder at line ${String(index + ONE)}\n`,
        { checked: false, line: index + ONE },
        ONE,
      );
    }
  }
  return textResult('', { checked: true });
};

/** Sorts or checks stdin/files. @param ctx - Run context. @param input - Tool input. @param io - IO streams. @returns Sorted text or the check result. */
const parseKeys = (input: DeepReadonly<Input>): KeySpec[] | undefined => {
  if (typeof input.keys === 'undefined') {
    return NO_VALUE;
  }
  return input.keys.map(parseKey);
};

const sortedRows = (
  rows: DeepReadonly<string[]>,
  input: DeepReadonly<Input>,
  keys: DeepReadonly<KeySpec[] | undefined>,
): string[] => {
  const ordered: string[] = [...rows].sort((left: string, right: string): number => compare(
    left,
    right,
    input,
    keys,
  ));
  return input.unique ?? false ? [...new Set(ordered)] : ordered;
};

const renderRows = (rows: DeepReadonly<string[]>, separator: string): string =>
  rows.map((record: string): string => `${record}${separator}`).join('');

const separatorFor = (input: DeepReadonly<Input>): '\n' | '\0' => {
  if (input.zeroTerminated ?? false) {
    return '\0';
  }
  return '\n';
};

const checkRequested = (input: DeepReadonly<Input>): boolean => (input.check ?? false) || (input.checkQuiet ?? false);

const run: (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  io: DeepReadonly<IO>,
) => Promise<ToolResult> = async (ctx, input, io): Promise<ToolResult> => {
  const keys: KeySpec[] | undefined = parseKeys(input);
  const paths: readonly string[] = input.paths ?? [];
  const targets: Target[] = await resolveTargets(ctx, paths);
  const separator: '\n' | '\0' = separatorFor(input);
  const rows: string[] = await readRecords(
    inputStream(
      targets.map((target: DeepReadonly<Target>): string => target.full),
      io.stdin,
    ),
    separator,
  );
  if (checkRequested(input)) {
    return checkRows(
      rows,
      input,
      keys,
    );
  }
  const result: string[] = sortedRows(
    rows,
    input,
    keys,
  );
  return textResult(renderRows(result, separator), { lines: result.length });
};
export const sortTool: ToolSpec<Input> = {
  description:
    'Sort records with Linux `sort` semantics (`-n`, `-g`, `-h`, `-V`, `-r`, `-u`, `-f`, `-d`, `-i`, `-b`, `-s`, `-c`, `-C`, `-z`, `-k` key ranges, `-t`).',
  mutates: false,
  name: 'sort',
  pipeable: 'filter',
  run,
  schema: inputSchema,
};
