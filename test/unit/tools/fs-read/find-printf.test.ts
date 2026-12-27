import * as path from 'node:path';
import { expect, it } from 'vitest';
import { BuildFindPatterns } from '@/tools/find/build-find-patterns.js';
import { errorSupport } from '@support/error-support.js';
import type { FindMatchView } from '@/tools/find/find-match-view.js';
import { findSupport } from '@support/tools/fs-read/find-support.js';
import { FormatFindPrintf } from '@/tools/find/format-find-printf.js';
import { MatchFindType } from '@/tools/find/match-find-type.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Stats } from 'node:fs';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const FILE_MODE = 0o644;
const PASSWD_USER = 'tester';
const PASSWD_GROUP = 'testers';
const USER_ID = process.getuid?.() ?? ZERO;
const GROUP_ID = process.getgid?.() ?? ZERO;
const PASSWD_TEXT = `${PASSWD_USER}:x:${String(USER_ID)}:${String(GROUP_ID)}::/home/tester:/bin/sh\n`;
const GROUP_TEXT = `${PASSWD_GROUP}:x:${String(GROUP_ID)}:\n`;

/** Builds a match view for printf formatting tests. */
const makeView = function makeView(
  stats: Stats,
  display: string,
  full: string,
  root: string,
): FindMatchView {
  return {
    depth: ONE,
    display,
    full,
    input: {},
    patterns: new BuildFindPatterns().build({}),
    root,
    stats,
  };
};

/** Provides passwd and group files for owner directive tests. */
const ownerReadFile = async (target: string): Promise<string> => {
  if (target === '/etc/passwd') {
    return await Promise.resolve(PASSWD_TEXT);
  }
  if (target === '/etc/group') {
    return await Promise.resolve(GROUP_TEXT);
  }
  throw new Error(`unexpected read: ${target}`);
};

it('formats path directives, escapes, unknown directives, and time fields', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree');
    const full = await fixture.write('tree/alpha.txt', 'alpha');
    await fixture.chmod('tree/alpha.txt', FILE_MODE);
    const stats = await fixture.lstat('tree/alpha.txt');
    const format = new FormatFindPrintf(fixture.runtime);
    const view = makeView(stats, 'tree/alpha.txt', full, path.join(fixture.root, 'tree'));
    expect(await format.format(view, '%p|%f|%h|%P|%d|%y|%Y|%l'))
      .toBe('tree/alpha.txt|alpha.txt|tree|alpha.txt|1|f|regular file|');
    expect(await format.format(view, '\\tA\\0B\\\\C\\q|%%|%Q|%'))
      .toBe('\tA\0B\\C\\q|%|%Q|%');
    expect(await format.format(view, '\\')).toBe('\\');
    const iso = [stats.atime, stats.ctime, stats.mtime].map((date): string => date.toISOString());
    const epochs = [stats.atimeMs, stats.ctimeMs, stats.mtimeMs].map(
      (value: number): string => String(Math.floor(value / THOUSAND)),
    );
    expect(await format.format(view, '%A|%C|%T|%a|%c|%t|%A@|%C@|%T@'))
      .toBe([...iso, ...iso, ...epochs].join('|'));
  });
});

it('formats stat, owner, and filesystem directives', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree');
    const full = await fixture.write('tree/alpha.txt', 'alpha');
    await fixture.chmod('tree/alpha.txt', FILE_MODE);
    const stats = await fixture.lstat('tree/alpha.txt');
    const format = new FormatFindPrintf(fixture.runtime);
    const fstype = await new MatchFindType(fixture.runtime).filesystemType(
      full,
      new Map<string, string>(),
      stats.dev,
    );
    const view = makeView(stats, full, full, path.dirname(full));
    const output = await format.format(view, '%s|%m|%M|%u|%U|%g|%G|%i|%n|%b|%k|%D|%F');
    const expected = [
      String(stats.size), '644', '-rw-r--r--', String(stats.uid), PASSWD_USER,
      String(stats.gid), PASSWD_GROUP, String(stats.ino), String(stats.nlink),
      String(stats.blocks), String(Math.ceil(stats.blocks / TWO)), String(stats.dev), fstype,
    ].join('|');
    expect(output).toBe(expected);
  }, { runtimeOverrides: { readFile: ownerReadFile } });
});

it('formats symlink targets with %l', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.link('link', 'alpha.txt');
    const full = path.join(fixture.root, 'link');
    const stats = await fixture.lstat('link');
    const format = new FormatFindPrintf(fixture.runtime);
    const view = makeView(stats, 'link', full, fixture.root);
    expect(await format.format(view, '%l|%y|%Y')).toBe('alpha.txt|l|symbolic link');
  });
});

it('tolerates readlink failures for %l', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.link('link', 'alpha.txt');
    const full = path.join(fixture.root, 'link');
    const stats = await fixture.lstat('link');
    const format = new FormatFindPrintf(fixture.runtime);
    const view = makeView(stats, 'link', full, fixture.root);
    expect(await format.format(view, '%l')).toBe('');
  }, { runtimeOverrides: { readlink: errorSupport.failingFs('EACCES', 'readlink denied') } });
});
