import {
  humanSize,
  isBinary,
  parseSize,
  type RenderedResult,
  renderError,
  renderResult,
  splitLines,
} from '../../src/core/format.js';
import { row, type Row } from './format-row-types.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import { mv } from '../magic-numbers.js';

const BINARY: Buffer = Buffer.from('010002', 'hex');
const textResult = (stdout: string, stderr: string = 'warn'): RenderedResult => renderResult({
  ...{ metadata: {}, stderr },
  ...{ stdout: Buffer.from(stdout) },
});

export const FORMAT_ROWS: readonly Row[] = [
  row('detects binary content', (): void => {
    expect([isBinary(Buffer.from('hello')), isBinary(BINARY)]).toEqual([false, true]);
  }),
  row('renders text, empty, binary and stderr results', (): void => {
    const empty: RenderedResult = renderResult({ metadata: {}, stdout: Buffer.alloc(mv('magic0')) });
    expect(empty).toEqual({ content: '', metadata: { exitCode: mv('magic0'), ok: true } });
    expect([
      textResult('hello\n').content.includes('hello'),
      textResult('hello\n').content.includes('[stderr]\nwarn'),
      textResult('hello').content.includes('hello\n[stderr]\nwarn'),
    ]).toEqual([
      true,
      true,
      true,
    ]);
    expect(textResult('hello\n').metadata).toMatchObject({
      ...{ exitCode: mv('magic0'), ok: true },
      ...{ stderr: 'warn' },
    });
    expect(renderResult({ metadata: {}, stdout: BINARY }).metadata.encoding).toBe('base64');
    const full: RenderedResult = renderResult({ metadata: {}, stdout: Buffer.from('abcdef') });
    expect([full.content, full.metadata.bytes]).toEqual(['abcdef', mv('magic6')]);
    const failed: RenderedResult = renderResult({
      ...{ exitCode: mv('magic1'), metadata: {} },
      ...{ stdout: Buffer.from('x') },
    });
    expect(failed.metadata).toMatchObject({ exitCode: mv('magic1'), ok: false });
  }),
  row('renders errors', (): void => {
    const blocked: RenderedResult = renderError(new FsError('no', 'outside'), true);
    const failed: RenderedResult = renderError(new FsError('bad', 'io'), false);
    expect([blocked.content, failed.content]).toEqual(['BLOCKED: no', 'ERROR: bad']);
    expect(blocked.metadata).toMatchObject({ blocked: true, code: 'outside' });
  }),
  row('formats and parses sizes', (): void => {
    expect([
      humanSize(mv('magic0')),
      humanSize(mv('magic1024')),
      humanSize(mv('magic10') * mv('magic1024')),
      humanSize(-mv('magic1024')),
    ]).toEqual([
      '0',
      '1.0K',
      '10K',
      '-1.0K',
    ]);
    expect(parseSize('10')).toBe(mv('magic10'));
    expect(parseSize('1K')).toBe(mv('magic1024'));
    expect(parseSize('1.5M')).toBe(mv('magic1572864'));
    expect(parseSize('-2G')).toBe(-mv('magic2147483648'));
    for (const input of ['', 'nope']) {
      expect((): number => parseSize(input)).toThrow(FsError);
    }
  }),
  ['splits lines', (): void => {
    expect(splitLines('')).toEqual([]);
    expect(splitLines('a\nb\n')).toEqual(['a', 'b']);
    expect(splitLines('a\nb')).toEqual(['a', 'b']);
  }],
];
