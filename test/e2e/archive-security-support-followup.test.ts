import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import { magic0, magic0o040755 } from '../magic-numbers.js';
import { arTool } from '../../src/tools/ar.js';
import { cpioTool } from '../../src/tools/cpio.js';
import { ddTool } from '../../src/tools/dd.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { runGated } from '../gated.js';
import { tarTool } from '../../src/tools/tar.js';
import { teeTool } from '../../src/tools/tee.js';
import { writeFully } from '../../src/core/safe-output.js';

support.defineArchiveTests([
  [
    'follow-up hardening',
    'gates a cpio file source by its containing external directory',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      await support.untouched(
        cpioTool,
        {
          archive: 'source.cpio',
          directory: fixture.outside,
          mode: 'create',
          paths: [fixture.outsideFile],
        },
        fixture,
      );
      await support.missing(path.join(fixture.root, 'source.cpio'));
    },
  ],
  [
    'follow-up hardening',
    'preserves stable not-file codes for ar and dd directory outputs',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      await support.writeArchive(
        root,
        'member.a',
        support.arArchive('file', Buffer.from('x')),
      );
      await fs.mkdir(path.join(root, 'archive-out/file'), { recursive: true });
      await support.run(
        arTool,
        {
          archive: 'member.a',
          directory: 'archive-out',
          mode: 'extract',
        },
        sb,
        'not-file',
      );
      await fs.writeFile(path.join(root, 'data'), 'x');
      await fs.mkdir(path.join(root, 'dd-out'));
      await support.run(
        ddTool,
        { input: 'data', output: 'dd-out' },
        sb,
        'not-file',
      );
    },
  ],
  [
    'follow-up hardening',
    'retries partial writes and rejects zero progress',
    async ({ root }): Promise<void> => {
      const partial = support.partialWriter();
      const proxied = await support.writeHandleProxy(root, partial.write);
      try {
        await writeFully(
          proxied.handle,
          Buffer.from('abcdef'),
          magic0,
        );
      } finally {
        await proxied.close();
      }
      expect(partial.target.toString('utf8')).toBe('abcdef');
      const stuck = await support.writeHandleProxy(root, support.stuckWriter);
      const failing = await support.writeHandleProxy(root, support.failingWriter);
      await eachSequential([stuck, failing], async (entry): Promise<void> => {
        try {
          await expect(writeFully(
            entry.handle,
            Buffer.from('x'),
            magic0,
          )).rejects.toMatchObject({ code: 'io' });
        } finally {
          await entry.close();
        }
      });
    },
  ],
  [
    'follow-up hardening',
    'surfaces an aborted signal as interrupted before writing',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      const controller: AbortController = new AbortController();
      controller.abort();
      await support.interrupted(
        teeTool,
        { content: 'x', paths: ['aborted'] },
        sb,
        controller.signal,
      );
      await support.missing(path.join(root, 'aborted'));
      await fs.writeFile(path.join(root, 'input'), 'x');
      await support.interrupted(
        cpioTool,
        {
          archive: 'aborted.cpio',
          mode: 'create',
          paths: ['input'],
        },
        sb,
        controller.signal,
      );
      await support.missing(path.join(root, 'aborted.cpio'));
    },
  ],
  [
    'follow-up hardening',
    'honors tar create directory and nested source member names',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      await fs.mkdir(path.join(root, 'base/dir/sub'), { recursive: true });
      await fs.writeFile(path.join(root, 'base/dir/sub/file'), 'base');
      await fs.mkdir(path.join(root, 'dir/sub'), { recursive: true });
      await fs.writeFile(path.join(root, 'dir/sub/file'), 'nested');
      const rows: readonly (readonly [
        string,
        readonly string[],
string | undefined,
      ])[] = [
        [
          'base.tar',
          ['dir/sub'],
          'base',
        ],
        [
          'nested.tar',
          ['dir/sub'],
          NO_VALUE,
        ],
        [
          'absolute.tar',
          [path.join(root, 'base/dir/sub')],
          'base',
        ],
        [
          'absolute-root.tar',
          [path.join(root, 'dir/sub')],
          'base',
        ],
      ];
      await eachSequential(rows, async ([
        archiveName,
        paths,
        directory,
      ]): Promise<void> => {
        expect(await support.tarMembers(
          sb,
          archiveName,
          paths,
          directory,
        )).toEqual(['dir/sub', 'dir/sub/file']);
      });
      await support.run(
        tarTool,
        {
          archive: 'base.tar',
          directory: 'out',
          mode: 'extract',
        },
        sb,
      );
      await support.file(path.join(root, 'out/dir/sub/file'), 'base');
    },
  ],
  [
    'follow-up hardening',
    'falls back to safe tar member names for traversing and external sources',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      await fs.mkdir(path.join(fixture.root, 'base'));
      await fs.mkdir(path.join(fixture.root, 'outside'));
      await fs.writeFile(path.join(fixture.root, 'outside/file'), 'x');
      expect(await support.tarMembers(
        fixture.sb,
        'escape.tar',
        ['../outside/file'],
        'base',
      )).toEqual(['file']);
      expect(await support.tarMembers(
        fixture.sb,
        'external.tar',
        [fixture.outsideFile],
        NO_VALUE,
      )).toEqual([
        'target.txt',
      ]);
      const names: string[] = await support.tarMembers(
        fixture.sb,
        'self.tar',
        [fixture.root],
        '.',
      );
      expect(names[magic0]).toBe(path.basename(fixture.root));
      expect(names).toContain(`${path.basename(fixture.root)}/outside/file`);
    },
  ],
  [
    'follow-up hardening',
    'keeps tar exclusion and bounded traversal order',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      await fs.mkdir(path.join(root, 'dir/skip'), { recursive: true });
      await fs.writeFile(path.join(root, 'dir/a.txt'), 'a');
      await fs.writeFile(path.join(root, 'dir/skip/b.txt'), 'b');
      await fs.writeFile(path.join(root, 'dir/z.txt'), 'z');
      await support.run(
        tarTool,
        {
          archive: 'tree.tar',
          exclude: ['skip'],
          mode: 'create',
          paths: ['dir'],
        },
        sb,
      );
      const output: string
        = (await runGated(
          tarTool,
          { archive: 'tree.tar', mode: 'list' },
          sb,
        )).result?.stdout.toString() ?? '';
      expect(output).toContain('dir/a.txt');
      expect(output).toContain('dir/z.txt');
      expect(output).not.toContain('skip');
    },
  ],
  [
    'follow-up hardening',
    'refuses a directory member final symlink even when external is allowed',
    async ({
      root,
      outside,
      sb,
    }: DeepReadonly<support.Fixture>): Promise<void> => {
      await support.writeArchive(
        root,
        'dir.cpio',
        support.encodeCpio([
          {
            directory: true,
            mode: magic0o040755,
            name: 'dir',
          },
        ]),
      );
      await support.trap(
        root,
        outside,
        'dir',
      );
      const run = await support.run(
        cpioTool,
        {
          archive: 'dir.cpio',
          directory: 'out',
          mode: 'extract',
        },
        sb,
        'archive',
      );
      support.noRequest(run, 'out/dir');
      await support.file(path.join(outside, 'target.txt'), 'outside-original');
      await support.link(path.join(root, 'out/dir'));
    },
  ],
]);
