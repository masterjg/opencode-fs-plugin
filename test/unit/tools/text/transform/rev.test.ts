import { expect, it } from 'vitest';
import { RevTool } from '@/tools/text/transform/rev-tool.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';

const TWO_LINES = 2;

it('exposes rev tool metadata and schema', (): void => {
  const tool = new RevTool();
  expect(tool.name).toBe('rev');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe('source');
  expect(tool.description).toBe('Reverse the characters of every line from files or stdin.');
  expect(tool.schema).toBeDefined();
});

it('reverses rev file lines including Unicode code points', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('lines.txt', 'ab\n😀x');
    const result = await textToolSupport.invoke(new RevTool(), fixture, {
      paths: ['lines.txt'],
    });
    expect(textToolSupport.text(result)).toBe('ba\nx😀');
    expect(result.metadata).toEqual({ lines: TWO_LINES });
  });
});

it('reverses rev stdin lines and keeps the newline marker', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const result = await textToolSupport.invoke(new RevTool(), fixture, {}, {
      stdin: textToolSupport.stdin(fixture, 'abc\ndef\n'),
    });
    expect(textToolSupport.text(result)).toBe('cba\nfed\n');
    expect(result.metadata).toEqual({ lines: TWO_LINES });
  });
});

it('rejects rev without files or stdin', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await expect(textToolSupport.invoke(
      new RevTool(),
      fixture,
      {},
    ))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
