import { expect, it } from 'vitest';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { chunkStream } from '@support/chunk-stream.js';
import { commandFixtures } from '@support/tools/system/command/command-fixtures.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { InputData as ResolveInputData } from '@/tools/system/command/resolve/input-data.js';
import { ValidateCommand } from '@/tools/system/command/surface/validate-command.js';

it('validates commands, arguments, and environment overlays', (): void => {
  const validator = new ValidateCommand();
  expect(validator.validate({
    command: '  tool  ',
    envVars: commandFixtures.env([['ALPHA', 'one']]),
  })).toEqual({
    args: [],
    command: 'tool',
    envVars: commandFixtures.env([['ALPHA', 'one']]),
  });
  expect(validator.validate({
    args: ['a'],
    command: 'tool',
  })).toEqual({
    args: ['a'],
    command: 'tool',
    envVars: {},
  });
  expect((): unknown => validator.validate({ command: '/bin/tool' })).toThrow(
    'command must be a bare executable name',
  );
  expect((): unknown => validator.validate({
    args: ['bad\0arg'],
    command: 'tool',
  })).toThrow('arguments must not contain NUL bytes.');
});

it('resolves stdin bytes from pipeline input', async (): Promise<void> => {
  const resolver = new ResolveInputData(new BufferedStreamReader(new ErrnoErrorNormalizer()));
  const input = await resolver.resolve(
    { command: 'tool', stdin: 'input' },
    { stdin: chunkStream([Buffer.from('piped')]) },
  );
  expect(input?.toString()).toBe('piped');
});

it('resolves stdin bytes from explicit input text', async (): Promise<void> => {
  const resolved = await new ResolveInputData(
    new BufferedStreamReader(new ErrnoErrorNormalizer()),
  ).resolve({ command: 'tool', stdin: 'input' }, {});
  expect(resolved?.toString()).toBe('input');
});

it('returns no input data when nothing is supplied', async (): Promise<void> => {
  const resolver = new ResolveInputData(new BufferedStreamReader(new ErrnoErrorNormalizer()));
  expect(await resolver.resolve({ command: 'tool' }, {})).toBe(NO_VALUE);
});
