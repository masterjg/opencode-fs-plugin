import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import { cpioTool, hexField } from '../../src/tools/cpio.js';
import {
  magic0,
  magic0o120777,
  magic0x100000000,
  magic0xffffffff,
  magic1,
  magic1p5,
} from '../magic-numbers.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffTool } from '../../src/tools/diff.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { runGated } from '../gated.js';
import { tarTool } from '../../src/tools/tar.js';
import { teeTool } from '../../src/tools/tee.js';
import type { ToolResult } from '../../src/core/types.js';

support.defineArchiveTests([
  [
    'final review hardening',
    'refuses an archive symlink entry over an existing destination',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      const { root, sb } = fixture;
      await support.writeArchive(
        root,
        'symlink.cpio',
        support.encodeCpio([
          {
            mode: magic0o120777,
            name: 'link',
            target: 'target',
          },
        ]),
      );
      await fs.mkdir(path.join(root, 'out'));
      await fs.writeFile(path.join(root, 'out/link'), 'keep');
      await support.run(
        cpioTool,
        {
          archive: 'symlink.cpio',
          directory: 'out',
          mode: 'extract',
        },
        sb,
        'archive',
      );
      await support.file(path.join(root, 'out/link'), 'keep');
      await support.link(path.join(root, 'out/link'), false);
    },
  ],
  [
    'final review hardening',
    'emits safe cpio names for nested and external sources',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
      await fs.mkdir(path.join(fixture.root, 'dir/sub'), { recursive: true });
      await fs.writeFile(path.join(fixture.root, 'dir/sub/file'), 'nested');
      expect(await support.cpioNames(
        fixture.sb,
        'nested.cpio',
        ['dir/sub'],
      )).toBe('dir/sub\ndir/sub/file\n');
      await support.run(
        cpioTool,
        {
          archive: 'nested.cpio',
          directory: 'out',
          mode: 'extract',
        },
        fixture.sb,
      );
      await support.file(path.join(fixture.root, 'out/dir/sub/file'), 'nested');
      expect(await support.cpioNames(
        fixture.sb,
        'external.cpio',
        [fixture.outsideFile],
      )).toBe('target.txt\n');
      await support.run(
        cpioTool,
        {
          archive: 'external.cpio',
          directory: 'external-out',
          mode: 'extract',
        },
        fixture.sb,
      );
      await support.file(path.join(fixture.root, 'external-out/target.txt'), 'outside-original');
      expect(
        await support.cpioNames(
          fixture.sb,
          'unsafe.cpio',
          [path.relative(fixture.root, fixture.outsideFile)],
        ),
      ).toBe('target.txt\n');
    },
  ],
  [
    'final review hardening',
    'validates cpio hex field boundaries',
    async (): Promise<void> => {
      await Promise.resolve();
      expect(hexField(magic0)).toBe('00000000');
      expect(hexField(magic0xffffffff)).toBe('ffffffff');
      for (const value of [
        -magic1,
        magic1p5,
        Number.NaN,
        magic0x100000000,
      ]) {
        expect((): string => hexField(value)).toThrow(/out of range/u);
      }
    },
  ],
  [
    'final review hardening',
    'aborts archive list collection, diff planning, and pipe stages',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      await fs.writeFile(path.join(root, 'a'), 'a');
      await fs.writeFile(path.join(root, 'b'), 'b');
      await support.run(
        tarTool,
        {
          archive: 'list.tar',
          mode: 'create',
          paths: ['a', 'b'],
        },
        sb,
      );
      await support.run(
        zipTool,
        { archive: 'list.zip', paths: ['a', 'b'] },
        sb,
      );
      const preAborted: AbortController = new AbortController();
      preAborted.abort();
      await support.interrupted(
        tarTool,
        { archive: 'list.tar', mode: 'list' },
        sb,
        preAborted.signal,
      );
      let checks: number = magic0;
      const midAbort = function midAbort(): boolean {
        checks += magic1;
        return checks > magic1;
      };
      const controller: AbortController = new AbortController();
      Object.defineProperty(
        controller.signal,
        'aborted',
        { configurable: true, get: midAbort },
      );
      const midList = await runGated(tarTool, { archive: 'list.tar', mode: 'list' }, sb, NO_VALUE, {
        signal: controller.signal,
      });
      expect(midList.error).toMatchObject({ code: 'interrupted' });
      await support.interrupted(
        unzipTool,
        { archive: 'list.zip', mode: 'list' },
        sb,
        preAborted.signal,
      );
      await Promise.all([fs.mkdir(path.join(root, 'left')), fs.mkdir(path.join(root, 'right'))]);
      await fs.writeFile(path.join(root, 'left/f'), 'x');
      await fs.writeFile(path.join(root, 'right/f'), 'x');
      await support.interrupted(
        diffTool,
        {
          left: 'left',
          recursive: true,
          right: 'right',
        },
        sb,
        preAborted.signal,
      );
      await support.interrupted(
        pipeTool,
        {
          input: 'x\n',
          output: 'pipe-out',
          stages: [{ tool: 'rev' }],
        },
        sb,
        preAborted.signal,
      );
      await support.missing(path.join(root, 'pipe-out'));
    },
  ],
  [
    'final review hardening',
    'preserves empty pipe output for a non-Buffer stage result',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      const mutable: { run: typeof teeTool.run } = teeTool;
      const original: typeof teeTool.run = mutable.run;
      const malformed: ToolResult = {
        exitCode: magic0,
        metadata: {},
        stdout: Buffer.alloc(magic0),
      };
      Object.defineProperty(
        malformed,
        'stdout',
        { value: NO_VALUE },
      );
      mutable.run = async (): Promise<ToolResult> => {
        await Promise.resolve();
        return malformed;
      };
      try {
        const run = await support.run(
          pipeTool,
          {
            input: 'y\n',
            output: 'empty-out',
            stages: [{ args: { content: 'x' }, tool: 'tee' }],
          },
          sb,
        );
        expect(run.result?.stdout.toString()).toBe('');
        await support.file(path.join(root, 'empty-out'), '');
      } finally {
        mutable.run = original;
      }
    },
  ],
]);
