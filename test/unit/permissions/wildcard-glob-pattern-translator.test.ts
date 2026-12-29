import { expect, it } from 'vitest';
import {
  GlobPatternTranslator as WildcardGlobPatternTranslator,
} from '@/core/permissions/wildcard/glob-pattern-translator.js';

const translator = new WildcardGlobPatternTranslator();

it('translates absolute OpenCode wildcard patterns to procage globs', (): void => {
  const cases: readonly (readonly [string, string])[] = [
    ['/home/dev/.config/*/settings/**', '/home/dev/.config/**/settings/**'],
    ['/tmp/a?b/**', '/tmp/a?b/**'],
    ['/tmp/work-*/**', '/tmp/work-*/**'],
    ['/tmp/wo**rk/***', '/tmp/wo*rk/**'],
    ['/tmp/[ab]/{x,y}/**', '/tmp/\\[ab\\]/\\{x,y\\}/**'],
    ['/tmp/work/**', '/tmp/work/**'],
    ['/**', '/**'],
  ];
  for (const [input, expected] of cases) {
    expect(translator.translate(input), input).toBe(expected);
  }
});

it('rejects non-absolute, non-trailing-star, empty, and non-canonical patterns', (): void => {
  const invalid: readonly string[] = [
    '',
    '*',
    'tmp/**',
    '/tmp/work',
    '/tmp/work/',
    '//**',
    '/tmp//work/**',
    '/tmp/./cache/**',
    '/tmp/../cache/**',
    '/',
  ];
  for (const input of invalid) {
    expect(translator.translate(input), input).toBeUndefined();
  }
});
