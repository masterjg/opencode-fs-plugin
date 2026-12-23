import {
  type Audit,
  hasField,
  type JsonSchema,
  values,
} from './gate-schema.js';
import {
  type FieldState,
  fieldTypeAudits,
  reportMissing,
} from './gate-field-checks.js';
import type { ConformanceCase } from './types.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** Audits all declared properties of a tool schema. */
export const fields = function fields(
  audit: Audit,
  properties: Readonly<Record<string, JsonSchema>>,
): void {
  for (const [field, schema] of Object.entries(properties)) {
    reportMissing(
      audit,
      field,
      'no case exercises the field',
      audit.cases.some((item): boolean => hasField(item, field)),
    );
    const state: FieldState = {
      audit,
      field,
      schema,
      seen: values(audit.cases, field),
    };
    fieldTypeAudits(state);
  }
};

/** Requires a missing-field rejection for each required property. */
export const required = function required(audit: Audit, requiredFields: readonly string[]): void {
  for (const field of requiredFields) {
    reportMissing(
      audit,
      field,
      'no missing-field rejection',
      audit.cases.some((item): boolean => !hasField(item, field) && item.expect?.code === 'invalid'),
    );
  }
};

const rejectsUnknown = function rejectsUnknown(audit: Audit, item: DeepReadonly<ConformanceCase>): boolean {
  const hasUnknown: boolean = Object.keys(item.input).some(
    (key: string): boolean => audit.tool.input.properties?.[key] === NO_VALUE,
  );
  return hasUnknown && item.expect?.code === 'invalid';
};

/** Requires rejection of unknown properties in closed schemas. */
export const unknown = function unknown(audit: Audit, closed: boolean): void {
  if (!closed) {
    return;
  }
  const rejected: boolean = audit.cases.some((item): boolean => rejectsUnknown(audit, item));
  if (!rejected) {
    audit.report(`${audit.tool.name}: no unknown-property rejection`);
  }
};
