import * as path from 'node:path';
import {
  capture,
  expectFirstFileError,
  expectInvalidNames,
  expectLoadError,
  expectParser,
  fakeReader,
  makeDir,
  register,
  socketFile,
  source,
  symlinkFixture,
  tempFiles,
  type TestRow,
} from './env-file-support.js';
import { describe, expect } from 'vitest';
import {
  loadEnvFile,
  loadEnvFiles,
  MAX_ENV_FILE_BYTES,
  readEnvFileBytes,
} from '../../src/core/env-file.js';
import {
  magic0,
  magic0o000,
  magic0x0a,
  magic0x3d,
  magic0x41,
  magic0xfe,
  magic0xff,
  magic1,
  magic2,
  magic4,
  magic8192,
} from '../magic-numbers.js';
import {
  namedKey113,
  namedKey114,
  namedKey115,
  namedKey23,
  namedKey26,
  namedKey27,
  namedKey32,
  namedKey56,
  namedKey79,
} from '../named-keys.js';
import { stringOf } from '../values.js';

const GROUPS: Record<string, readonly TestRow[]> = {
  [namedKey79]: [
    [
      'accepts exactly the cap, reads in chunks, and stops at EOF',
      async (): Promise<void> => {
        expect(
          (
            await readEnvFileBytes(
              fakeReader(Buffer.alloc(MAX_ENV_FILE_BYTES, magic0x41), magic8192),
              MAX_ENV_FILE_BYTES,
              'label',
            )
          ).length,
        ).toBe(MAX_ENV_FILE_BYTES);
        expect((await readEnvFileBytes(
          fakeReader(Buffer.alloc(magic0)),
          MAX_ENV_FILE_BYTES,
          'label',
        )).length).toBe(
          magic0,
        );
      },
    ],
    [
      'rejects a reader that yields one byte over the cap',
      async (): Promise<void> => {
        const data: Buffer<ArrayBuffer> = Buffer.alloc(MAX_ENV_FILE_BYTES + magic1, magic0x41);
        const invalid: Error | undefined = await capture(
          async (): Promise<Buffer> => await readEnvFileBytes(
            fakeReader(data, magic8192),
            MAX_ENV_FILE_BYTES,
            'label',
          ),
        );
        const oversized: Error | undefined = await capture(
          async (): Promise<Buffer> => await readEnvFileBytes(
            fakeReader(data, magic8192),
            MAX_ENV_FILE_BYTES,
            'label',
          ),
        );
        expect(invalid).toMatchObject({ code: 'invalid' });
        expect(oversized?.message).toContain(`exceeds ${MAX_ENV_FILE_BYTES} bytes`);
      },
    ],
  ],
  [namedKey113]: [
    [
      'reads a regular file and strips a BOM',
      async (): Promise<void> => {
        const file: string = stringOf((await tempFiles([['.env', '\uFEFFA=one\r\nB=two\r\n']]))[magic0], 'file');
        expect(await loadEnvFile(file, 'label')).toEqual({ [namedKey23]: 'one', [namedKey26]: 'two' });
      },
    ],
    [
      'follows a configuration symlink at its real target',
      async (): Promise<void> => {
        expect(await loadEnvFile(await symlinkFixture(
          'target',
          '.env',
          'A=linked\n',
        ), 'label')).toEqual({
          [namedKey23]: 'linked',
        });
      },
    ],
    [
      'reports a missing file and a dangling symlink as not found',
      async (): Promise<void> => {
        const dir: string = await makeDir();
        await expectLoadError(path.join(dir, 'missing.env'), 'not-found');
        await expectLoadError(await symlinkFixture('dangling', 'dangling.env'), 'not-found');
      },
    ],
    [
      'reports a symlink loop as an access failure',
      async (): Promise<void> => {
        await expectLoadError(await symlinkFixture('loop', 'a.env'), 'access');
      },
    ],
    [
      'refuses directories and devices instead of hanging',
      async (): Promise<void> => {
        await expectLoadError(await makeDir(), 'not-file');
        await expectLoadError('/dev/null', 'not-file');
      },
    ],
    [
      'refuses a socket file without hanging',
      async (): Promise<void> => {
        await expectLoadError(await socketFile(), 'access');
      },
    ],
    [
      'reports an unreadable file as an access failure',
      async (): Promise<void> => {
        if (process.getuid?.() === magic0) {
          return;
        }
        const file: string = stringOf((await tempFiles([[
          '.env',
          'A=one\n',
          magic0o000,
        ]]))[magic0], 'file');
        await expectLoadError(file, 'access');
      },
    ],
    [
      'accepts a file exactly at the cap and rejects one byte over',
      async (): Promise<void> => {
        const files: string[] = await tempFiles([
          ['exact.env', `A=${'x'.repeat(MAX_ENV_FILE_BYTES - magic2)}`],
          ['over.env', `A=${'x'.repeat(MAX_ENV_FILE_BYTES - magic1)}`],
        ]);
        const exact: string = stringOf(files[magic0], 'exact');
        const over: string = stringOf(files[magic1], 'over');
        expect((await loadEnvFile(exact, 'label')).A).toHaveLength(MAX_ENV_FILE_BYTES - magic2);
        const error: Error | undefined = await capture(
          async (): Promise<Record<string, string>> => await loadEnvFile(over, 'label'),
        );
        expect(error?.message).toContain(`exceeds ${MAX_ENV_FILE_BYTES} bytes`);
      },
    ],
    [
      'rejects invalid UTF-8',
      async (): Promise<void> => {
        const file: string = stringOf(
          (await tempFiles([['binary.env', Buffer.from([
            magic0x41,
            magic0x3d,
            magic0xff,
            magic0xfe,
            magic0x0a,
          ])]]))[
            magic0
          ],
          'file',
        );
        await expectLoadError(file, 'invalid');
      },
    ],
    [
      'keeps the label and line in a parse error',
      async (): Promise<void> => {
        const file: string = stringOf((await tempFiles([['.env', 'A=one\nBROKEN\n']]))[magic0], 'file');
        const error: Error | undefined = await capture(
          async (): Promise<Record<string, string>> => await loadEnvFile(file, 'custom-label'),
        );
        expect(error?.message).toMatch(/custom-label: line 2: expected KEY=VALUE/u);
      },
    ],
  ],
  [namedKey114]: [
    [
      'returns no entries for no files',
      async (): Promise<void> => {
        expect(await loadEnvFiles([], magic4)).toEqual({});
      },
    ],
    [
      'merges files in configured order with later files winning',
      async (): Promise<void> => {
        const files: string[] = await tempFiles([
          ['first.env', 'A=one\nB=first\nKEEP=yes\n'],
          ['second.env', 'B=second\nC=three\n'],
        ]);
        const first: string = stringOf(files[magic0], 'first');
        const second: string = stringOf(files[magic1], 'second');
        expect(await loadEnvFiles([source(first, magic0), source(second, magic1)], magic2)).toEqual({
          [namedKey23]: 'one',
          [namedKey26]: 'second',
          [namedKey27]: 'three',
          [namedKey56]: 'yes',
        });
      },
    ],
    [
      "reports the first configured file's error",
      async (): Promise<void> => {
        const dir: string = await makeDir();
        const error: Error | undefined = await capture(
          async (): Promise<Record<string, string>> =>
            await loadEnvFiles(
              [source(path.join(dir, 'first.env'), magic0), source(path.join(dir, 'second.env'), magic1)],
              magic2,
            ),
        );
        expectFirstFileError(error?.message ?? '');
      },
    ],
    [
      'keeps an original configured index in the error label',
      async (): Promise<void> => {
        const dir: string = await makeDir();
        await expect(loadEnvFiles([source(path.join(dir, 'missing.env'), magic2)], magic2)).rejects.toThrow(
          /^commandEnvFiles\[2\] \(/u,
        );
      },
    ],
    [
      'stops on an already aborted signal',
      async (): Promise<void> => {
        const file: string = stringOf((await tempFiles([['.env', 'A=one\n']]))[magic0], 'file');
        await expect(loadEnvFiles(
          [source(file, magic0)],
          magic4,
          AbortSignal.abort(),
        )).rejects.toMatchObject({
          code: 'interrupted',
        });
      },
    ],
  ],
  [namedKey115]: [
    [
      'accepts an empty file, blank lines, and comments',
      (): void =>
        expectParser({
          maps: [
            ['', {}],
            ['\n   \n\t\n# comment\n   # indented\n', {}],
          ],
        }),
    ],
    [
      'accepts LF and CRLF line endings',
      (): void =>
        expectParser({
          maps: [
            [
              'A=one\r\nB=two\r\nC=three\n',
              {
                [namedKey23]: 'one',
                [namedKey26]: 'two',
                [namedKey27]: 'three',
              },
            ],
          ],
        }),
    ],
    [
      'accepts an export prefix as plain text',
      (): void =>
        expectParser({
          maps: [
            [
              'export A=one\nexport   B=two\nexported=three\n',
              {
                exported: 'three',
                [namedKey23]: 'one',
                [namedKey26]: 'two',
              },
            ],
          ],
        }),
    ],
    [
      'rejects export without a key and value',
      (): void =>
        expectParser({
          errors: [
            ['export', /test\.env: line 1: expected KEY=VALUE after export\./u],
            ['export # comment', /expected KEY=VALUE after export/u],
          ],
        }),
    ],
    [
      'trims whitespace around the key and unquoted value',
      (): void =>
        expectParser({ maps: [['  A  =   one  \nB\t=\ttwo\t\n', { [namedKey23]: 'one', [namedKey26]: 'two' }]] }),
    ],
    [
      'accepts empty values in every form',
      (): void =>
        expectParser({
          maps: [
            [
              'A=\nB=\'\'\nC=""\nD= # comment\n',
              {
                [namedKey23]: '',
                [namedKey26]: '',
                [namedKey27]: '',
                [namedKey32]: '',
              },
            ],
          ],
        }),
    ],
    [
      'keeps a literal hash without preceding whitespace and cuts a comment after it',
      (): void =>
        expectParser({
          maps: [
            [
              'A=one # comment\nB=two#literal\nC=#comment\nD= x y \n',
              {
                [namedKey23]: 'one',
                [namedKey26]: 'two#literal',
                [namedKey27]: '',
                [namedKey32]: 'x y',
              },
            ],
          ],
        }),
    ],
    [
      'treats single-quoted values literally and allows a trailing comment',
      (): void =>
        expectParser({
          maps: [
            ["A='one # two $HOME \\n'\nB='x' # comment\n", { [namedKey23]: 'one # two $HOME \\n', [namedKey26]: 'x' }],
          ],
        }),
    ],
    [
      'decodes only the documented double-quote escapes and expands nothing',
      (): void =>
        expectParser({
          maps: [
            [
              `${String.raw `A="line\nnext\t\rcr\"q\"\\$HOME # literal"`}\n`,
              { [namedKey23]: 'line\nnext\t\rcr"q"\\$HOME # literal' },
            ],
          ],
        }),
    ],
    [
      'keeps equals signs inside a value',
      (): void => expectParser({ maps: [['A=a=b=c\n', { [namedKey23]: 'a=b=c' }]] }),
    ],
    [
      'lets a later duplicate key win',
      (): void => expectParser({ maps: [['A=first\nA=second\n', { [namedKey23]: 'second' }]] }),
    ],
    [
      'rejects a line without equals',
      (): void => expectParser({ errors: [['A=one\nBROKEN\n', /test\.env: line 2: expected KEY=VALUE\./u]] }),
    ],
    [
      'rejects invalid names without echoing the line',
      (): void => expectInvalidNames([
        '=x',
        '1BAD=x',
        'BAD-NAME=x',
        'A.B=x',
        'BAD NAME=x',
      ]),
    ],
    [
      'rejects unterminated and malformed quoted values',
      (): void =>
        expectParser({
          errors: [
            ["A='x", /unterminated single-quoted value/u],
            ['A="x', /unterminated double-quoted value/u],
            ["A='x' y", /unexpected characters after a quoted value/u],
            ['A="x" y', /unexpected characters after a quoted value/u],
          ],
        }),
    ],
    [
      'rejects unsupported escapes without echoing them',
      (): void =>
        expectParser({
          errors: [
            [
              'A="\\q7secret"',
              /unsupported escape sequence/u,
              'q7secret',
            ],
            ['A="x\\', /unsupported escape sequence/u],
          ],
        }),
    ],
    [
      'rejects NUL bytes without echoing the value',
      (): void => expectParser({ errors: [[
        'A=s3cret\0rest',
        /line 1: A must not contain NUL bytes\./u,
        's3cret',
      ]] }),
    ],
    [
      'refuses PATH and TMPDIR through the shared environment validator',
      (): void =>
        expectParser({
          errors: [
            ['PATH=/tmp/bin\n', /cannot set PATH/u],
            ['TMPDIR=/tmp\n', /cannot set TMPDIR/u],
          ],
        }),
    ],
  ],
};

for (const [group, rows] of Object.entries(GROUPS)) {
  describe(group, (): void => register(rows));
}
