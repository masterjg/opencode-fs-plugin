import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { FilesystemTypeNameResolver } from '@/core/fs/paths/metadata/filesystem-type-name-resolver.js';
import { IntegerBitwiseOperations } from '@/core/support/integer-bitwise-operations.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NodeStatTypeNameResolver } from '@/core/fs/paths/metadata/node-stat-type-name-resolver.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import {
  FilesystemFormatter as StatFilesystemFormatter,
} from '@/tools/filesystem/inspect/stat/filesystem-formatter.js';
import { FormatParser as StatFormatParser } from '@/tools/filesystem/inspect/stat/format-parser.js';
import { Formatter as StatFormatter } from '@/tools/filesystem/inspect/stat/formatter.js';
import { StatModeStringFormatter } from '@/core/fs/paths/metadata/stat-mode-string-formatter.js';
import { MountPointResolver as StatMountPointResolver } from '@/tools/filesystem/inspect/stat/mount-point-resolver.js';
import { statSupport } from '@support/tools/filesystem/stat-support.js';
import { TokenBuilder as StatTokenBuilder } from '@/tools/filesystem/inspect/stat/token-builder.js';
import { TimeUnits } from '@/core/support/time-units.js';
import { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

const BIRTH_DATE = new Date('2024-01-02T03:04:05.000Z');
const AVAILABLE_BLOCKS = 3;
const FREE_BLOCKS = 4;
const TOTAL_BLOCKS = 10;
const BLOCK_SIZE = 4096;
const FREE_FILES = 6;
const TOTAL_FILES = 8;
const EXT4_MAGIC = 0xef53;
const UNKNOWN_MAGIC = 0x1234;
const DEVICE_NUMBER = 18;
const MOUNTINFO = [
  '1 0 8:1 / / rw - ext4 /dev/sda1 rw',
  '3 2 8:3 / /mnt/data rw - ext4 /dev/sda3 rw',
  '2 1 8:2 / /mnt rw - ext4 /dev/sda2 rw',
  '4 3 8:4 / /mnt/data/escaped\\040dir rw - ext4 /dev/sda4 rw',
  'short',
  '',
].join('\n');

/** Builds a stat token builder backed by a test runtime. */
const makeBuilder = function makeBuilder(runtime: Ro<Runtime>): StatTokenBuilder {
  const numbers = new NumericStatConverter();
  const codec = new PosixFileModeCodec(runtime);
  return new StatTokenBuilder(
    new IntegerBitwiseOperations(),
    new StatModeStringFormatter(codec, numbers),
    numbers,
    new NodeStatTypeNameResolver(),
  );
};

it('renders stat format escapes, tokens, and malformed markers', (): void => {
  const groups = new NamedRegexGroups();
  const parser = new StatFormatParser(new UnicodeTextUtilities(groups), groups);
  const values: ReadonlyMap<string, string> = new Map<string, string>([
    ['n', 'file'],
    ['s', '5'],
  ]);
  expect(parser.render('', values)).toBe('');
  expect(parser.render('x\\ty\\\\z', values)).toBe('x\ty\\z');
  expect(parser.render('\\n\\q', values)).toBe('\n\\q');
  expect(parser.render('abc\\', values)).toBe('abc\\');
  expect(parser.render('%n-%s', values)).toBe('file-5');
  expect(parser.render('a%', values)).toBe('a%');
  expect(parser.render('%%|%q', values)).toBe('%|%q');
  expect(parser.render('a%nb%q', values)).toBe('afileb%q');
});

it('builds stat tokens with a zero birth time and no link', async (): Promise<void> => {
  await withTestRuntime((runtime): void => {
    const builder = makeBuilder(runtime);
    const plain = builder.build(
      statSupport.view('entry', statSupport.stats()),
      'alice',
      'staff',
      '/mnt',
    );
    expect(plain.get('w')).toBe('-');
    expect(plain.get('N')).toBe("'entry'");
    expect(plain.get('U')).toBe('alice');
    expect(plain.get('G')).toBe('staff');
    expect(plain.get('m')).toBe('/mnt');
    expect(plain.get('a')).toBe('644');
    expect(plain.get('A')).toBe('-rw-r--r--');
    expect(plain.get('t')).toBe('0');
    const withDevice = builder.build(
      statSupport.view('entry', statSupport.stats({ dev: DEVICE_NUMBER })),
      'alice',
      'staff',
      '/mnt',
    );
    expect(withDevice.get('d')).toBe('18');
    expect(withDevice.get('D')).toBe('12');
  });
});

it('builds stat tokens with a birth time and link target', async (): Promise<void> => {
  await withTestRuntime((runtime): void => {
    const builder = makeBuilder(runtime);
    const linked = builder.build(
      statSupport.view('entry', statSupport.stats({
        birthtime: BIRTH_DATE,
        birthtimeMs: TimeUnits.millisecondsPerSecond,
      }), {}, 'target'),
      'alice',
      'staff',
      '/mnt',
    );
    expect(linked.get('w')).toBe(BIRTH_DATE.toISOString());
    expect(linked.get('W')).toBe('1');
    expect(linked.get('N')).toBe("'entry' -> 'target'");
  });
});

it('formats default status with zero, nonzero, linked, and plain birth fields', async (): Promise<void> => {
  await statSupport.withFixture(async (fixture): Promise<void> => {
    const formatter = new StatFormatter(fixture.runtime, new StatMountPointResolver());
    const zeroBirth = await formatter.formatEntry(statSupport.view(
      'alpha',
      statSupport.stats(),
      {},
      'target',
    ));
    expect(zeroBirth).toContain("  File: 'alpha' -> 'target'");
    expect(zeroBirth).toContain(' Birth: -');
    const dated = await formatter.formatEntry(statSupport.view('alpha', statSupport.stats({
      birthtime: BIRTH_DATE,
      birthtimeMs: TimeUnits.millisecondsPerSecond,
    })));
    expect(dated).toContain(` Birth: ${BIRTH_DATE.toISOString()}`);
    expect(dated).toContain("  File: 'alpha'");
  });
});

it('resolves known and unknown filesystem magic values', (): void => {
  const resolver = new FilesystemTypeNameResolver();
  expect(resolver.resolve(BigInt(EXT4_MAGIC))).toBe('ext4');
  expect(resolver.resolve(UNKNOWN_MAGIC)).toBe('0x1234');
});

it('formats filesystem type names and -f tokens', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const overridden = runtimeOverrideSupport.overrideRuntime(runtime, {
      statfs: async (): Promise<unknown> => await Promise.resolve({
        bavail: AVAILABLE_BLOCKS,
        bfree: FREE_BLOCKS,
        blocks: TOTAL_BLOCKS,
        bsize: BLOCK_SIZE,
        ffree: FREE_FILES,
        files: TOTAL_FILES,
        frsize: BLOCK_SIZE,
        type: EXT4_MAGIC,
      }),
    });
    const formatter = new StatFilesystemFormatter();
    const plain = await formatter.format(
      overridden,
      'alpha',
      '/work/alpha',
      {},
    );
    expect(plain).toContain('Type: ext4');
    expect(plain).toContain('Available: 3');
    const formatted = await formatter.format(overridden, 'alpha', '/work/alpha', {
      format: '%n|%T|%t|%a|%c',
    });
    expect(formatted).toBe('alpha|ext4|ef53|3|8');
  });
});

