import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FormatOdDump } from '@/tools/text/read/od/format-od-dump.js';
import { OdTool } from '@/tools/text/read/od-tool.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const BYTE_A = 0x41;

const BYTE_LOW = 0x01;

const BYTE_DEL = 0x7f;

const BYTE_B = 0x42;

const CLAMPED_SLICE_LENGTH = 4;

const CLAMPED_SLICE_OFFSET = 3;

const EXPECTED_DUMP_BYTE_COUNT = 2;

const ROW_BYTE_WIDTH = 2;

const SLICE_LENGTH = 2;

const SLICE_OFFSET = 1;

const START_OFFSET = 0;

it('formats od rows with padding, offsets, and printable ASCII', (): void => {
  const dumper = new FormatOdDump();

  const lines = dumper.format(
    Buffer.from([
      BYTE_A,
      BYTE_LOW,
      BYTE_DEL,
      BYTE_B,
    ]),
    START_OFFSET,
    ROW_BYTE_WIDTH,
  );
  expect(lines).toEqual([
    '00000000: 4101   A.',
    '00000002: 7f42   .B',
  ]);
  expect(dumper.format(
    Buffer.from('B'),
    START_OFFSET,
    ROW_BYTE_WIDTH,
  )).toEqual(['00000000: 42     B']);
  expect(dumper.format(
    Buffer.alloc(CollectionSizes.empty),
    START_OFFSET,
    ROW_BYTE_WIDTH,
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
    expect(piped.metadata).toEqual({ bytes: EXPECTED_DUMP_BYTE_COUNT });
  });
});

it('dumps files with offsets, lengths, and clamped slices', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('data.bin', 'ABCDE');
    const tool = new OdTool();

    const sliced = await textToolSupport.run(tool, ctx, {
      length: SLICE_LENGTH,
      offset: SLICE_OFFSET,
      paths: ['data.bin'],
      width: ROW_BYTE_WIDTH,
    });
    expect(textToolSupport.text(sliced)).toBe('00000001: 4243   BC\n');
    expect(sliced.metadata).toEqual({ bytes: EXPECTED_DUMP_BYTE_COUNT });
    const clamped = await textToolSupport.run(tool, ctx, {
      length: CLAMPED_SLICE_LENGTH,
      offset: CLAMPED_SLICE_OFFSET,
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
