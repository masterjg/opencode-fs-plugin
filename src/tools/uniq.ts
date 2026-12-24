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
{"additionalProperties":false,"type":"object","properties":{"count":{"description":"Prefix each line with \
its count (\`-c\`).","type":"boolean"},"ignoreCase":{"description":"Fold case (\`-i\`).",\
"type":"boolean"},"paths":{"description":"Files to read. Omit to read stdin.","type":"array",\
"items":{"minLength":1,"type":"string"}},"repeated":{"description":"Only print repeated lines (\`-d\`).",\
"type":"boolean"},"skipChars":{"minimum":0,"description":"Skip characters when comparing (\`-s\`).",\
"type":"integer"},"skipFields":{"minimum":0,"description":"Skip fields when comparing (\`-f\`).",\
"type":"integer"},"uniqueOnly":{"description":"Only print unique lines (\`-u\`).","type":"boolean"}}}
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
{"description":"Filter adjacent duplicate lines with Linux \`uniq\` semantics (\`-c\`, \`-d\`, \`-u\`, \
\`-i\`, \`-f\`, \`-s\`).","mutates":false,"name":"uniq","pipeable":"filter"}
`;
export const uniqTool: ToolSpec<Input> = toolSpec<Input>(UNIQ_META, [
  inputSchema,
  async function runTool(ctx: Ctx, input: Ro<Input>, io: Ro<IO>): ToolPromise {
    const { stream } = await readInputLines(ctx, { input, io });
    const output: string[] = await collectRows(input, stream);
    return newlineResult(output);
  },
]);
