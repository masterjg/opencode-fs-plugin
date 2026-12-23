import {
  type Audit,
  invalid,
  isEmptyEntry,
  type JsonSchema,
  literalsFor,
  values,
} from './gate-schema.js';
import {
  magic0,
  magic1,
  magic2,
} from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** One field audit target with its observed values. */
export interface FieldState {
  readonly audit: Audit;
  readonly field: string;
  readonly schema: JsonSchema;
  readonly seen: readonly unknown[];
}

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

const isEmptyArray = (value: unknown): boolean => Array.isArray(value) && value.length === magic0;

const isArrayValue = (value: unknown): value is unknown[] => Array.isArray(value);

const hasMinItems = (schema: JsonSchema): boolean => (schema.limits?.minItems ?? magic0) >= magic1;
const hasBoundedItems = (schema: JsonSchema): boolean => (schema.items?.limits?.minLength ?? magic0) >= magic1;
const isMultiEntry = (value: unknown): boolean => Array.isArray(value) && value.length >= magic2;

const auditMinItems = function auditMinItems(state: FieldState): void {
  if (!hasMinItems(state.schema)) {
    return;
  }
  reportMissing(
    state.audit,
    state.field,
    'no empty-array rejection',
    invalid(
      state.audit.cases,
      state.field,
      isEmptyArray,
    ),
  );
};

const auditBoundedItems = function auditBoundedItems(state: FieldState): void {
  if (!hasBoundedItems(state.schema)) {
    return;
  }
  reportMissing(
    state.audit,
    state.field,
    'no empty-entry rejection',
    invalid(
      state.audit.cases,
      state.field,
      isEmptyEntry,
    ),
  );
};

/** Audits empty-array, multi-entry and empty-entry array coverage. */
const arrayField = function arrayField(state: FieldState): void {
  if (state.schema.type !== 'array') {
    return;
  }
  auditMinItems(state);
  const arrays: readonly unknown[][] = values(state.audit.cases, state.field).filter(isArrayValue);
  reportMissing(
    state.audit,
    state.field,
    'no multi-entry case',
    arrays.some(isMultiEntry),
  );
  auditBoundedItems(state);
};

/** Requires both boolean values in the observed set. */
const booleanField = function booleanField(state: FieldState): void {
  reportMissing(
    state.audit,
    state.field,
    'no true case',
    state.seen.includes(true),
  );
  reportMissing(
    state.audit,
    state.field,
    'no false case',
    state.seen.includes(false),
  );
};

/** Requires empty-string rejection for bounded string fields. */
const stringField = function stringField(state: FieldState): void {
  if ((state.schema.limits?.minLength ?? magic0) < magic1) {
    return;
  }
  reportMissing(
    state.audit,
    state.field,
    'no empty-string rejection',
    invalid(
      state.audit.cases,
      state.field,
      (value: unknown): boolean => value === '',
    ),
  );
};

const auditMinimum = function auditMinimum(state: FieldState, minimumValue: number): void {
  reportMissing(
    state.audit,
    state.field,
    'no minimum value',
    state.seen.includes(minimumValue),
  );
  reportMissing(
    state.audit,
    state.field,
    'no below-minimum rejection',
    invalid(
      state.audit.cases,
      state.field,
      (value: unknown): boolean => typeof value === 'number' && value < minimumValue,
    ),
  );
};

const auditMaximum = function auditMaximum(state: FieldState, maximumValue: number): void {
  reportMissing(
    state.audit,
    state.field,
    'no above-maximum rejection',
    invalid(
      state.audit.cases,
      state.field,
      (value: unknown): boolean => typeof value === 'number' && value > maximumValue,
    ),
  );
  reportMissing(
    state.audit,
    state.field,
    'no maximum value',
    state.seen.includes(maximumValue),
  );
};

/** Audits the minimum and maximum limits of a numeric field. */
const numericField = function numericField(state: FieldState): void {
  const minimumValue: number | undefined = state.schema.limits?.minimum;
  if (minimumValue !== NO_VALUE) {
    auditMinimum(state, minimumValue);
  }
  const maximumValue: number | undefined = state.schema.limits?.maximum;
  if (maximumValue !== NO_VALUE) {
    auditMaximum(state, maximumValue);
  }
};

/** Runs the type-specific audit and literal coverage for one field. */
export const fieldTypeAudits = function fieldTypeAudits(state: FieldState): void {
  if (state.schema.type === 'boolean') {
    booleanField(state);
  }
  if (state.schema.type === 'string') {
    stringField(state);
  }
  if (state.schema.type === 'integer') {
    numericField(state);
  }
  literalsFor(
    state.seen,
    state.schema,
    state.audit,
    state.field,
  );
  arrayField(state);
};
