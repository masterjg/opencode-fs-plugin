import * as os from 'node:os';
import { isRecord, withProperty } from '../values.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { ZERO } from '../../src/core/numbers.js';

/** Runtime token values shared by one session. */
export interface RuntimeTokens {
  base: string;
  job: string;
  tlsBase: string;
}

/** Resolution context for one manifest value. */
interface ResolveContext {
  readonly root: string;
  readonly tokens: DeepReadonly<RuntimeTokens>;
}

/** Exact numeric runtime tokens. */
const NUMERIC_TOKENS: Readonly<Record<string, number>> = {
  ...{ ...withProperty('{{gid}}', process.getgid?.() ?? ZERO), ...withProperty('{{pid}}', process.pid) },
  ...{ ...withProperty('{{uid}}', process.getuid?.() ?? ZERO) },
};

/** Replaces runtime tokens in a string. */
export const resolveString = function resolveString(value: string, context: DeepReadonly<ResolveContext>): string {
  const entries: Record<string, string> = {
    ...{
      ...withProperty('{{base}}', context.tokens.base),
      ...withProperty('{{gidText}}', String(process.getgid?.() ?? ZERO)),
    },
    ...{ ...withProperty('{{job}}', context.tokens.job), ...withProperty('{{root}}', context.root) },
    ...{
      ...withProperty('{{tlsBase}}', context.tokens.tlsBase),
      ...withProperty('{{uidText}}', String(process.getuid?.() ?? ZERO)),
    },
    ...{ ...withProperty('{{user}}', os.userInfo().username) },
  };
  return Object.entries(entries).reduce(
    (text: string, [token, replacement]: readonly [string, string]): string => text.replaceAll(token, replacement),
    value,
  );
};

/** Recursively resolves runtime tokens in a manifest value. */
export const resolveTokens = function resolveTokens(value: unknown, context: DeepReadonly<ResolveContext>): unknown {
  if (typeof value === 'string') {
    return NUMERIC_TOKENS[value] ?? resolveString(value, context);
  }
  if (Array.isArray(value)) {
    return value.map((entry: unknown): unknown => resolveTokens(entry, context));
  }
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]: readonly [string, unknown]): [string, unknown] => [
        key,
        resolveTokens(entry, context),
      ]),
    );
  }
  return value;
};
