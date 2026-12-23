import {
  describe,
  expect,
  it,
} from 'vitest';
import { fx, type Trip } from './archive-support.js';
import { namedKey107, namedKey98 } from '../named-keys.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { runSpec } from '../helpers.js';
import { tarTool } from '../../src/tools/tar.js';

type CaseRun = (context: DeepReadonly<CaseContext>) => Promise<void>;

interface Group {
  readonly cases: readonly (readonly [string, CaseRun])[];
  readonly title: string;
}

const GROUPS: readonly Group[] = [
  {
    cases: [
      ['round-trips files and stdin', fx.gzipRoundTrip],
      ['keeps inputs with keep and refuses existing output', fx.gzipKeep],
    ],
    title: 'gzip and gunzip',
  },
  {
    cases: [
      [
        'creates, lists and extracts tar archives',
        async (context): Promise<void> =>
          await fx.roundTrip(context, {
            contains: 'dir/sub/b',
            create: {
              input: {
                archive: 'a.tar',
                mode: 'create',
                paths: ['dir'],
              },
              spec: tarTool,
            },
            extract: {
              input: {
                archive: 'a.tar',
                directory: 'out',
                mode: 'extract',
              },
              spec: tarTool,
            },
            files: { [namedKey98]: 'a', [namedKey107]: 'b' },
            list: { input: { archive: 'a.tar', mode: 'list' }, spec: tarTool },
            output: { content: 'b', path: 'out/dir/sub/b' },
          }),
      ],
      [
        'creates and extracts gzipped archives with strip-components',
        async (context): Promise<void> => {
          const trip: Trip = {
            contains: 'a',
            create: {
              input: {
                archive: 'a.tgz',
                gzip: true,
                mode: 'create',
                paths: ['a'],
              },
              spec: tarTool,
            },
            extract: {
              input: {
                archive: 'a.tgz',
                directory: 'out',
                mode: 'extract',
              },
              spec: tarTool,
            },
            files: { a: 'a' },
            list: { input: { archive: 'a.tgz', mode: 'list' }, spec: tarTool },
            output: { content: 'a', path: 'out/a' },
          };
          await fx.roundTrip(context, trip);
          await expect(runSpec(
            tarTool,
            { archive: 'x.tar', mode: 'create' },
            context.sb,
          )).rejects.toMatchObject({
            code: 'invalid',
          });
        },
      ],
    ],
    title: 'tar',
  },
  {
    cases: [
      [
        'creates, lists and extracts zip archives',
        async (context): Promise<void> =>
          await fx.roundTrip(context, {
            contains: 'dir/sub/b',
            create: { input: { archive: 'a.zip', paths: ['dir'] }, spec: zipTool },
            extract: { input: { archive: 'a.zip', directory: 'out' }, spec: unzipTool },
            files: { [namedKey98]: 'a', [namedKey107]: 'b' },
            list: { input: { archive: 'a.zip', mode: 'list' }, spec: unzipTool },
            output: { content: 'b', path: 'out/dir/sub/b' },
          }),
      ],
      ['honors overwrite flags', fx.zipOverwrite],
      ['skips an entry with an empty member name', fx.zipEmpty],
      ['rejects a zip with a corrupt central directory', fx.zipCorrupt],
      ['rejects an encrypted zip entry', fx.zipEncrypted],
    ],
    title: 'zip and unzip',
  },
  { cases: [['compares files and directories', fx.diffCompare]], title: 'diff' },
  {
    cases: [
      ['creates unique files and directories', fx.mktempUnique],
      ['moves paths to the XDG trash', fx.trashXdg],
      ['falls back to the home data directory', fx.trashHome],
      ['falls back to the runtime home directory when HOME is unset', fx.trashRuntimeHome],
    ],
    title: 'mktemp and trash',
  },
];

for (const group of GROUPS) {
  describe(group.title, (): void => {
    for (const [name, run] of group.cases) {
      it(name, async (): Promise<void> => {
        await run(await fx.setup());
      });
    }
  });
}
