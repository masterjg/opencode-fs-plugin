import * as archive from './archive-security-support-api.js';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { gunzipTool, gzipTool } from '../../src/tools/gzip.js';
import { ddTool } from '../../src/tools/dd.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { magic10 } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { splitTool } from '../../src/tools/split.js';
import { teeTool } from '../../src/tools/tee.js';
import { writeOutput } from '../../src/core/safe-output.js';

const seedSymlinkOutputs = async (fixture: DeepReadonly<archive.Fixture>): Promise<void> => {
  await fs.writeFile(path.join(fixture.root, 'data'), 'hello');
  await eachSequential([
    'xaa',
    'dd-out',
    'pipe-out',
  ], async (name: string): Promise<void> => {
    await fs.symlink(fixture.outsideFile, path.join(fixture.root, name));
  });
};

const splitOutputTest = async (fixture: DeepReadonly<archive.Fixture>): Promise<void> => {
  await seedSymlinkOutputs(fixture);
  await archive.untouched(
    splitTool,
    {
      bytes: magic10,
      input: 'data',
      prefix: 'x',
    },
    fixture,
  );
  expect(await pathExists(path.join(fixture.root, 'xaa'))).toBe(true);
  await archive.allUntouched(
    [
      [ddTool, { input: 'data', output: 'dd-out' }],
      [
        pipeTool,
        {
          input: 'hello\n',
          output: 'pipe-out',
          stages: [{ tool: 'rev' }],
        },
      ],
    ],
    fixture,
  );
};

archive.defineArchiveTests([
  [
    'final symlink output writes',
    'gates tee and writes the canonical target only when external is allowed',
    async (fixture: DeepReadonly<archive.Fixture>): Promise<void> => {
      const link: string = path.join(fixture.root, 'tee-link');
      await fs.symlink(fixture.outsideFile, link);
      const denied = await archive.untouched(
        teeTool,
        { content: 'pwned', paths: ['tee-link'] },
        fixture,
      );
      expect(archive.requested(denied, 'external_directory')).toContain(`${fixture.outside}/*`);
      const allowed = await archive.run(
        teeTool,
        { content: 'pwned', paths: ['tee-link'] },
        fixture.sb,
      );
      await archive.file(fixture.outsideFile, 'pwned');
      await archive.link(link);
      const granted: string[] = archive.requested(allowed, 'fs_tee');
      expect(granted).toContain(fixture.outsideFile);
    },
  ],

  // One row per format, each listing the archive input it needs.
  ...archive.ALL_LABELS.map((label: archive.FormatLabel): archive.Test => [
    'final symlink output writes',
    `gates ${label} create through an external archive symlink`,
    async (fixture: DeepReadonly<archive.Fixture>): Promise<void> => {
      if (label === 'ar') {
        await fs.writeFile(path.join(fixture.root, 'member.txt'), 'x');
      }
      await fs.symlink(fixture.outsideFile, path.join(fixture.root, 'archive-link'));
      await archive.untouched(
        archive.FORMATS[label].createSpec,
        archive.createThrough(label, 'archive-link'),
        fixture,
      );
    },
  ]),
  [
    'final symlink output writes',
    'gates gzip and gunzip outputs through a symlink',
    async (fixture: DeepReadonly<archive.Fixture>): Promise<void> => {
      await fs.writeFile(path.join(fixture.root, 'gzin'), 'hello');
      await fs.writeFile(path.join(fixture.root, 'packed.gz'), await archive.gzipText('hello'));
      await eachSequential(['gzin.gz', 'packed'], async (name): Promise<void> => {
        await fs.symlink(fixture.outsideFile, path.join(fixture.root, name));
      });
      await archive.allUntouched(
        [
          [gzipTool, { paths: ['gzin'] }],
          [gunzipTool, { paths: ['packed.gz'] }],
        ],
        fixture,
      );
    },
  ],
  [
    'final symlink output writes',
    'gates split, dd and pipe output through a symlink',
    splitOutputTest,
  ],
  [
    'final symlink output writes',
    'writes an allowed pipe output with append and rejects a directory sink',
    async ({ root, sb }: DeepReadonly<archive.Fixture>): Promise<void> => {
      await archive.writeArchive(
        root,
        'out.txt',
        'a',
      );
      await archive.run(
        pipeTool,
        {
          append: true,
          input: 'b\n',
          output: 'out.txt',
          stages: [{ tool: 'rev' }],
        },
        sb,
      );
      await archive.file(path.join(root, 'out.txt'), 'ab\n');
      await archive.run(
        teeTool,
        { content: 'x', paths: ['.'] },
        sb,
        'not-file',
      );
    },
  ],
  [
    'final symlink output writes',
    'streams to an output and wraps a failing stream',
    async ({ root }: DeepReadonly<archive.Fixture>): Promise<void> => {
      const target: string = path.join(root, 'streamed');
      await writeOutput(target, archive.streamOutput());
      await archive.file(target, 'ab');
      await expect(writeOutput(path.join(root, 'failed'), archive.failingStream(true))).rejects.toMatchObject({
        code: 'io',
      });
    },
  ],
]);
