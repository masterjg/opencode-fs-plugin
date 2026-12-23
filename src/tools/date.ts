import {
  closedObject,
  flagField,
  readTool,
  stringField,
} from './cp.js';
import {
  ONE,
  SIXTY,
  THOUSAND,
  TWO,
  ZERO,
} from '../core/numbers.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TBoolean,
  TLiteral,
  TObject,
  TOptional,
  TString,
  TUnion,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { FsError } from '../core/errors.js';
import { literalOf } from './df.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  format: TOptional<TUnion<[
    TLiteral<'iso'>,
    TLiteral<'unix'>,
    TLiteral<'rfc'>,
    TLiteral<'date'>,
  ]>>;
  utc: TOptional<TBoolean>;
  value: TOptional<TString>;
}> = closedObject({
  format: typebox.optional(
    typebox.union([
      literalOf('iso'),
      literalOf('unix'),
      literalOf('rfc'),
      literalOf('date'),
    ], {
      description: 'Output style. Default: iso.',
    }),
  ),
  utc: flagField('Use UTC (`-u`).'),
  value: stringField('Date string parsed by Date.parse, or @epoch seconds (`-d`).'),
});

/** Output style selected by the `format` switch. */
type DateFormat = 'date' | 'iso' | 'unix' | 'rfc';

/**
 * Parses an option value, an `@epoch` number, or the current time.
 *
 * @param value - Raw date value.
 * @returns The parsed date.
 */
const parseDate = (value: string | undefined): Date => {
  if (typeof value === 'undefined') {
    return new Date();
  }
  const date: Date = value.startsWith('@') ? new Date(Number(value.slice(ONE)) * THOUSAND) : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new FsError(`Invalid date: "${value}".`, 'invalid');
  }
  return date;
};

/**
 * Formats a date as a local ISO string.
 *
 * @param date - Date to format.
 * @returns The local ISO 8601 text.
 */
export const localIso = (date: DeepReadonly<Date>): string => {
  const offset: number = -date.getTimezoneOffset();
  const sign: '-' | '+' = offset >= ZERO ? '+' : '-';
  const hours: string = String(Math.floor(Math.abs(offset) / SIXTY)).padStart(TWO, '0');
  const minutes: string = String(Math.abs(offset) % SIXTY).padStart(TWO, '0');
  const yearText: string = String(date.getFullYear());
  const monthText: string = String(date.getMonth() + ONE).padStart(TWO, '0');
  const dayText: string = String(date.getDate()).padStart(TWO, '0');
  const hoursText: string = String(date.getHours()).padStart(TWO, '0');
  const minutesText: string = String(date.getMinutes()).padStart(TWO, '0');
  const secondsText: string = String(date.getSeconds()).padStart(TWO, '0');
  const datePart: string = `${yearText}-${monthText}-${dayText}`;
  const timePart: string = `${hoursText}:${minutesText}:${secondsText}`;
  return `${datePart}T${timePart}${sign}${hours}:${minutes}`;
};
const zonedDateText = function zonedDateText(date: DeepReadonly<Date>, input: DeepReadonly<Input>): string {
  const utc: boolean = input.utc ?? false;
  if ((input.format ?? 'iso') === 'date') {
    return `${utc ? date.toUTCString() : date.toString()}\n`;
  }
  return `${utc ? date.toISOString() : localIso(date)}\n`;
};

const dateText = function dateText(date: DeepReadonly<Date>, epoch: number, input: DeepReadonly<Input>): string {
  const format: DateFormat = input.format ?? 'iso';
  if (format === 'unix') {
    return `${String(Math.floor(epoch / THOUSAND))}\n`;
  }
  if (format === 'rfc') {
    return `${date.toUTCString()}\n`;
  }
  return zonedDateText(date, input);
};

export const dateTool: ToolSpec<Input> = readTool<Input>(
  'date',
  'Print the current date or a parsed date as ISO, Unix seconds, RFC 2822, or JS date text (`-u`, `-d`, `-I`).',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    await ctx.permission.assertTrusted(['*']);
    const date: Date = parseDate(input.value);
    const epoch: number = date.getTime();
    return textResult(dateText(
      date,
      epoch,
      input,
    ), { epoch });
  },
);
