import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  magic0,
  magic0o040755,
  magic0x30,
  magic0x45,
  magic0x53,
  magic0x61,
  magic1,
  magic1024,
  magic11,
  magic110,
  magic14,
  magic16,
  magic2,
  magic2000,
  magic30000,
  magic6,
  magic677,
  magic7,
  magic8,
} from '../magic-numbers.js';
import { arTool } from '../../src/tools/ar.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { runGated } from '../gated.js';
import { splitTool } from '../../src/tools/split.js';

type CpioCheck = Readonly<{
  archive: string;
  content: string;
  listText: string;
  member: string;
}>;

const checkCpio = async (
  { root, sb }: DeepReadonly<Pick<support.Fixture, 'root' | 'sb'>>,
  check: CpioCheck,
): Promise<void> => {
  const list = await runGated(
    cpioTool,
    { archive: check.archive, mode: 'list' },
    sb,
  );
  expect(list.error).toBeUndefined();
  expect(list.result?.stdout.toString()).toBe(check.listText);
  await support.run(
    cpioTool,
    {
      archive: check.archive,
      directory: 'out',
      mode: 'extract',
    },
    sb,
  );
  await support.file(path.join(root, `out/${check.member}`), check.content);
};

support.defineArchiveTests([
  [
    'archive decoder hardening',
    'rejects an ar member size that would not advance the offset',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      const headers: readonly (readonly [string, string])[] = [
        ['negative.a', support.arHeader('a', '-60')],
        ['blank-size.a', support.arHeader('a', '')],
        ['bad-mode.a', support.arHeader(
          'a',
          '0',
          { mode: '99999999' },
        )],
      ];
      await eachSequential(headers, async ([archive, header]): Promise<void> => {
        await support.writeArchive(
          root,
          archive,
          Buffer.from(['!<arch>\n', header].join(''), 'ascii'),
        );
        await support.run(
          arTool,
          { archive, mode: 'list' },
          sb,
          'archive',
        );
      });
    },
    magic2000,
  ],
  [
    'archive decoder hardening',
    'reads a GNU-compatible hexadecimal newc fixture and rejects invalid fields',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      await support.writeArchive(
        root,
        'gnu.cpio',
        support.GNU_HEX_CPIO,
      );
      await checkCpio(
        { root, sb },
        {
          archive: 'gnu.cpio',
          content: 'hi\n',
          listText: 'hello.txt\n',
          member: 'hello.txt',
        },
      );
      await support.cpioRejected(
        root,
        sb,
        'bad-field.cpio',
        support.patched(
          support.GNU_HEX_CPIO,
          magic14,
          'zzzzzzzz',
        ),
      );
      const patches: readonly (readonly [
        string,
        number,
        string,
      ])[] = [
        [
          'bad-mode.cpio',
          magic14,
          '00000001',
        ],
        [
          'zero-mode.cpio',
          magic14,
          '00000000',
        ],
        [
          'bad-size.cpio',
          magic6 + (magic6 * magic8),
          'ffffffff',
        ],
        [
          'bad-name-size.cpio',
          magic6 + (magic11 * magic8),
          '00000000',
        ],
      ];
      await eachSequential(patches, async ([
        name,
        offset,
        value,
      ]): Promise<void> => {
        await support.cpioRejected(
          root,
          sb,
          name,
          support.patched(
            support.GNU_HEX_CPIO,
            offset,
            value,
          ),
        );
      });
      await support.cpioRejected(
        root,
        sb,
        'unpadded.cpio',
        support.newcEntry('file', Buffer.from('abc')).subarray(magic0, -magic1),
      );
      await support.cpioRejected(
        root,
        sb,
        'trailing-junk.cpio',
        Buffer.concat([Buffer.from(support.GNU_HEX_CPIO), Buffer.from('x')]),
      );
      const zeroed: Buffer = support.patched(
        Buffer.alloc(magic110, magic0x30),
        magic0,
        '070701',
      );
      await support.cpioRejected(
        root,
        sb,
        'empty-bad-name.cpio',
        zeroed,
      );
      await support.cpioRejected(
        root,
        sb,
        'empty-hex-name.cpio',
        support.patched(
          zeroed,
          magic6 + (magic11 * magic8),
          'ffffffff',
        ),
      );
    },
  ],
  [
    'archive decoder hardening',
    'reads static legacy-octal old-padding newc archives, including an empty archive',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      await support.writeArchive(
        root,
        'legacy.cpio',
        support.LEGACY_OCTAL_CPIO,
      );
      await checkCpio(
        { root, sb },
        {
          archive: 'legacy.cpio',
          content: 'old\n',
          listText: 'legacy.txt\n',
          member: 'legacy.txt',
        },
      );
      await support.writeArchive(
        root,
        'empty-legacy.cpio',
        support.LEGACY_EMPTY_CPIO,
      );
      const empty = await runGated(
        cpioTool,
        { archive: 'empty-legacy.cpio', mode: 'list' },
        sb,
      );
      expect(empty.error).toBeUndefined();
      expect(empty.result?.stdout.toString()).toBe('\n');
      expect(empty.result?.metadata).toMatchObject({ members: magic0 });
    },
  ],
  [
    'archive decoder hardening',
    'maps a directory member creation failure to an archive error',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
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
      await fs.mkdir(path.join(root, 'out'));
      await fs.writeFile(path.join(root, 'out/dir'), 'blocker');
      await support.run(
        cpioTool,
        {
          archive: 'dir.cpio',
          directory: 'out',
          mode: 'extract',
        },
        sb,
        'exists',
      );
    },
  ],
  [
    'archive decoder hardening',
    'round-trips a member larger than 16 MiB through hexadecimal newc fields',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      const size: number = (magic16 * magic1024 * magic1024) + magic1;
      const data: Buffer = Buffer.alloc(size, magic0x61);
      data[magic0] = magic0x53;
      data[size - magic1] = magic0x45;
      await fs.writeFile(path.join(root, 'big'), data);
      await support.run(
        cpioTool,
        {
          archive: 'big.cpio',
          mode: 'create',
          paths: ['big'],
        },
        sb,
      );
      const header: Buffer = (await fs.readFile(path.join(root, 'big.cpio'))).subarray(magic0, magic110);
      expect(header.subarray(magic6 + (magic6 * magic8), magic6 + (magic7 * magic8)).toString('ascii')).toBe(
        size.toString(magic16).padStart(magic8, '0'),
      );
      await support.run(
        cpioTool,
        {
          archive: 'big.cpio',
          directory: 'out',
          mode: 'extract',
        },
        sb,
      );
      const roundTrip: Buffer = await fs.readFile(path.join(root, 'out/big'));
      expect(roundTrip.length).toBe(size);
      expect(roundTrip[magic0]).toBe(magic0x53);
      expect(roundTrip[size - magic1]).toBe(magic0x45);
    },
    magic30000,
  ],
  [
    'archive decoder hardening',
    'rejects alphabetic and numeric suffix overflow before writing any chunk',
    async ({ root, sb }: DeepReadonly<support.Fixture>): Promise<void> => {
      await fs.writeFile(path.join(root, 'data'), 'x'.repeat(magic677));
      await support.run(
        splitTool,
        {
          bytes: magic1,
          input: 'data',
          prefix: 's',
          suffixLength: magic2,
        },
        sb,
        'invalid',
      );
      expect((await fs.readdir(root)).filter((name: string): boolean => name.startsWith('s'))).toEqual([]);
      await fs.writeFile(path.join(root, 'small'), 'x'.repeat(magic11));
      await support.run(
        splitTool,
        {
          bytes: magic1,
          input: 'small',
          numeric: true,
          prefix: 'n',
          suffixLength: magic1,
        },
        sb,
        'invalid',
      );
      expect((await fs.readdir(root)).filter((name: string): boolean => name.startsWith('n'))).toEqual([]);
      const numeric = await support.run(
        splitTool,
        {
          bytes: magic2,
          input: 'small',
          numeric: true,
          prefix: 'm',
          suffixLength: magic1,
        },
        sb,
      );
      expect(numeric.result?.metadata.chunks).toBe(magic6);
      const names: string[] = (await fs.readdir(root)).filter((name: string): boolean => name.startsWith('m')).sort();
      expect(names).toHaveLength(magic6);
      expect(names[magic0]).toBe('m0');
      expect(names).toContain('m5');
    },
    magic30000,
  ],
]);
