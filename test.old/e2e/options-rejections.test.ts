import { beforeMkdir, makeFixture } from './misc-fixtures.js';
import { expect, it } from 'vitest';
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import type { AnySpec } from '../cases.js';
import type { BeforeHook } from '../case-builder.js';
import { hashTool } from '../../src/tools/hash.js';
import { headTool } from '../../src/tools/head.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runSpec } from '../helpers.js';
import { sedTool } from '../../src/tools/sed.js';
import { withProperty } from '../values.js';

const FIXTURE_FILES: Readonly<Record<string, string>> = { alpha: 'a', ...withProperty('bad.gz', 'not gzip') };

interface Rejection {
  readonly input: unknown;
  readonly name: string;
  readonly spec: AnySpec;
  readonly step: BeforeHook | undefined;
}

const rejection = (
  name: string,
  spec: AnySpec,
): (input: unknown, step?: BeforeHook) => Rejection => (
  input: unknown,
  step: BeforeHook | undefined = NO_VALUE,
): Rejection => ({
  input,
  name,
  spec,
  step,
});

const REJECTIONS: readonly Rejection[] = [
  rejection('rejects in-place edits on a missing file', sedTool)(
    { ...{ inPlace: true, paths: ['missing'] }, ...{ script: 's/a/b/' } },
    NO_VALUE,
  ),
  rejection('rejects hashing a directory', hashTool)({ files: ['.'] }, NO_VALUE),
  rejection('rejects head on a directory', headTool)({ paths: ['.'] }, NO_VALUE),
  rejection('rejects gzip on a directory', gzipTool)({ paths: ['.'] }, NO_VALUE),
  rejection('rejects gzip when the archive path is a directory', gzipTool)(
    { paths: ['alpha'] },
    beforeMkdir('alpha.gz'),
  ),
  rejection('rejects gunzip on invalid data', gunzipTool)({ paths: ['bad.gz'] }, NO_VALUE),
];

for (const {
  input,
  name,
  spec,
  step,
} of REJECTIONS) {
  it(name, async (): Promise<void> => {
    const context = await makeFixture(FIXTURE_FILES, step);
    await expect(runSpec(
      spec,
      input,
      context.sb,
    )).rejects.toBeTruthy();
  });
}
