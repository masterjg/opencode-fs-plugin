import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { statSupport } from '@support/tools/filesystem/stat-support.js';
import { StatTool } from '@/tools/filesystem/inspect/stat-tool.js';

const FIELD_COUNT = 15;

it('exposes stat metadata and schema', (): void => {
  const tool: StatTool = new StatTool();
  expect(tool.name).toBe('stat');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe(false);
  expect(tool.description).toContain('file or filesystem status');
  expect(tool.schema).toMatchObject({ type: 'object' });
});

it('prints default file status and asserts permission entries', async (): Promise<void> => {
  await statSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'hello');
    const tool = new StatTool();
    const result = await fixture.run(tool, { paths: ['alpha'] });
    const text = statSupport.text(result);
    expect(result.metadata).toEqual({ paths: ['alpha'] });
    expect(text).toContain("  File: 'alpha'");
    expect(text).toContain('Size: 5');
    expect(text).toContain('regular file');
    expect(text).toContain('Access: (');
    expect(text).toContain(' Birth: ');
    expect(fixture.permission.requests).toHaveLength(CollectionSizes.single);
    expect(statSupport.text(await fixture.run(tool, { path: 'alpha' }))).toContain('alpha');
  });
});

it('expands printf tokens and symlink names', async (): Promise<void> => {
  await statSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.link('link', 'alpha');
    await fixture.write('alpha', 'hello');
    const tool = new StatTool();
    const format = '%n|%s|%F|%a|%A|%f|%u|%U|%g|%G|%d|%i|%h|%b|%B|%o|%m|%r|%x|%X|%y|%Y|%z|%Z|%t|%T|%C|%L|%%|%q';
    const formatted = statSupport.text(await fixture.run(tool, {
      format,
      paths: ['alpha'],
    }));
    expect(formatted).toContain('alpha|5|regular file|');
    expect(formatted).toContain('|?|');
    expect(formatted).toContain(`${fixture.sandbox.root}/alpha`);
    expect(formatted).toContain('%q');
  });
});

it('concatenates multi-path formats verbatim', async (): Promise<void> => {
  await statSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('beta', 'hello');
    await fixture.link('blink', 'beta');
    const statTool = new StatTool();
    const names = await fixture.run(statTool, {
      format: '%N',
      paths: ['beta', 'blink'],
    });
    expect(statSupport.text(names)).toBe("'beta''blink' -> 'beta'");
    const multiline = await fixture.run(statTool, {
      format: '%s\n',
      paths: ['beta', 'blink'],
    });
    expect(statSupport.text(multiline)).toBe('5\n4\n');
    const compact = await fixture.run(statTool, {
      format: '%s',
      paths: ['beta', 'blink'],
    });
    expect(statSupport.text(compact)).toBe('54');
  });
});

it('prints terse rows and filesystem status', async (): Promise<void> => {
  await statSupport.withFixture(async (fixture): Promise<void> => {
    const tool = new StatTool();
    await fixture.write('alpha', 'hello');
    const terse = statSupport.text(await fixture.run(tool, { paths: ['alpha'], terse: true }));
    const fields = terse.trim().split(' ');
    expect(fields.at(SequenceIndexes.first)).toBe('alpha');
    expect(fields).toHaveLength(FIELD_COUNT);
    const filesystem = statSupport.text(await fixture.run(tool, {
      filesystem: true,
      paths: ['alpha'],
    }));
    expect(filesystem).toContain('File: "alpha"');
    expect(filesystem).toContain('Block size:');
    expect(filesystem).toContain('Inodes: Total:');
    expect(filesystem).toContain('Type: ');
    const formattedFs = await fixture.run(tool, {
      filesystem: true,
      format: '%n|%T|%t',
      paths: ['alpha'],
    });
    expect(statSupport.text(formattedFs)).toContain('alpha|');
  });
});

it('follows symlinks only when requested', async (): Promise<void> => {
  await statSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'hello');
    await fixture.link('link', 'alpha');
    const tool = new StatTool();
    const plain = statSupport.text(await fixture.run(tool, { paths: ['link'] }));
    expect(plain).toContain("'link' -> 'alpha'");
    const followed = statSupport.text(await fixture.run(tool, {
      follow: true,
      paths: ['link'],
    }));
    expect(followed).not.toContain('->');
    expect(followed).toContain('regular file');
  });
});

it('rejects missing stat paths', async (): Promise<void> => {
  await statSupport.withFixture(async (fixture): Promise<void> => {
    await expect(fixture.run(new StatTool(), {})).rejects.toMatchObject({ code: 'invalid' });
    await expect(fixture.run(new StatTool(), { paths: [] })).rejects.toMatchObject({ code: 'invalid' });
  });
});
