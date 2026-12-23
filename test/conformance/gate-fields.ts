import {
  type Audit,
  hasField,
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

/** Formats a field-scoped problem string. */
const problem = (
  audit: Audit,
  field: string,
  suffix: string,
): string => `${audit.tool.name}.${field}: ${suffix}`;

/** Reports a problem when coverage is missing. */
const reportMissing = (audit: Audit, field: string, suffix: string, covered: boolean): void => {
  if (!covered) {
    audit.report(problem(
      audit,
      field,
      suffix,
    ));
  }
};

const isEmptyArray = (value: unknown): boolean => Array.isArray(value) && value.length === magic0;

const hasMinItems = (schema: JsonSchema): boolean => (schema.limits?.minItems ?? magic0) >= magic1;
const hasBoundedItems = (schema: JsonSchema): boolean => (schema.items?.limits?.minLength ?? magic0) >= magic1;
const isMultiEntry = (value: unknown): boolean => Array.isArray(value) && value.length >= magic2;

/** Audits empty-array, multi-entry and empty-entry array coverage. */
const arrayField = ({
  audit,
  field,
  schema,
}: Readonly<{
  audit: Audit;
  field: string;
  schema: JsonSchema;
}>): void => {
  if (schema.type !== 'array') {
    return;
  }
  if (hasMinItems(schema)) {
    reportMissing(
      audit,
      field,
      'no empty-array rejection',
      invalid(
        audit.cases,
        field,
        isEmptyArray,
      ),
    );
  }
  const arrays: readonly unknown[][] = values(audit.cases, field).filter((value: unknown): value is unknown[] =>
    Array.isArray(value));
  reportMissing(
    audit,
    field,
    'no multi-entry case',
    arrays.some(isMultiEntry),
  );
  if (hasBoundedItems(schema)) {
    reportMissing(
      audit,
      field,
      'no empty-entry rejection',
      invalid(
        audit.cases,
        field,
        isEmptyEntry,
      ),
    );
  }
};

/** Requires both boolean values in the observed set. */
const booleanField = (audit: Audit, field: string, seen: readonly unknown[]): void => {
  reportMissing(
    audit,
    field,
    'no true case',
    seen.includes(true),
  );
  reportMissing(
    audit,
    field,
    'no false case',
    seen.includes(false),
  );
};

/** Audits the minimum and maximum limits of a numeric field. */
const numericField = (field: string, schema: JsonSchema, audit: Audit): void => {
  const seen: unknown[] = values(audit.cases, field);
  const minimumValue: number | undefined = schema.limits?.minimum;
  if (minimumValue !== NO_VALUE) {
    reportMissing(
      audit,
      field,
      'no minimum value',
      seen.includes(minimumValue),
    );
    reportMissing(
      audit,
      field,
      'no below-minimum rejection',
      invalid(
        audit.cases,
        field,
        (value: unknown): boolean => typeof value === 'number' && value < minimumValue,
      ),
    );
  }
  const maximumValue: number | undefined = schema.limits?.maximum;
  if (maximumValue !== NO_VALUE) {
    reportMissing(
      audit,
      field,
      'no above-maximum rejection',
      invalid(
        audit.cases,
        field,
        (value: unknown): boolean => typeof value === 'number' && value > maximumValue,
      ),
    );
    reportMissing(
      audit,
      field,
      'no maximum value',
      seen.includes(maximumValue),
    );
  }
};

/** Requires empty-string rejection for bounded string fields. */
const stringField = (audit: Audit, schema: JsonSchema, field: string): void => {
  if ((schema.limits?.minLength ?? magic0) < magic1) {
    return;
  }
  reportMissing(
    audit,
    field,
    'no empty-string rejection',
    invalid(
      audit.cases,
      field,
      (value: unknown): boolean => value === '',
    ),
  );
};

/** Audits all declared properties of a tool schema. */
export const fields = (audit: Audit, properties: Readonly<Record<string, JsonSchema>>): void => {
  for (const [field, schema] of Object.entries(properties)) {
    reportMissing(
      audit,
      field,
      'no case exercises the field',
      audit.cases.some((item): boolean => hasField(item, field)),
    );
    const seen: unknown[] = values(audit.cases, field);
    if (schema.type === 'boolean') {
      booleanField(
        audit,
        field,
        seen,
      );
    }
    if (schema.type === 'string') {
      stringField(
        audit,
        schema,
        field,
      );
    }
    if (schema.type === 'integer') {
      numericField(
        field,
        schema,
        audit,
      );
    }
    literalsFor(
      seen,
      schema,
      audit,
      field,
    );
    arrayField({
      audit,
      field,
      schema,
    });
  }
};

/** Requires a missing-field rejection for each required property. */
export const required = (audit: Audit, requiredFields: readonly string[]): void => {
  for (const field of requiredFields) {
    reportMissing(
      audit,
      field,
      'no missing-field rejection',
      audit.cases.some((item): boolean => !hasField(item, field) && item.expect?.code === 'invalid'),
    );
  }
};

/** Requires rejection of unknown properties in closed schemas. */
export const unknown = (audit: Audit, closed: boolean): void => {
  if (!closed) {
    return;
  }
  const rejected: boolean = audit.cases.some(
    (item): boolean =>
      Object.keys(item.input).some((key: string): boolean => audit.tool.input.properties?.[key] === NO_VALUE)
      && item.expect?.code === 'invalid',
  );
  if (!rejected) {
    audit.report(`${audit.tool.name}: no unknown-property rejection`);
  }
};
