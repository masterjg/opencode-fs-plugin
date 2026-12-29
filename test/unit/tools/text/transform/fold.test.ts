import { expect, it } from 'vitest';
import { LineWrapper as FoldLineWrapper } from '@/tools/text/transform/fold/line-wrapper.js';
import { FoldTool } from '@/tools/text/transform/fold-tool.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';

const SINGLE_LINE_COUNT = 1;

const WIDTH_FOUR = 4;

const WIDTH_TEN = 10;

const WIDTH_THREE = 3;

const WRAPPED_LINE_COUNT = 2;

it('exposes fold tool metadata and schema', (): void => {
  const tool = new FoldTool();
  expect(tool.name).toBe('fold');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe('source');
  expect(tool.description).toBe('Wrap input lines at a fixed width, optionally at spaces (`-w`, `-s`).');
  expect(tool.schema).toBeDefined();
});

it('wraps fold lines with fixed widths', (): void => {
  const wrapper = new FoldLineWrapper();
  expect(wrapper.wrap(
    '',
    WIDTH_TEN,
    false,
  )).toEqual(['']);
  expect(wrapper.wrap(
    'abc',
    WIDTH_TEN,
    false,
  )).toEqual(['abc']);
  expect(wrapper.wrap(
    'abcdef',
    WIDTH_THREE,
    false,
  )).toEqual(['abc', 'def']);
});

it('wraps fold lines at spaces', (): void => {
  const wrapper = new FoldLineWrapper();

  const spaces = wrapper.wrap(
    'ab cd ef',
    WIDTH_FOUR,
    true,
  );
  expect(spaces).toEqual([
    'ab ',
    'cd ',
    'ef',
  ]);
  const leading = wrapper.wrap(
    'ab    c',
    WIDTH_THREE,
    true,
  );
  expect(leading).toEqual(['ab  ', 'c']);
  const prefix = wrapper.wrap(
    ' abcdef',
    WIDTH_THREE,
    true,
  );
  expect(prefix).toEqual([
    ' ab',
    'cde',
    'f',
  ]);
});

it('wraps fold files with default options', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('lines.txt', 'hello');
    const result = await textToolSupport.invoke(new FoldTool(), fixture, {
      paths: ['lines.txt'],
    });
    expect(textToolSupport.text(result)).toBe('hello\n');
    expect(result.metadata).toEqual({ lines: SINGLE_LINE_COUNT });
  });
});

it('wraps fold stdin at custom width and spaces', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const result = await textToolSupport.invoke(
      new FoldTool(),
      fixture,
      { spaces: true, width: WIDTH_THREE },
      { stdin: textToolSupport.stdin(fixture, 'ab cd') },
    );
    expect(textToolSupport.text(result)).toBe('ab \ncd\n');
    expect(result.metadata).toEqual({ lines: WRAPPED_LINE_COUNT });
  });
});

it('rejects fold without files or stdin', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await expect(textToolSupport.invoke(
      new FoldTool(),
      fixture,
      {},
    ))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
