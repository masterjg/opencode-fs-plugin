import {
  type Audit,
  invalid,
  isEmptyEntry,
  type JsonSchema,
  literalsFor,
  values,
} from './gate-schema.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** One field audit target with its observed values. */
export interface FieldState {
  readonly audit: Audit;
  readonly field: string;
  readonly schema: JsonSchema;
  readonly seen: readonly unknown[];
}

type Predicate = (value: unknown) => boolean;
type LimitRow = readonly [suffix: string, predicate: Predicate];

const isEmptyArray = (value: unknown): boolean => Array.isArray(value) && value.length === mv('magic0');
const isEmptyString = (value: unknown): boolean => value === '';
const hasMultiple = (value: readonly unknown[]): boolean => value.length >= mv('magic2');

const MIN_ROWS = <const>{
  entry: ['no empty-entry rejection', isEmptyEntry],
  item: ['no empty-array rejection', isEmptyArray],
  string: ['no empty-string rejection', isEmptyString],
};

/** Reports a problem when coverage is missing. */
export const reportMissing = function reportMissing(
  audit: Audit,
  field: string,
  suffix: string,
  covered: boolean,
): void {
  if (!covered) {
    audit.report(`${audit.tool.name}.${field}: ${suffix}`);
  }
};

const auditInvalid = (
  state: FieldState,
  suffix: string,
  predicate: Predicate,
): void => {
  reportMissing(
    state.audit,
    state.field,
    suffix,
    invalid(
      state.audit.cases,
      state.field,
      predicate,
    ),
  );
};

const reportSeen = function reportSeen(
  state: FieldState,
  value: unknown,
  suffix: string,
): void {
  reportMissing(
    state.audit,
    state.field,
    suffix,
    state.seen.includes(value),
  );
};

const auditLimit = function auditLimit(
  state: FieldState,
  value: number | undefined,
  row: LimitRow,
): void {
  const limit: number = value ?? mv('magic0');
  if (limit < mv('magic1')) {
    return;
  }
  auditInvalid(
    state,
    row[mv('magic0')],
    row[mv('magic1')],
  );
};

const auditMaximum = function auditMaximum(
  state: FieldState,
  maximumValue: number,
): void {
  auditInvalid(
    state,
    'no above-maximum rejection',
    (value: unknown): boolean => typeof value === 'number' && value > maximumValue,
  );
  reportSeen(
    state,
    maximumValue,
    'no maximum value',
  );
};

const numericField = (state: FieldState): void => {
  const { maximum, minimum } = state.schema.limits ?? {};
  if (minimum !== NO_VALUE) {
    reportSeen(
      state,
      minimum,
      'no minimum value',
    );
    auditInvalid(
      state,
      'no below-minimum rejection',
      (value: unknown): boolean => typeof value === 'number' && value < minimum,
    );
  }
  if (maximum !== NO_VALUE) {
    auditMaximum(state, maximum);
  }
};

const booleanField = function booleanField(state: FieldState): void {
  const cases: readonly (readonly [string, boolean])[] = <const>[
    ['no true case', true],
    ['no false case', false],
  ];
  for (const [suffix, value] of cases) {
    reportSeen(
      state,
      value,
      suffix,
    );
  }
};

const stringField = function stringField(state: FieldState): void {
  auditLimit(
    state,
    state.schema.limits?.minLength,
    MIN_ROWS.string,
  );
};

/** Audits array minimum, multi-entry and empty-entry coverage. */
const arrayField = function arrayField(state: FieldState): void {
  const isArray: boolean = state.schema.type === 'array';
  if (!isArray) {
    return;
  }
  auditLimit(
    state,
    state.schema.limits?.minItems,
    MIN_ROWS.item,
  );
  const arrays: readonly (readonly unknown[])[] = values(state.audit.cases, state.field).filter(
    (value: unknown): value is readonly unknown[] => Array.isArray(value),
  );
  reportMissing(
    state.audit,
    state.field,
    'no multi-entry case',
    arrays.some(hasMultiple),
  );
  auditLimit(
    state,
    state.schema.items?.limits?.minLength,
    MIN_ROWS.entry,
  );
};

const TYPE_AUDITS: Readonly<Record<string, (state: FieldState) => void>> = {
  boolean: booleanField,
  integer: numericField,
  string: stringField,
};

/** Runs the type-specific audit and literal coverage for one field. */
export const fieldTypeAudits = function fieldTypeAudits(state: FieldState): void {
  const typeAudit = TYPE_AUDITS[state.schema.type ?? ''];
  if (typeAudit !== NO_VALUE) {
    typeAudit(state);
  }
  literalsFor(
    state.seen,
    state.schema,
    state.audit,
    state.field,
  );
  arrayField(state);
};
