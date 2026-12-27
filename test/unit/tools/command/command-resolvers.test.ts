import { expect, it } from 'vitest';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { chunkStream } from '@support/chunk-stream.js';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import { contextFixture } from '@support/tools/command/context-fixture.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ResolveCommandEnvFiles } from '@/tools/command/resolve-command-env-files.js';
import { ResolveCommandPaths } from '@/tools/command/resolve-command-paths.js';
import { ResolveInputData } from '@/tools/command/resolve-input-data.js';
import { StrictOptionEntryParser } from '@/core/environment/strict-option-entry-parser.js';
import { ValidateCommand } from '@/tools/command/validate-command.js';
import { ZERO } from '@/core/support/numbers/zero.js';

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

it('wraps the env-file option resolver', (): void => {
  const resolver = new ResolveCommandEnvFiles(new StrictOptionEntryParser());
  expect(resolver.resolve(['a.env'], '/root')).toEqual([{ index: ZERO, path: '/root/a.env' }]);
});

it('wraps the command path option resolver', async (): Promise<void> => {
  await contextFixture.withContext(async ({ root, runtime }): Promise<void> => {
    const resolver = new ResolveCommandPaths(
      runtime,
      new StrictOptionEntryParser(),
      new ErrnoErrorNormalizer(),
    );
    expect(await resolver.resolve(
      NO_VALUE,
      root,
      ONE,
    )).toEqual([]);
  });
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
  const resolver = new ResolveInputData(new BufferedStreamReader(new ErrnoErrorNormalizer()));
  const input = await resolver.resolve({ command: 'tool', stdin: 'input' }, {});
  expect(input?.toString()).toBe('input');
});

it('returns no input data when nothing is supplied', async (): Promise<void> => {
  const resolver = new ResolveInputData(new BufferedStreamReader(new ErrnoErrorNormalizer()));
  expect(await resolver.resolve({ command: 'tool' }, {})).toBe(NO_VALUE);
});
