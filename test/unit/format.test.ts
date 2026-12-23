import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  errnoCode,
  errorMessage,
  fromErrno,
  FsError,
  isMissing,
} from '../../src/core/errors.js';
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
import { mutableSchema, parseSchema } from '../../src/core/schema.js';
import { isTruthy } from '../../src/core/truthy.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { typebox } from '../../src/core/typebox.js';

const BINARY: Buffer = Buffer.from([
  magic1,
  magic0,
  magic2,
]);

const ERRNO_CODES: string
  = 'ENOENT:not-found ENOTDIR:not-found EACCES:access EPERM:access EEXIST:exists ENOTEMPTY:not-empty EXDEV:cross-device EISDIR:not-file EIO:io';

const schema = typebox.object({ name: typebox.string() }, { additionalProperties: false });

type Row = readonly [string, () => void];

const FORMAT_ROWS: readonly Row[] = [
  [
    'detects binary content',
    (): void => {
      expect([isBinary(Buffer.from('hello')), isBinary(BINARY)]).toEqual([false, true]);
    },
  ],
  [
    'renders text, empty, binary and stderr results',
    (): void => {
      const empty: RenderedResult = renderResult({ metadata: {}, stdout: Buffer.alloc(magic0) });
      const text: RenderedResult = renderResult({
        metadata: {},
        stderr: 'warn',
        stdout: Buffer.from('hello\n'),
      });
      const bare: RenderedResult = renderResult({
        metadata: {},
        stderr: 'warn',
        stdout: Buffer.from('hello'),
      });
      expect(empty).toEqual({ content: '', metadata: { exitCode: magic0, ok: true } });
      expect([
        text.content.includes('hello'),
        text.content.includes('[stderr]\nwarn'),
        bare.content.includes('hello\n[stderr]\nwarn'),
      ]).toEqual([
        true,
        true,
        true,
      ]);
      expect(text.metadata).toMatchObject({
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

const ERROR_ROWS: Row[] = [
  [
    'reads errno codes and messages',
    (): void => {
      const errno: Error & { code: string } = Object.assign(new Error('nope'), { code: 'ENOENT' });
      expect([
        errnoCode(errno),
        errnoCode(null),
        errnoCode({}),
      ]).toEqual([
        'ENOENT',
        NO_VALUE,
        NO_VALUE,
      ]);
      expect([
        errorMessage(errno),
        errorMessage('x'),
        errorMessage(new Error('')),
        isMissing(errno),
      ]).toEqual([
        'nope',
        'x',
        'Error',
        true,
      ]);
    },
  ],
  [
    'formats non-Error values and odd errno codes',
    (): void => {
      const numericCode: Error & { code: number } = Object.assign(new Error('code'), { code: magic1 });
      expect(errnoCode(numericCode)).toBe(NO_VALUE);
      expect([
        errorMessage(Error),
        errorMessage(Symbol(NO_VALUE)),
        errorMessage(Symbol('sym')),
      ]).toEqual([
        'Error',
        'Symbol',
        'sym',
      ]);
      expect([
        errorMessage(magic1),
        errorMessage(true),
        errorMessage(BigInt(magic1)),
        errorMessage(NO_VALUE),
      ]).toEqual([
        '1',
        'true',
        '1',
        'undefined',
      ]);
      expect([errorMessage(null), errorMessage({})]).toEqual(['null', '[object Object]']);
    },
  ],
  [
    'evaluates truthiness for primitives and objects',
    (): void => {
      expect([
        isTruthy(NO_VALUE),
        isTruthy(null),
        isTruthy(true),
        isTruthy(false),
      ]).toEqual([
        false,
        false,
        true,
        false,
      ]);
      expect([
        isTruthy(''),
        isTruthy('x'),
        isTruthy(magic0),
        isTruthy(magic1),
        isTruthy(Number.NaN),
        isTruthy({}),
      ]).toEqual([
        false,
        true,
        false,
        true,
        false,
        true,
      ]);
      expect([isTruthy(BigInt(magic0)), isTruthy(BigInt(magic1))]).toEqual([false, true]);
    },
  ],
  [
    'maps errno failures',
    (): void => {
      for (const entry of ERRNO_CODES.split(' ')) {
        const [errno, code] = entry.split(':');
        expect(fromErrno(Object.assign(new Error(errno), { code: errno })).code).toBe(code);
      }
    },
  ],
];

const SCHEMA_ROWS: readonly (readonly [string, () => void])[] = [
  [
    'accepts valid input',
    (): void => {
      expect(parseSchema(schema, { name: 'x' })).toEqual({ name: 'x' });
    },
  ],
  [
    'copies present and missing schema parameter lists',
    (): void => {
      const present = { ...typebox.string(), params: [magic1, magic2] };
      expect(mutableSchema(typebox.string()).params).toEqual([]);
      expect(mutableSchema(present).params).toEqual([magic1, magic2]);
    },
  ],
  [
    'rejects invalid input with a useful label',
    (): void => {
      /**
       * Parses an invalid name.
       *
       * @returns The parse result.
       */
      const bad: () => unknown = (): unknown => parseSchema(
        schema,
        { name: magic1 },
        'tool input',
      );
      expect(bad).toThrow(/Invalid tool input/u);
      expect((): unknown => parseSchema(
        schema,
        {},
        'tool input',
      )).toThrow(FsError);
      expect((): unknown => parseSchema(
        schema,
        { extra: true, name: 'x' },
        'tool input',
      )).toThrow(
        /Unexpected property/u,
      );
    },
  ],
];

const SUITES: readonly (readonly [string, readonly Row[]])[] = [
  ['format helpers', FORMAT_ROWS],
  ['error helpers', ERROR_ROWS],
  ['schema parsing', SCHEMA_ROWS],
];

for (const [title, rows] of SUITES) {
  describe(title, (): void => {
    for (const [name, body] of rows) {
      it(name, body);
    }
  });
}
