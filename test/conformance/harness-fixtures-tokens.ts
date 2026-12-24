import * as os from 'node:os';
import {
  namedKey173,
  namedKey174,
  namedKey175,
  namedKey176,
  namedKey177,
  namedKey178,
  namedKey179,
  namedKey180,
  namedKey181,
  namedKey182,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { isRecord } from '../values.js';
import { mv } from '../magic-numbers.js';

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
  ...{ [namedKey175]: process.getgid?.() ?? mv('magic0'), [namedKey177]: process.pid },
  ...{ [namedKey181]: process.getuid?.() ?? mv('magic0') },
};

/** Replaces runtime tokens in a string. */
export const resolveString = function resolveString(value: string, context: DeepReadonly<ResolveContext>): string {
  const entries: Record<string, string> = {
    ...{ [namedKey173]: context.tokens.base, [namedKey174]: String(process.getgid?.() ?? mv('magic0')) },
    ...{ [namedKey176]: context.tokens.job, [namedKey178]: context.root },
    ...{ [namedKey179]: context.tokens.tlsBase, [namedKey180]: String(process.getuid?.() ?? mv('magic0')) },
    ...{ [namedKey182]: os.userInfo().username },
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
