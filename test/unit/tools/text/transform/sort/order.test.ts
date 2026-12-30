import { expect, it } from 'vitest';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { CompareSortValues } from '@/tools/text/transform/sort/values/compare-sort-values.js';
import { ExitCodes } from '@/core/exit-codes.js';
import { NO_VALUE } from '@/core/no-value.js';
import { ParseSortKey } from '@/tools/text/transform/sort/parse-sort-key.js';
import { Comparator as SortComparator } from '@/tools/text/transform/sort/comparator.js';
import { Order as SortOrder } from '@/tools/text/transform/sort/order.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';

/**
 * Creates a sort order wired with its default collaborators.
 *
 * @returns The resulting value.
 */
const makeOrder = function makeOrder(): SortOrder {
  return new SortOrder({
    comparator: new SortComparator(),
    keyParser: new ParseSortKey(),
    results: new BufferResultFactory(),
    values: new CompareSortValues(),
  });
};

it('parses keys and reads separated records across chunks', async (): Promise<void> => {
  const order = makeOrder();
  expect(order.parseKeys({ keys: ['2,2n'] })).toHaveLength(CollectionSizes.single);
  expect(order.parseKeys({})).toBe(NO_VALUE);
  const split = textToolSupport.streamChunks([Buffer.from('a\nb'), Buffer.from('\nc\n')]);
  expect(await order.readRecords(split, '\n')).toEqual([
    'a',
    'b',
    'c',
  ]);
  const tail = textToolSupport.streamChunks([Buffer.from('a\nb')]);
  expect(await order.readRecords(tail, '\n')).toEqual(['a', 'b']);
});

it('sorts unique rows and empty key lists', (): void => {
  const order = makeOrder();
  const unique = order.sortedRows(
    [
      'b',
      'a',
      'a',
    ],
    { unique: true },
    NO_VALUE,
  );
  expect(unique).toEqual(['a', 'b']);
  const noKeys = order.sortedRows(
    ['b', 'a'],
    { keys: [] },
    [],
  );
  expect(noKeys).toEqual(['a', 'b']);
});

it('sorts by multiple keys and falls back when keys are equal', (): void => {
  const order = makeOrder();
  const keys = order.parseKeys({ keys: ['1,1', '2,2n'] });
  const rows = order.sortedRows(
    [
      'a 10',
      'a 2',
      'b 1',
    ],
    { keys: ['1,1', '2,2n'] },
    keys,
  );
  expect(rows).toEqual([
    'a 2',
    'a 10',
    'b 1',
  ]);
  const equalKeys = order.parseKeys({ keys: ['1,1'] });
  const equalRows = order.sortedRows(
    ['a y', 'a x'],
    {},
    equalKeys,
  );
  expect(equalRows).toEqual(['a x', 'a y']);
});

it('applies key modifiers and global reverse ordering', (): void => {
  const order = makeOrder();
  const reverse = order.parseKeys({ keys: ['1,1r'] });
  const modified = order.sortedRows(
    ['a', 'b'],
    { reverse: true },
    reverse,
  );
  expect(modified).toEqual(['a', 'b']);
  const unmodified = order.sortedRows(
    ['a', 'b'],
    {},
    reverse,
  );
  expect(unmodified).toEqual(['b', 'a']);
  const equalKeys = order.parseKeys({ keys: ['1,1'] });
  const globalReverse = order.sortedRows(
    ['a', 'b'],
    { reverse: true },
    equalKeys,
  );
  expect(globalReverse).toEqual(['b', 'a']);
});

it('checks sortedness with success, disorder, and quiet output', (): void => {
  const order = makeOrder();
  expect(order.checkRows(
    ['a', 'b'],
    {},
    NO_VALUE,
  ).metadata).toEqual({ checked: true });
  const disorder = order.checkRows(
    ['b', 'a'],
    {},
    NO_VALUE,
  );
  expect([disorder.exitCode, textToolSupport.text(disorder)]).toEqual([
    ExitCodes.failure,
    'sort: disorder at line 2\n',
  ]);
  const quiet = order.checkRows(
    ['b', 'a'],
    { checkQuiet: true },
    NO_VALUE,
  );
  expect(textToolSupport.text(quiet)).toBe('');
});
