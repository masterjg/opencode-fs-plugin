import { expect, it } from 'vitest';
import { AnyTrueFlagChecker } from '@/core/text/any-true-flag-checker.js';
import { BlockResultBuilder } from '@/core/text/block-result-builder.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectingTextLineMapper } from '@/core/text/collecting-text-line-mapper.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { JoinedResultBuilder } from '@/core/text/joined-result-builder.js';
import { NewlineResultBuilder } from '@/core/text/newline-result-builder.js';

it('maps decoded lines to single or multiple rendered rows', async (): Promise<void> => {
  const reader = new BufferedStreamReader(new ErrnoErrorNormalizer());
  const mapper = new CollectingTextLineMapper();
  const input = reader.lines(reader.singleChunk(Buffer.from('a\nb')));
  const rows = await mapper.map(input, (line): string | readonly string[] => {
    if (line.text === 'a') {
      return ['x', 'y'];
    }
    return line.text.toUpperCase();
  });
  expect(rows).toEqual([
    'x',
    'y',
    'B',
  ]);
});

it('checks selected true flags', (): void => {
  const checker = new AnyTrueFlagChecker();
  expect(checker.anyTrue({ alpha: false, beta: true }, ['alpha', 'beta'])).toBe(true);
  expect(checker.anyTrue({ alpha: false, beta: false }, ['alpha', 'beta'])).toBe(false);
});

it('builds newline, joined, and block results', (): void => {
  const factory = new BufferResultFactory();
  const newline = new NewlineResultBuilder(factory).build(['a', 'b']);
  expect(newline.stdout.toString('utf8')).toBe('a\nb\n');
  expect(newline.metadata).toEqual({ lines: Digits.two });
  const joined = new JoinedResultBuilder(factory).build(['a', 'b']);
  expect(joined.stdout.toString('utf8')).toBe('ab');
  expect(joined.metadata).toEqual({ lines: Digits.two });
  const custom = new JoinedResultBuilder(factory).build(['x'], { rows: Digits.one });
  expect(custom.metadata).toEqual({ rows: Digits.one });
});

it('builds block results with defaults and empty rows', (): void => {
  const factory = new BufferResultFactory();
  const block = new BlockResultBuilder(factory);
  const content = block.build(['a', 'b']);
  expect(content.stdout.toString('utf8')).toBe('a\nb\n');
  expect(content.metadata).toEqual({ lines: Digits.two });
  const custom = block.build(['x'], { rows: Digits.one });
  expect(custom.metadata).toEqual({ rows: Digits.one });
  const empty = block.build([]);
  expect(empty.stdout.toString('utf8')).toBe('');
  expect(empty.metadata).toEqual({ lines: Digits.zero });
});
