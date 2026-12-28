import * as path from 'node:path';
import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { findPrintfSupport } from '@support/tools/fs-read/find-printf-support.js';
import { MatchFindType } from '@/tools/find/match-find-type.js';

it('formats path directives, escapes, unknown directives, and time fields', async (): Promise<void> => {
  await findPrintfSupport.withAlpha(async ({
    format,
    full,
    root,
    stats,
  }): Promise<void> => {
    const item = findPrintfSupport.view(
      stats,
      'tree/alpha.txt',
      full,
      path.join(root, 'tree'),
    );
    expect(await format.format(item, '%p|%f|%h|%P|%d|%y|%Y|%l'))
      .toBe('tree/alpha.txt|alpha.txt|tree|alpha.txt|1|f|regular file|');
    expect(await format.format(item, '\\tA\\0B\\\\C\\q|%%|%Q|%'))
      .toBe('\tA\0B\\C\\q|%|%Q|%');
    expect(await format.format(item, '\\')).toBe('\\');
    expect(await format.format(item, '%A|%C|%T|%a|%c|%t|%A@|%C@|%T@'))
      .toBe(findPrintfSupport.timeValues(stats));
  });
});

it('formats stat, owner, and filesystem directives', async (): Promise<void> => {
  await findPrintfSupport.withAlpha(async ({
    format,
    full,
    runtime,
    stats,
  }): Promise<void> => {
    const fstype = await new MatchFindType(runtime).filesystemType(
      full,
      new Map<string, string>(),
      stats.dev,
    );
    const item = findPrintfSupport.view(
      stats,
      full,
      full,
      path.dirname(full),
    );
    expect(await format.format(item, '%s|%m|%M|%u|%U|%g|%G|%i|%n|%b|%k|%D|%F'))
      .toBe(findPrintfSupport.statValues(stats, fstype));
  }, { runtimeOverrides: { readFile: findPrintfSupport.ownerReadFile } });
});

it('formats symlink targets with %l and tolerates readlink failures', async (): Promise<void> => {
  await findPrintfSupport.withLink(async (context): Promise<void> => {
    const item = findPrintfSupport.view(
      context.stats,
      'link',
      context.full,
      context.root,
    );
    expect(await context.format.format(item, '%l|%y|%Y')).toBe('alpha.txt|l|symbolic link');
  });
  await findPrintfSupport.withLink(async (linkContext): Promise<void> => {
    const item = findPrintfSupport.view(
      linkContext.stats,
      'link',
      linkContext.full,
      linkContext.root,
    );
    expect(await linkContext.format.format(item, '%l')).toBe('');
  }, { runtimeOverrides: { readlink: errorSupport.failingFs('EACCES', 'readlink denied') } });
});
