import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  ONE,
  SIXTY,
  THOUSAND,
  TWO,
  ZERO,
} from '../core/numbers.js';
import {
  schemaBoolean,
  schemaLiteral,
  schemaObject,
  schemaOptional,
  schemaString,
  schemaUnion,
} from '../core/schema-builder.js';
import { FsError } from '../core/errors.js';
import { readOnlyTool } from '../core/tool-spec.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    format: schemaOptional(
      schemaUnion(
        [
          schemaLiteral('iso'),
          schemaLiteral('unix'),
          schemaLiteral('rfc'),
          schemaLiteral('date'),
        ],
        { description: 'Output style. Default: iso.' },
      ),
    ),
    utc: schemaOptional(schemaBoolean({ description: 'Use UTC (`-u`).' })),
    value: schemaOptional(
      schemaString({ description: 'Date string parsed by Date.parse, or @epoch seconds (`-d`).' }),
    ),
  },
  { additionalProperties: false },
);
type DateFormat = 'date' | 'iso' | 'unix' | 'rfc';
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
export const localIso = (date: Ro<Date>): string => {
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
const zonedDateText = function zonedDateText(date: Ro<Date>, input: Ro<Input>): string {
  const utc: boolean = input.utc ?? false;
  if ((input.format ?? 'iso') === 'date') {
    return `${utc ? date.toUTCString() : date.toString()}\n`;
  }
  return `${utc ? date.toISOString() : localIso(date)}\n`;
};
const dateText = function dateText(date: Ro<Date>, epoch: number, input: Ro<Input>): string {
  const format: DateFormat = input.format ?? 'iso';
  if (format === 'unix') {
    return `${String(Math.floor(epoch / THOUSAND))}\n`;
  }
  if (format === 'rfc') {
    return `${date.toUTCString()}\n`;
  }
  return zonedDateText(date, input);
};
const runDate = async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
  await ctx.permission.assertTrusted(['*']);
  const date: Date = parseDate(input.value);
  const epoch: number = date.getTime();
  return textResult(dateText(
    date,
    epoch,
    input,
  ), { epoch });
};
export const dateTool: ToolSpec<Input> = readOnlyTool<Input>(
  'date',
  'Print the current date or a parsed date as ISO, Unix seconds, RFC 2822, or JS date text (`-u`, '
  + '`-d`, `-I`).',
  [inputSchema, runDate],
);
