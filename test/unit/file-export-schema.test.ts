import * as path from 'node:path';
import { expect, it } from 'vitest';
import { readdir, readFile } from 'node:fs/promises';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { Dirent } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

const ROOT: string = fileURLToPath(new URL('../..', import.meta.url));
const SOURCE_ROOTS: readonly string[] = ['src', 'test/support'];
const EXPORT_PATTERN: RegExp = new RegExp(
  '^export\\s+(?:(?:declare\\s+)?(?:abstract\\s+)?'
  + '(?:class|interface|type|const|let|var|function|enum)\\s+(?<name>[A-Za-z0-9_$]+)'
  + '|const\\s+\\[(?<destructured>[A-Za-z0-9_$]+)\\])',
  'gmu',
);
const DEFAULT_PATTERN = /^export\s+default\b/mu;

/** Lists every TypeScript module under one repository-relative source root. */
const listModules = async (relativeRoot: string): Promise<string[]> => {
  const entries = await readdir(path.join(ROOT, relativeRoot), {
    recursive: true,
    withFileTypes: true,
  });
  return entries
    .filter((entry: Ro<Dirent>): boolean => entry.isFile() && entry.name.endsWith('.ts'))
    .map(
      (entry: Ro<Dirent>): string => path.relative(
        ROOT,
        path.join(entry.parentPath, entry.name),
      ),
    );
};

/** Reads every schema-scoped module with its repository-relative path. */
const readModules = async (): Promise<readonly Readonly<{ file: string; text: string }>[]> => {
  const modules: readonly string[] = (await Promise.all(SOURCE_ROOTS.map(listModules))).flat();
  return await Promise.all(modules.map(async (file: string): Promise<Readonly<{ file: string; text: string }>> => ({
    file,
    text: await readFile(path.join(ROOT, file), 'utf8'),
  })));
};

/** Extracts the single named symbol exported by a source module. */
const exportedSymbols = (text: string): readonly string[] => [...text.matchAll(EXPORT_PATTERN)]
  .map((match: Ro<RegExpMatchArray>): string => match.groups?.name ?? match.groups?.destructured ?? '');

/** Converts an exported symbol name to its expected kebab-case filename stem. */
const kebab = (symbol: string): string => symbol
  .replace(/(?<lower>[a-z0-9])(?<upper>[A-Z])/gu, '$<lower>-$<upper>')
  .replace(/(?<acronym>[A-Z]+)(?<word>[A-Z][a-z])/gu, '$<acronym>-$<word>')
  .replace(/_/gu, '-')
  .toLowerCase();

it('maps each single exported symbol to its kebab-case filename', async (): Promise<void> => {
  const modules = await readModules();
  for (const { file, text } of modules) {
    if (file === 'src/index.ts') {
      continue;
    }
    const symbols: readonly string[] = exportedSymbols(text);
    expect(symbols, file).toHaveLength(CollectionSizes.single);
    expect(text, file).not.toMatch(DEFAULT_PATTERN);
    const stem: string = path.posix.basename(file, '.ts');
    expect(kebab(symbols[SequenceIndexes.first] ?? ''), file).toBe(stem);
  }
});
