import { mv } from '../magic-numbers.js';

type ParseRow = readonly [
  input: string,
  base: number,
  execute: boolean,
  expected: number,
];
export type ParseGroup = readonly [name: string, rows: readonly ParseRow[]];

const PARSE_TABLE: string = `parses octal modes:755:777:0:755;2755:777:0:2755
parses symbolic additions and removals:u+x,g-w,o=r:644:0:744;a+x:644:0:755;u=rwx,go=rx:600:0:755
handles conditional execute:a+X:644:1:755;a+X:644:0:644
handles setuid and setgid:u+s,g+s,+t:755:0:7755;o+s:755:0:755
handles sticky bits:a+t:755:0:1755;o+t:755:0:1755
ignores non-applicable bits:u+t:755:0:755;+s:755:0:6755`;

const parseGroups = (table: string): readonly ParseGroup[] => table.split('\n').map((line: string): ParseGroup => {
  const [name = '', ...texts] = line.split(';');
  const rows: ParseRow[] = texts.map((text: string): ParseRow => {
    const [
      input = '',
      base = '',
      execute = '',
      expected = '',
    ] = text.split(':');
    return [
      input,
      Number.parseInt(base, mv('magic8')),
      execute === '1',
      Number.parseInt(expected, mv('magic8')),
    ];
  });
  return [name, rows];
});

export const PARSE: readonly ParseGroup[] = parseGroups(PARSE_TABLE);

const FORMAT_TABLE: string
  = '100644 -rw-r--r--\n40755 drwxr-xr-x\n120777 lrwxrwxrwx\n010644 prw-r--r--\n'
    + '140644 srw-r--r--\n060644 brw-r--r--\n020644 crw-r--r--\n104755 -rwsr-xr-x\n'
    + '104644 -rwSr--r--\n101777 -rwxrwxrwt\n101776 -rwxrwxrwT';

const FORMAT_CELLS: readonly (readonly [string, string])[] = FORMAT_TABLE.split('\n').map(
  (line: string): readonly [string, string] => {
    const parts: readonly string[] = line.split(' ');
    return [parts[mv('magic0')] ?? '', parts[mv('magic1')] ?? ''];
  },
);

export const FORMAT_CODES: readonly number[] = FORMAT_CELLS.map(([code]: readonly [string, string]): number => {
  const parsed: number = Number.parseInt(code, mv('magic8'));
  return parsed;
});

export const FORMAT_TEXT: readonly string[] = FORMAT_CELLS.map(([, text]: readonly [string, string]): string => text);

const INVALID_INPUTS: readonly string[] = '|u+q|u|u+|u=rwx,|9999'.split('|');

export const INVALID: readonly (readonly [string, boolean])[] = INVALID_INPUTS.map(
  (input: string): readonly [string, boolean] => [input, input !== 'u+'],
);
