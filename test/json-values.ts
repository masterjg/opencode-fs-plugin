import type {
  CaseContext,
  CaseExpectation,
} from './cases.js';
import { ONE, ZERO } from '../src/core/numbers.js';
import { isRecord } from './values.js';

/** One before callback from a tool case expectation. */
export type BeforeHook = NonNullable<CaseExpectation['before']>;

/** One check callback from a tool case expectation. */
export type CheckHook = NonNullable<CaseExpectation['check']>;

/** One fixture setup callback. */
export type SetupHook = () => Promise<CaseContext>;

/** Hook arrays passed beside compact JSON test data. */
export interface HookSets {
  readonly before?: readonly BeforeHook[] | undefined;
  readonly check?: readonly CheckHook[] | undefined;
  readonly setup?: readonly SetupHook[] | undefined;
  readonly values?: readonly unknown[] | undefined;
}

type JsonRecord = Readonly<Record<string, unknown>>;
const NO_TAG: unique symbol = Symbol('no-tag');

const hookAt = function hookAt(items: readonly unknown[] | undefined, index: unknown): unknown {
  if (!Array.isArray(items) || typeof index !== 'number' || typeof items[index] === 'undefined') {
    throw new TypeError('missing test hook');
  }
  return items[index];
};

const HOOK_PROPS: Readonly<Record<string, keyof HookSets>> = {
  $before: 'before',
  $check: 'check',
  $setup: 'setup',
  $value: 'values',
};

const decodeHook = function decodeHook(value: JsonRecord, hooks: HookSets): unknown {
  const tag: string | undefined = Object.keys(HOOK_PROPS).find(
    (name: string): boolean => name in value,
  );
  if (typeof tag === 'undefined') {
    return NO_TAG;
  }
  const field: keyof HookSets | undefined = HOOK_PROPS[tag];
  return hookAt(typeof field === 'undefined' ? hooks.values : hooks[field], value[tag]);
};

const decodeRegexp = function decodeRegexp(parts: unknown): RegExp {
  const list: readonly unknown[] = Array.isArray(parts) ? parts : [];
  const source: unknown = list.at(ZERO);
  const flags: unknown = list.at(ONE);
  if (typeof source !== 'string' || typeof flags !== 'string') {
    throw new TypeError('invalid regexp tag');
  }
  return new RegExp(source, flags);
};

const decodeTagged = function decodeTagged(value: JsonRecord): unknown {
  if ('$regexp' in value) {
    return decodeRegexp(value.$regexp);
  }
  if ('$buffer' in value) {
    const encoded: unknown = value.$buffer;
    if (typeof encoded === 'string') {
      return Buffer.from(encoded, 'base64');
    }
    throw new TypeError('invalid buffer tag');
  }
  return NO_TAG;
};

const decodeObject = function decodeObject(
  value: JsonRecord,
  decode: (item: unknown) => unknown,
): JsonRecord {
  const entries: [string, unknown][] = Object.entries(value).map(
    ([key, item]: readonly [string, unknown]): [string, unknown] => [key, decode(item)],
  );
  return Object.fromEntries(entries);
};

/** Decodes recursively tagged values from compact JSON test data. */
export const decodeJsonValue = (value: unknown, hooks: HookSets): unknown => {
  if (Array.isArray(value)) {
    return value.map((item: unknown): unknown => decodeJsonValue(item, hooks));
  }
  if (!isRecord(value)) {
    return value;
  }
  const hook: unknown = decodeHook(value, hooks);
  const special: unknown = hook === NO_TAG ? decodeTagged(value) : hook;
  return special === NO_TAG
    ? decodeObject(value, (item: unknown): unknown => decodeJsonValue(item, hooks))
    : special;
};
