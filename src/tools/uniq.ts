import type {
  Ctx,
  IO,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import {
  newlineResult,
  readInputLines,
  type TextLine,
} from '../core/text-tool.js';
import {
  ONE,
  SEVEN,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { decodeSchema } from '../core/json-schema.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
count:b?
ignoreCase:b?
paths:s[]?
repeated:b?
skipChars:i?
skipFields:i?
uniqueOnly:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImNvdW50Ijp7ImRlc2Ny
  aXB0aW9uIjoiUHJlZml4IGVhY2ggbGluZSB3aXRoIGl0cyBjb3VudCAoYC1jYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwiaWdub3Jl
  Q2FzZSI6eyJkZXNjcmlwdGlvbiI6IkZvbGQgY2FzZSAoYC1pYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwicGF0aHMiOnsiZGVzY3Jp
  cHRpb24iOiJGaWxlcyB0byByZWFkLiBPbWl0IHRvIHJlYWQgc3RkaW4uIiwidHlwZSI6ImFycmF5IiwiaXRlbXMiOnsibWluTGVu
  Z3RoIjoxLCJ0eXBlIjoic3RyaW5nIn19LCJyZXBlYXRlZCI6eyJkZXNjcmlwdGlvbiI6Ik9ubHkgcHJpbnQgcmVwZWF0ZWQgbGlu
  ZXMgKGAtZGApLiIsInR5cGUiOiJib29sZWFuIn0sInNraXBDaGFycyI6eyJtaW5pbXVtIjowLCJkZXNjcmlwdGlvbiI6IlNraXAg
  Y2hhcmFjdGVycyB3aGVuIGNvbXBhcmluZyAoYC1zYCkuIiwidHlwZSI6ImludGVnZXIifSwic2tpcEZpZWxkcyI6eyJtaW5pbXVt
  IjowLCJkZXNjcmlwdGlvbiI6IlNraXAgZmllbGRzIHdoZW4gY29tcGFyaW5nIChgLWZgKS4iLCJ0eXBlIjoiaW50ZWdlciJ9LCJ1
  bmlxdWVPbmx5Ijp7ImRlc2NyaXB0aW9uIjoiT25seSBwcmludCB1bmlxdWUgbGluZXMgKGAtdWApLiIsInR5cGUiOiJib29sZWFu
  In19fQ==
`);
type Input = InputSchemaInput;
type RowState = { count: number; first: string }
  & { input: Ro<Input>; previous?: string };
const compareKey = (value: string, input: Ro<Input>): string => {
  let text: string = value;
  if (typeof input.skipFields !== 'undefined' && input.skipFields > ZERO) {
    text = text.split(/\s+/u).slice(input.skipFields)
      .join(' ');
  }
  if (typeof input.skipChars !== 'undefined' && input.skipChars > ZERO) {
    text = text.slice(input.skipChars);
  }
  return input.ignoreCase ?? false ? text.toLowerCase() : text;
};
const repeatedSuppressed = (input: Ro<Input>, count: number): boolean => {
  const repeated: boolean = input.repeated ?? false;
  return repeated && count < TWO;
};
const uniqueSuppressed = (input: Exclude<Extract<Ro<Input>, unknown>, never>, count: number): boolean => {
  const uniqueOnly: boolean = input.uniqueOnly ?? false;
  return uniqueOnly && count > ONE;
};
const shouldFlush = (state: Ro<RowState>): boolean => {
  if (typeof state.previous === 'undefined') {
    return false;
  }
  return !repeatedSuppressed(state.input, state.count) && !uniqueSuppressed(state.input, state.count);
};
const formattedRow = (state: Ro<RowState>): string => {
  const prefix: string = state.input.count ?? false ? `${String(state.count).padStart(SEVEN)} ` : '';
  return `${prefix}${state.first}`;
};
const collectRows = async function collectRows(
  input: Extract<Ro<Input>, object>,
  stream: Ro<AsyncIterable<TextLine>>,
): Promise<string[]> {
  const output: string[] = [];
  const state: RowState = { ...{ count: ZERO, first: '' }, ...{ input } };
  const flush: () => void = (): void => {
    if (shouldFlush(state)) {
      output.push(formattedRow(state));
    }
  };
  for await (const line of stream) {
    const comparable: string = compareKey(line.text, input);
    if (comparable === state.previous) {
      state.count += ONE;
    } else {
      flush();
      state.previous = comparable;
      state.count = ONE;
      state.first = line.text;
    }
  }
  flush();
  return output;
};
const UNIQ_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkZpbHRlciBhZGphY2VudCBkdXBsaWNhdGUgbGluZXMgd2l0aCBMaW51eCBgdW5pcWAgc2VtYW50aWNz
  IChgLWNgLCBgLWRgLCBgLXVgLCBgLWlgLCBgLWZgLCBgLXNgKS4iLCJtdXRhdGVzIjpmYWxzZSwibmFtZSI6InVuaXEiLCJwaXBl
  YWJsZSI6ImZpbHRlciJ9
`;
export const uniqTool: ToolSpec<Input> = toolSpec<Input>(UNIQ_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise {
    const { stream } = await readInputLines(ctx, { input, io });
    const output: string[] = await collectRows(input, stream);
    return newlineResult(output);
  },
]);
