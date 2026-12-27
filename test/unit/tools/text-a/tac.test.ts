import { expect, it } from 'vitest';
import { TacTool } from '@/tools/tac-tool.js';
import { textToolSupport } from '@support/tools/text-a/text-tool-support.js';

const TWO_LINES = 2;

it('exposes tac tool metadata and schema', (): void => {
  const tool = new TacTool();
  expect(tool.name).toBe('tac');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe('source');
  expect(tool.description).toBe('Print files or stdin with the line order reversed.');
  expect(tool.schema).toBeDefined();
});

it('reverses tac file lines in block form', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('lines.txt', 'a\nb\n');
    const result = await textToolSupport.invoke(new TacTool(), fixture, {
      paths: ['lines.txt'],
    });
    expect(textToolSupport.text(result)).toBe('b\na\n');
    expect(result.metadata).toEqual({ lines: TWO_LINES });
  });
});

it('reverses tac stdin lines without a trailing newline', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const result = await textToolSupport.invoke(new TacTool(), fixture, {}, {
      stdin: textToolSupport.stdin(fixture, 'a\nb'),
    });
    expect(textToolSupport.text(result)).toBe('b\na\n');
    expect(result.metadata).toEqual({ lines: TWO_LINES });
  });
});

it('rejects tac without files or stdin', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await expect(textToolSupport.invoke(
      new TacTool(),
      fixture,
      {},
    ))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
