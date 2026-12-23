import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type {
  AnySpec,
  CaseContext,
} from '../cases.js';
import {
  expect,
  it,
} from 'vitest';
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { fixture } from './options-support.js';
import { hashTool } from '../../src/tools/hash.js';
import { headTool } from '../../src/tools/head.js';
import { namedKey77 } from '../named-keys.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { runSpec } from '../helpers.js';
import { sedTool } from '../../src/tools/sed.js';

/** Cases that must reject without pinning a stable error code. */
const REJECTIONS: readonly (readonly [
  string,
  AnySpec,
  unknown,
  ((caseContext: DeepReadonly<CaseContext>) => Promise<void>) | undefined,
])[] = [
  [
    'rejects in-place edits on a missing file',
    sedTool,
    {
      inPlace: true,
      paths: ['missing'],
      script: 's/a/b/',
    },
    NO_VALUE,
  ],
  [
    'rejects hashing a directory',
    hashTool,
    { files: ['.'] },
    NO_VALUE,
  ],
  [
    'rejects head on a directory',
    headTool,
    { paths: ['.'] },
    NO_VALUE,
  ],
  [
    'rejects gzip on a directory',
    gzipTool,
    { paths: ['.'] },
    NO_VALUE,
  ],
  [
    'rejects gzip when the archive path is a directory',
    gzipTool,
    { paths: ['alpha'] },
    async ({ root }): Promise<void> => {
      await fs.mkdir(path.join(root, 'alpha.gz'));
    },
  ],
  [
    'rejects gunzip on invalid data',
    gunzipTool,
    { paths: ['bad.gz'] },
    NO_VALUE,
  ],
];

for (const [
  name,
  spec,
  input,
  step,
] of REJECTIONS) {
  it(name, async (): Promise<void> => {
    await expect(
      runSpec(
        spec,
        input,
        (await fixture({ alpha: 'a', [namedKey77]: 'not gzip' }, step)).sb,
      ),
    ).rejects.toBeTruthy();
  });
}
