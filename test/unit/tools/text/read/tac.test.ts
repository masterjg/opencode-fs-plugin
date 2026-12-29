import { expect, it } from 'vitest';
import { TacTool } from '@/tools/text/read/tac-tool.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const TWO_LINES = 2;

it('exposes tac tool metadata and schema', (): void => {
  toolMetadataSupport.assert(
    new TacTool(),
    'tac',
    false,
    'source',
    'Print files or stdin with the line order reversed.',
  );
});

it('reverses tac file lines in block form', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('lines.txt', 'a\nb\n');
    const reversed = await textToolSupport.invoke(new TacTool(), fixture, {
      paths: ['lines.txt'],
    });
    expect(reversed.metadata).toEqual({ lines: TWO_LINES });
    expect(textToolSupport.text(reversed)).toBe('b\na\n');
  });
});

it('reverses tac stdin lines without a trailing newline', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const reversed = await textToolSupport.invoke(new TacTool(), fixture, {}, {
      stdin: textToolSupport.stdin(fixture, 'a\nb'),
    });
    expect(textToolSupport.text(reversed)).toBe('b\na\n');
    expect(reversed.metadata).toEqual({ lines: TWO_LINES });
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
