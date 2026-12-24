import {
  asRecord,
  decodeArray,
  hasFieldsOfType,
  optionalType,
  parseBase64Json,
  requireAt,
} from './fs-mutation-support-json.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import { errorOf, isRecord } from '../values.js';
import { type MutationContext, setup } from './fs-mutation-support-fixtures.js';
import { runSpec, type RunSpecOptions } from '../helpers.js';
import type { AnySpec } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { TOOLS } from '../../src/tool-registry.js';

type RejectHook = (context: DeepReadonly<MutationContext>) => void | Promise<void>;

interface RawReject {
  readonly before?: number;
  readonly code?: string;
  readonly contains?: string;
  readonly input: unknown;
  readonly name: string;
  readonly options?: unknown;
  readonly spec: string;
  readonly throws?: string;
  readonly verify: number;
}

interface RejectRow {
  before?: RejectHook;
  code?: string;
  contains?: string;
  input: unknown;
  name: string;
  options: DeepReadonly<RunSpecOptions>;
  spec: AnySpec;
  throws?: string;
  verify: RejectHook;
}

type RejectTable = Readonly<{
  readonly rows: readonly RawReject[];
  readonly title: string;
}>;

export type RejectHooks = Readonly<{
  readonly before: readonly RejectHook[];
  readonly verify: readonly RejectHook[];
}>;

const hasOptionalStrings = (value: Readonly<Record<string, unknown>>): boolean => optionalType(value.code, 'string')
  && optionalType(value.contains, 'string')
  && optionalType(value.throws, 'string');

const isRawReject = (value: unknown): value is RawReject => isRecord(value)
  && hasFieldsOfType(value, {
    name: 'string',
    spec: 'string',
    verify: 'number',
  })
  && optionalType(value.before, 'number')
  && hasOptionalStrings(value);

const specFor = (name: string): AnySpec => {
  const found: AnySpec | undefined = TOOLS.find((spec: AnySpec): boolean => spec.name === name);
  if (typeof found === 'undefined') {
    throw new Error(`missing reject tool: ${name}`);
  }
  return found;
};

const optionsOf = (value: unknown): DeepReadonly<RunSpecOptions> => {
  if (typeof value === 'undefined') {
    return {};
  }
  return asRecord(value, 'reject options');
};

const optionalFields = (raw: RawReject): Partial<RejectRow> => {
  const pairings: readonly (readonly ['code' | 'contains' | 'throws', unknown])[] = [
    ['code', raw.code],
    ['contains', raw.contains],
    ['throws', raw.throws],
  ];
  const fields: Partial<RejectRow> = {};
  for (const [key, value] of pairings) {
    if (typeof value === 'string') {
      fields[key] = value;
    }
  }
  return fields;
};

const resolveRow = (raw: RawReject, hooks: RejectHooks): RejectRow => {
  const row: RejectRow = {
    input: raw.input,
    name: raw.name,
    options: optionsOf(raw.options),
    spec: specFor(raw.spec),
    verify: requireAt(
      hooks.verify,
      raw.verify,
      'reject verify',
    ),
  };
  if (typeof raw.before === 'number') {
    row.before = requireAt(
      hooks.before,
      raw.before,
      'reject before',
    );
  }
  return Object.assign(row, optionalFields(raw));
};

const parseRejectTable = (text: string): RejectTable => {
  const parsed: Readonly<Record<string, unknown>> = asRecord(parseBase64Json(text), 'reject table');
  if (typeof parsed.title !== 'string') {
    throw new TypeError('invalid reject table');
  }
  const rows: RawReject[] = decodeArray(
    parsed.rows,
    isRawReject,
    'reject',
  );
  const table: RejectTable = {
    rows,
    title: parsed.title,
  };
  return table;
};

const runReject = async (row: DeepReadonly<RejectRow>): Promise<void> => {
  const context: MutationContext = await setup();
  if (row.before !== NO_VALUE) {
    await row.before(context);
  }
  if (row.throws === NO_VALUE) {
    const error: unknown = await runSpec(
      row.spec,
      row.input,
      context.sb,
      row.options,
    ).then(
      (): null => null,
      (caught: unknown): unknown => caught,
    );
    expect(error).toMatchObject({ code: row.code });
    if (row.contains !== NO_VALUE) {
      expect(errorOf(error).message).toContain(row.contains);
    }
  } else {
    await expect(runSpec(
      row.spec,
      row.input,
      context.sb,
      row.options,
    )).rejects.toThrow(row.throws);
  }
  await row.verify(context);
};

/** Registers one decoded rejection table against the mutation fixture. */
export const defineRejectSuite = ([text, hooks]: readonly [string, RejectHooks]): void => {
  const table: RejectTable = parseRejectTable(text);
  const rows: RejectRow[] = table.rows.map((raw: RawReject): RejectRow => resolveRow(raw, hooks));
  describe(table.title, (): void => {
    for (const row of rows) {
      const label: string = row.name;
      const body = async (): Promise<void> => await runReject(row);
      it(label, body);
    }
  });
};
