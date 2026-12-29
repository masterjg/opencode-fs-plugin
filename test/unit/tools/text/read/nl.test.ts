import { expect, it } from 'vitest';
import { LineFormatter as NlLineFormatter } from '@/tools/text/read/nl/line-formatter.js';
import { NlTool } from '@/tools/text/read/nl-tool.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';

const THREE_LINES = 3;

const TWO_LINES = 2;

const ONE_LINE = 1;

const DEFAULT_LINE = '     1\ta\n       \n     2\tb';

it('exposes nl tool metadata and schema', (): void => {
  const tool = new NlTool();
  expect(tool.name).toBe('nl');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe('source');
  expect(tool.description).toBe('Number lines of files or stdin (`-ba`, `-v`, `-w`, `-s`).');
  expect(tool.schema).toBeDefined();
});

it('formats numbered and unnumbered nl rows with custom and default options', (): void => {
  const formatter = new NlLineFormatter();
  expect(formatter.format(
    { newline: true, text: 'a' },
    ONE_LINE,
    {},
    true,
  )).toBe('     1\ta\n');
  expect(formatter.format(
    { newline: false, text: 'x' },
    ONE_LINE,
    { separator: ':', width: TWO_LINES },
    false,
  )).toBe('   x');
  expect(formatter.shouldNumber({ newline: false, text: '' }, true)).toBe(true);
  expect(formatter.shouldNumber({ newline: false, text: 'a' }, false)).toBe(true);
  expect(formatter.shouldNumber({ newline: false, text: '' }, false)).toBe(false);
});

it('numbers nl files with default layout', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('lines.txt', 'a\n\nb');
    const result = await textToolSupport.invoke(new NlTool(), fixture, {
      paths: ['lines.txt'],
    });
    expect(textToolSupport.text(result)).toBe(DEFAULT_LINE);
    expect(result.metadata).toEqual({ lines: THREE_LINES });
  });
});

it('numbers blank nl stdin lines with custom width, start, and separator', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const result = await textToolSupport.invoke(
      new NlTool(),
      fixture,
      {
        all: true,
        separator: ':',
        start: THREE_LINES,
        width: TWO_LINES,
      },
      { stdin: textToolSupport.stdin(fixture, 'x\n\n') },
    );
    expect(textToolSupport.text(result)).toBe(' 3:x\n 4:\n');
    expect(result.metadata).toEqual({ lines: TWO_LINES });
  });
});

it('rejects nl without files or stdin', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await expect(textToolSupport.invoke(
      new NlTool(),
      fixture,
      {},
    ))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