it('resolves the longest mount point and caches mountinfo reads', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const resolver = new StatMountPointResolver();
    const overridden = runtimeOverrideSupport.overrideRuntime(runtime, {
      readFile: async (): Promise<string> => await Promise.resolve(MOUNTINFO),
    });
    expect(await resolver.resolve(overridden, '/mnt/data/file')).toBe('/mnt/data');
    expect(await resolver.resolve(overridden, '/mnt/data')).toBe('/mnt/data');
    expect(await resolver.resolve(overridden, '/mnt/data/escaped dir/x'))
      .toBe('/mnt/data/escaped dir');
    expect(await resolver.resolve(overridden, '/mnt/datax')).toBe('/mnt');
    expect(await resolver.resolve(overridden, '/mnt')).toBe('/mnt');
    expect(await resolver.resolve(overridden, '/unmatched')).toBe('/');
  });
});

it('falls back to the root when mountinfo reading fails', async (): Promise<void> => {
  await withTestRuntime(async (runtime): Promise<void> => {
    const overridden = runtimeOverrideSupport.overrideRuntime(runtime, {
      readFile: errorSupport.failingFs('EACCES', 'denied'),
    });
    expect(await new StatMountPointResolver().resolve(overridden, '/mnt/data')).toBe('/');
  });
});
