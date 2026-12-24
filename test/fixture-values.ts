import type { CaseContext, CaseExpectation } from './cases.js';
import { isRecord, withProperty } from './values.js';
import { ONE, ZERO } from '../src/core/numbers.js';

/** One before callback from a tool case expectation. */
export type BeforeHook = NonNullable<CaseExpectation['before']>;

/** One check callback from a tool case expectation. */
export type CheckHook = NonNullable<CaseExpectation['check']>;

/** One fixture setup callback. */
export type SetupHook = () => Promise<CaseContext>;

/** Hook arrays passed beside declarative test fixture data. */
export interface HookSets {
  readonly before?: readonly BeforeHook[] | undefined;
  readonly check?: readonly CheckHook[] | undefined;
  readonly setup?: readonly SetupHook[] | undefined;
  readonly values?: readonly unknown[] | undefined;
}

type FixtureRecord = Readonly<Record<string, unknown>>;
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

const resolveHook = function resolveHook(value: FixtureRecord, hooks: HookSets): unknown {
  const tag: string | undefined = Object.keys(HOOK_PROPS).find(
    (name: string): boolean => name in value,
  );
  if (typeof tag === 'undefined') {
    return NO_TAG;
  }
  const field: keyof HookSets | undefined = HOOK_PROPS[tag];
  return hookAt(typeof field === 'undefined' ? hooks.values : hooks[field], value[tag]);
};

const resolveRegexp = function resolveRegexp(parts: unknown): RegExp {
  const list: readonly unknown[] = Array.isArray(parts) ? parts : [];
  const source: unknown = list.at(ZERO);
  const flags: unknown = list.at(ONE);
  if (typeof source !== 'string' || typeof flags !== 'string') {
    throw new TypeError('invalid regexp tag');
  }
  return new RegExp(source, flags);
};

const resolveTagged = function resolveTagged(value: FixtureRecord): unknown {
  if ('$regexp' in value) {
    return resolveRegexp(value.$regexp);
  }
  return NO_TAG;
};

const resolveObject = function resolveObject(
  value: FixtureRecord,
  resolve: (item: unknown) => unknown,
): FixtureRecord {
  const entries: [string, unknown][] = Object.entries(value).map(
    ([key, item]: readonly [string, unknown]): [string, unknown] => [key, resolve(item)],
  );
  return Object.fromEntries(entries);
};

/** Builds declarative suite data from its title and case list. */
export const fixtureSuite = (
  title: string,
  cases: readonly unknown[],
): Readonly<{ readonly cases: readonly unknown[]; readonly title: string }> => ({ cases, title });

/** References one indexed value hook in declarative fixture data. */
export const hookValue = (index: number): Readonly<Record<string, number>> => withProperty('$value', index);

/** References one indexed setup hook in declarative fixture data. */
export const hookSetup = (index: number): Readonly<Record<string, number>> => withProperty('$setup', index);

/** Builds a declarative expectation from plain hooks plus before/check references. */
export const stateExpect = ({
  before,
  check,
  ...rest
}: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> => ({
  ...rest,
  ...typeof before === 'undefined' ? {} : { before: withProperty('$before', before) },
  ...typeof check === 'undefined' ? {} : { check: withProperty('$check', check) },
});

/** Resolves hook and regexp references in declarative fixture data. */
export const resolveFixtureValue = (value: unknown, hooks: HookSets): unknown => {
  if (Array.isArray(value)) {
    return value.map((item: unknown): unknown => resolveFixtureValue(item, hooks));
  }
  if (!isRecord(value)) {
    return value;
  }
  const hook: unknown = resolveHook(value, hooks);
  const special: unknown = hook === NO_TAG ? resolveTagged(value) : hook;
  return special === NO_TAG
    ? resolveObject(value, (item: unknown): unknown => resolveFixtureValue(item, hooks))
    : special;
};
