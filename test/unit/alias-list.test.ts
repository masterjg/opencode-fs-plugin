import { expect, it } from 'vitest';
import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';

const resolver = new AliasInputResolver();

it('resolves path aliases and directory constraints', (): void => {
  expect(resolver.pathsFrom({})).toBeUndefined();
  expect(resolver.pathsFrom({ path: 'one' })).toEqual(['one']);
  expect(resolver.pathsFrom({
    path: 'ignored',
    paths: ['two'],
  })).toEqual(['two']);
  expect(resolver.directoryPaths({ path: 'dir' })).toEqual(['dir']);
  expect((): readonly string[] => resolver.directoryPaths({ paths: [] }))
    .toThrow('mkdir needs path or paths');
  expect((): readonly string[] => resolver.directoryPaths({})).toThrow();
  expect((): readonly string[] => resolver.directoryPaths({
    path: 'one',
    paths: ['two'],
  })).toThrow('mkdir accepts path or paths, not both');
  expect(resolver.requiredPaths({ paths: ['required'] }, 'demo')).toEqual(['required']);
  expect((): readonly string[] => resolver.requiredPaths({}, 'demo'))
    .toThrow('demo needs paths: [...]');
});

it('resolves source, expression, and file aliases', (): void => {
  expect(resolver.sourcesFrom({})).toEqual([]);
  expect(resolver.sourcesFrom({ source: 'one' })).toEqual(['one']);
  expect(resolver.sourcesFrom({ sources: ['two'] })).toEqual(['two']);
  expect(resolver.expressionsFrom({})).toEqual([]);
  expect(resolver.expressionsFrom({ expression: 'one' })).toEqual(['one']);
  expect(resolver.expressionsFrom({ expressions: ['two'] })).toEqual(['two']);
  expect(resolver.filesFrom({
    files: ['direct'],
    path: 'ignored',
  })).toEqual(['direct']);
  expect(resolver.filesFrom({ path: 'fallback' })).toEqual(['fallback']);
  expect(resolver.filesFrom({})).toBeUndefined();
});
