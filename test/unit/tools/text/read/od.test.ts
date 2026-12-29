import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { FormatOdDump } from '@/tools/text/read/od/format-od-dump.js';
import { OdTool } from '@/tools/text/read/od-tool.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const BYTE_A = 0x41;
const BYTE_LOW = 0x01;
const BYTE_DEL = 0x7f;
const BYTE_B = 0x42;

it('formats od rows with padding, offsets, and printable ASCII', (): void => {
  const dumper = new FormatOdDump();
  const lines = dumper.format(
    Buffer.from([
      BYTE_A,
      BYTE_LOW,
      BYTE_DEL,
      BYTE_B,
    ]),
    Digits.zero,
    Digits.two,
  );
  expect(lines).toEqual([
    '00000000: 4101   A.',
    '00000002: 7f42   .B',
  ]);
  expect(dumper.format(
    Buffer.from('B'),
    Digits.zero,
    Digits.two,
  )).toEqual(['00000000: 42     B']);
  expect(dumper.format(
    Buffer.alloc(Digits.zero),
    Digits.zero,
    Digits.two,
  )).toEqual([]);
});

it('dumps stdin with default width and offset', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const piped = await textToolSupport.run(
      new OdTool(),
      ctx,
      {},
      textToolSupport.stdin('AB'),
    );
    expect(textToolSupport.text(piped)).toMatch(/^00000000: 4142 +AB\n$/u);
    expect(piped.metadata).toEqual({ bytes: Digits.two });
  });
});

it('dumps files with offsets, lengths, and clamped slices', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('data.bin', 'ABCDE');
    const tool = new OdTool();
    const sliced = await textToolSupport.run(tool, ctx, {
      length: Digits.two,
      offset: Digits.one,
      paths: ['data.bin'],
      width: Digits.two,
    });
    expect(textToolSupport.text(sliced)).toBe('00000001: 4243   BC\n');
    expect(sliced.metadata).toEqual({ bytes: Digits.two });
    const clamped = await textToolSupport.run(tool, ctx, {
      length: Digits.two + Digits.two,
      offset: Digits.two + Digits.one,
      paths: ['data.bin'],
    });
    expect(textToolSupport.text(clamped)).toMatch(/^00000003: 4445 +DE\n$/u);
  });
});

it('exposes od tool metadata', (): void => {
  toolMetadataSupport.assert(
    new OdTool(),
    'od',
    false,
    'source',
  );
});
