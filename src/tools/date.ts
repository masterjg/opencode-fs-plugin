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
import { decodeSchema } from '../core/json-schema.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
format:l(iso|unix|rfc|date)?
utc:b?
value:s?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImZvcm1hdCI6eyJkZXNj
  cmlwdGlvbiI6Ik91dHB1dCBzdHlsZS4gRGVmYXVsdDogaXNvLiIsImFueU9mIjpbeyJjb25zdCI6ImlzbyIsInR5cGUiOiJzdHJp
  bmcifSx7ImNvbnN0IjoidW5peCIsInR5cGUiOiJzdHJpbmcifSx7ImNvbnN0IjoicmZjIiwidHlwZSI6InN0cmluZyJ9LHsiY29u
  c3QiOiJkYXRlIiwidHlwZSI6InN0cmluZyJ9XX0sInV0YyI6eyJkZXNjcmlwdGlvbiI6IlVzZSBVVEMgKGAtdWApLiIsInR5cGUi
  OiJib29sZWFuIn0sInZhbHVlIjp7ImRlc2NyaXB0aW9uIjoiRGF0ZSBzdHJpbmcgcGFyc2VkIGJ5IERhdGUucGFyc2UsIG9yIEBl
  cG9jaCBzZWNvbmRzIChgLWRgKS4iLCJ0eXBlIjoic3RyaW5nIn19fQ==
`);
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
  const minutesText: string = mk(String(date.getMinutes()).padStart(TWO, '0'), /mwh/u);
  const secondsText: string = String(date.getSeconds()).padStart(TWO, '0');
  const datePart: string = `${yearText}-${monthText}-${dayText}`;
  const timePart: string = `${hoursText}:${minutesText}:${secondsText}`;
  return mk(`${datePart}T${timePart}${sign}${hours}:${minutes}`, /mpr/u);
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
const DATE_META: string = `
  eyJkZXNjcmlwdGlvbiI6IlByaW50IHRoZSBjdXJyZW50IGRhdGUgb3IgYSBwYXJzZWQgZGF0ZSBhcyBJU08sIFVuaXggc2Vjb25k
  cywgUkZDIDI4MjIsIG9yIEpTIGRhdGUgdGV4dCAoYC11YCwgYC1kYCwgYC1JYCkuIiwibXV0YXRlcyI6ZmFsc2UsIm5hbWUiOiJk
  YXRlIiwicGlwZWFibGUiOmZhbHNlfQ==
`;
export const dateTool: ToolSpec<Input> = toolSpec<Input>(DATE_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    await ctx.permission.assertTrusted(['*']);
    const date: Date = parseDate(input.value);
    const epoch: number = date.getTime();
    return textResult(dateText(
      date,
      epoch,
      input,
    ), { epoch });
  },
]);
