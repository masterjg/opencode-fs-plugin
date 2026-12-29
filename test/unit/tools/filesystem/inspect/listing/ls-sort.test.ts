import { expect, it } from 'vitest';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import type { Input as LsInput } from '@/tools/filesystem/inspect/ls/input.js';
import { lsSupport } from '@support/tools/filesystem/ls-support.js';
import { LsTool } from '@/tools/filesystem/inspect/ls-tool.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const OLD_TIME = new Date('2020-01-01T00:00:00Z');
const NEW_TIME = new Date('2024-01-01T00:00:00Z');
const TEN_CHARS = '0123456789';

/** Splits ls output into lines. */
const orderOf = function orderOf(text: string): string[] {
  return text.split('\n');
};

it('sorts by name, reverse order, directory grouping, and unsorted mode', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('adir', 'a');
    await fixture.write('beta', 'b');
    await fixture.mkdir('zdir');
    const tool = new LsTool();
    const named = await fixture.run(tool, { paths: ['.'], sortBy: 'name' });
    expect(orderOf(lsSupport.text(named)).at(ZERO)).toBe('adir');
    const reversed = await fixture.run(tool, {
      paths: ['.'],
      reverse: true,
      sortBy: 'name',
    });
    expect(orderOf(lsSupport.text(reversed)).at(ZERO)).toBe('zdir');
    const grouped = await fixture.run(tool, { groupDirectoriesFirst: true, paths: ['.'] });
    expect(orderOf(lsSupport.text(grouped)).at(ZERO)).toBe('zdir');
    const unsorted = await fixture.run(tool, { paths: ['.'], sortBy: 'none' });
    expect(orderOf(lsSupport.text(unsorted))).toHaveLength(THREE);
  });
});

it('sorts by entry size and modification time', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('big', TEN_CHARS);
    await fixture.write('small', 'x');
    await fixture.write('old', 'old');
    await fixture.write('new', 'new');
    await fixture.utimes('old', OLD_TIME);
    await fixture.utimes('new', NEW_TIME);
    const tool = new LsTool();
    const sized = orderOf(lsSupport.text(await fixture.run(tool, { paths: ['.'], sortBy: 'size' })));
    expect(sized.indexOf('small')).toBeLessThan(sized.indexOf('big'));
    const timed = orderOf(lsSupport.text(await fixture.run(tool, { paths: ['.'], sortBy: 'time' })));
    expect(timed.indexOf('old')).toBeLessThan(timed.indexOf('new'));
  });
});

it('sorts by extension including ties and unsorted keys', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('ext/a.log', 'a');
    await fixture.write('ext/b.txt', 'b');
    await fixture.write('ext/c.log', 'c');
    const tool = new LsTool();
    const sorted = await fixture.run(tool, {
      extensionSort: true,
      paths: ['ext'],
      sortBy: 'name',
    });
    expect(orderOf(lsSupport.text(sorted))).toEqual([
      'a.log',
      'c.log',
      'b.txt',
    ]);
    const only = await fixture.run(tool, {
      extensionSort: true,
      paths: ['ext'],
      sortBy: 'none',
    });
    expect(orderOf(lsSupport.text(only))).toEqual([
      'a.log',
      'c.log',
      'b.txt',
    ]);
  });
});

it('sorts naturally with version order', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('ver/a', 'a');
    await fixture.write('ver/a1', 'b');
    await fixture.write('ver/v1.2', 'c');
    await fixture.write('ver/v1.10', 'd');
    const tool = new LsTool();
    const input: LsInput = {
      paths: ['ver'],
      sortBy: 'none',
      versionSort: true,
    };
    const lines = orderOf(lsSupport.text(await fixture.run(tool, input)));
    expect(lines.at(ZERO)).toBe('a');
    expect(lines.indexOf('v1.2')).toBeLessThan(lines.indexOf('v1.10'));
    expect(lines).toHaveLength(FOUR);
  });
});
