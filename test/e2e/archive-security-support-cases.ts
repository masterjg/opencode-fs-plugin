import {
  type ArchiveCase,
  type Format,
  type FormatLabel,
  FORMATS,
} from './archive-security-support-model.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { run } from './archive-security-support-gate.js';
import type { Sandbox } from '../../src/core/sandbox.js';

export * from './archive-security-support-cases-extra.js';

/**
 * Returns the permission action for an archive format.
 *
 * @param label - Archive format.
 * @returns The permission action.
 */
export const action = (label: FormatLabel): string => {
  if (label === 'zip') {
    return 'fs_unzip';
  }
  return `fs_${label}`;
};

/**
 * Returns the archive file name for a base name and format.
 *
 * @param label - Archive format.
 * @param base - Base name.
 * @returns The archive name.
 */
export const archiveOf = (label: FormatLabel, base: string): string => `${base}.${FORMATS[label].extension}`;

/**
 * Adds the explicit create or extract mode when the format needs it.
 *
 * @param format - Archive format description.
 * @param mode - Operation mode.
 * @param input - Operation input.
 * @returns The input with mode when required.
 */
const withMode = (
  format: DeepReadonly<Format>,
  mode: 'create' | 'extract',
  input: DeepReadonly<Record<string, unknown>>,
): Record<string, unknown> => {
  if (format.explicitMode) {
    return { mode, ...input };
  }
  return input;
};

/**
 * Builds an archive create call for a format.
 *
 * @param label - Archive format.
 * @param archive - Archive name.
 * @returns The create input.
 */
export const createThrough = (label: FormatLabel, archive: string): Record<string, unknown> => {
  const body: Record<string, unknown> = label === 'ar' ? { paths: ['member.txt'] } : { input: 'x', member: 'member' };
  return withMode(
    FORMATS[label],
    'create',
    { archive, ...body },
  );
};

/**
 * Builds an archive extraction call for a format.
 *
 * @param label - Archive format.
 * @param archive - Archive name.
 * @param extra - Extra extract options.
 * @returns The extract input.
 */
export const extractOf = (
  label: FormatLabel,
  archive: string,
  extra: DeepReadonly<Record<string, unknown>> = {},
): Record<string, unknown> => withMode(FORMATS[label], 'extract', {
  archive,
  directory: 'out',
  ...extra,
});

/**
 * Builds one archive round-trip case.
 *
 * @param label - Archive format.
 * @param base - Base archive name.
 * @param create - Create input overrides.
 * @param extract - Extract input overrides.
 * @returns The archive case.
 */
export const row = function row(
  label: FormatLabel,
  base: string,
  create: DeepReadonly<Record<string, unknown>>,
  extract: DeepReadonly<Record<string, unknown>> = {},
): ArchiveCase {
  const archive: string = archiveOf(label, base);
  const { createSpec, extractSpec }: Format = FORMATS[label];
  return {
    create: withMode(
      FORMATS[label],
      'create',
      { archive, ...create },
    ),
    createSpec,
    extract: extractOf(
      label,
      archive,
      extract,
    ),
    extractSpec,
    label,
  };
};

/**
 * Builds one archive case per format.
 *
 * @param labels - Formats to include.
 * @param base - Base archive name.
 * @param create - Create input overrides.
 * @returns The archive cases.
 */
export const rows = (
  labels: readonly FormatLabel[],
  base: string,
  create: DeepReadonly<Record<string, unknown>>,
): ArchiveCase[] => labels.map((label: FormatLabel): ArchiveCase => row(
  label,
  base,
  create,
));

/**
 * Creates then extracts one archive case.
 *
 * @param testCase - Archive case.
 * @param sb - Target sandbox.
 * @returns Resolves after both operations.
 */
export const createThenExtract = async (
  testCase: DeepReadonly<ArchiveCase>,
  sb: DeepReadonly<Sandbox>,
): Promise<void> => {
  await run(
    testCase.createSpec,
    testCase.create,
    sb,
  );
  await run(
    testCase.extractSpec,
    testCase.extract,
    sb,
  );
};
