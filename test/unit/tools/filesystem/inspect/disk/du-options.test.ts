import { expect, it } from 'vitest';
import { OptionResolver as DuOptionResolver } from '@/tools/filesystem/inspect/du/option-resolver.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('defaults absent du options to false', (): void => {
  const resolver = new DuOptionResolver();
  expect(resolver.resolve({})).toEqual({
    all: false,
    follow: false,
    human: false,
    oneFileSystem: false,
    summarize: false,
    total: false,
  });
});

it('preserves explicit du flags and maxDepth', (): void => {
  const resolver = new DuOptionResolver();
  const options = {
    all: true,
    follow: true,
    human: true,
    maxDepth: ZERO,
    oneFileSystem: true,
    summarize: true,
    total: true,
  };
  expect(resolver.resolve(options)).toEqual(options);
});
