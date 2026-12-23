import {
  humanSize,
  isBinary,
  parseSize,
  type RenderedResult,
  renderError,
  renderResult,
  splitLines,
} from '../../src/core/format.js';
import {
  magic0,
  magic1,
  magic10,
  magic1024,
  magic1572864,
  magic2,
  magic2147483648,
  magic6,
} from '../magic-numbers.js';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import type { Row } from './format-row-types.js';

const BINARY: Buffer = Buffer.from([
  magic1,
  magic0,
  magic2,
]);

const renderEmpty = (): RenderedResult => renderResult({ metadata: {}, stdout: Buffer.alloc(magic0) });

const renderText = (): RenderedResult => renderResult({
  metadata: {},
  stderr: 'warn',
  stdout: Buffer.from('hello\n'),
});

const renderBare = (): RenderedResult => renderResult({
  metadata: {},
  stderr: 'warn',
  stdout: Buffer.from('hello'),
});

export const FORMAT_ROWS: readonly Row[] = [
  [
    'detects binary content',
    (): void => {
      expect([isBinary(Buffer.from('hello')), isBinary(BINARY)]).toEqual([false, true]);
    },
  ],
  [
    'renders text, empty, binary and stderr results',
    (): void => {
      expect(renderEmpty()).toEqual({ content: '', metadata: { exitCode: magic0, ok: true } });
      expect([
        renderText().content.includes('hello'),
        renderText().content.includes('[stderr]\nwarn'),
        renderBare().content.includes('hello\n[stderr]\nwarn'),
      ]).toEqual([
        true,
        true,
        true,
      ]);
      expect(renderText().metadata).toMatchObject({
        exitCode: magic0,
        ok: true,
        stderr: 'warn',
      });
      expect(renderResult({ metadata: {}, stdout: BINARY }).metadata.encoding).toBe('base64');
      const full: RenderedResult = renderResult({ metadata: {}, stdout: Buffer.from('abcdef') });
      expect([full.content, full.metadata.bytes]).toEqual(['abcdef', magic6]);
      const failed: RenderedResult = renderResult({
        exitCode: magic1,
        metadata: {},
        stdout: Buffer.from('x'),
      });
      expect(failed.metadata).toMatchObject({ exitCode: magic1, ok: false });
    },
  ],
  [
    'renders errors',
    (): void => {
      const blocked: RenderedResult = renderError(new FsError('no', 'outside'), true);
      const failed: RenderedResult = renderError(new FsError('bad', 'io'), false);
      expect([blocked.content, failed.content]).toEqual(['BLOCKED: no', 'ERROR: bad']);
      expect(blocked.metadata).toMatchObject({ blocked: true, code: 'outside' });
    },
  ],
  [
    'formats and parses sizes',
    (): void => {
      expect([
        humanSize(magic0),
        humanSize(magic1024),
        humanSize(magic10 * magic1024),
        humanSize(-magic1024),
      ]).toEqual([
        '0',
        '1.0K',
        '10K',
        '-1.0K',
      ]);
      expect([
        parseSize('10'),
        parseSize('1K'),
        parseSize('1.5M'),
        parseSize('-2G'),
      ]).toEqual([
        magic10,
        magic1024,
        magic1572864,
        -magic2147483648,
      ]);
      for (const input of ['', 'nope']) {
        expect((): number => parseSize(input)).toThrow(FsError);
      }
    },
  ],
  [
    'splits lines',
    (): void => {
      expect([
        splitLines(''),
        splitLines('a\nb\n'),
        splitLines('a\nb'),
      ]).toEqual([
        [],
        ['a', 'b'],
        ['a', 'b'],
      ]);
    },
  ],
];
