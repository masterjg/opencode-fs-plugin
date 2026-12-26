import * as path from 'node:path';
import {
  ONE,
  THREE,
  TWO,
  ZERO,
} from './numbers.js';
import type {
  PermissionRule,
  PermissionRules,
} from './permissions.js';
import { fs } from './runtime.js';
import { mapLimit } from './parallel.js';
import { NO_VALUE } from './absent.js';
import type { Ro } from './readonly.js';
import type { Stats } from 'node:fs';

type InfoRecord = Record<string, unknown>;
interface PermissionIdentity {
  readonly agent: string;
  readonly sessionID: string;
}
interface PermissionSources {
  readonly agent?: unknown;
  readonly location?: { readonly directory: string };
  readonly session?: unknown;
}
interface PermissionSource {
  readonly get: (input: Ro<InfoRecord>) => Promise<unknown>;
}
const isRecord = (value: unknown): value is InfoRecord => typeof value === 'object' && value !== null;
const isSource = (value: unknown): value is PermissionSource => isRecord(value) && typeof value.get === 'function';
type Effect = PermissionRule['effect'];
const isEffect = (value: unknown): value is Effect => value === 'allow' || value === 'ask' || value === 'deny';
const isPermissionRule = (value: unknown): value is PermissionRule => isRecord(value)
  && typeof value.action === 'string'
  && typeof value.resource === 'string'
  && isEffect(value.effect);
const rulesOf = function rulesOf(value: unknown): readonly PermissionRule[] {
  return Array.isArray(value) ? value.filter(isPermissionRule) : [];
};
const agentInput = function agentInput(
  sources: Ro<PermissionSources>,
  agent: string,
): Ro<InfoRecord> {
  const location: Ro<{ readonly directory: string }> | undefined = sources.location;
  return typeof location === 'undefined'
    ? { agentID: agent }
    : { agentID: agent, location: { directory: location.directory } };
};
const readSource = async function readSource(
  source: unknown,
  input: Ro<InfoRecord>,
): Promise<InfoRecord | undefined> {
  if (!isSource(source)) {
    return NO_VALUE;
  }
  try {
    const result: unknown = await source.get(input);
    if (!isRecord(result)) {
      return NO_VALUE;
    }
    return isRecord(result.data) ? result.data : result;
  } catch {
    return NO_VALUE;
  }
};
const readPermissionRules = async function readPermissionRules(
  sources: Ro<PermissionSources>,
  identity: Ro<PermissionIdentity>,
): Promise<PermissionRules> {
  const [agent, session]: readonly (InfoRecord | undefined)[] = await Promise.all([
    readSource(sources.agent, agentInput(sources, identity.agent)),
    readSource(sources.session, { sessionID: identity.sessionID }),
  ]);
  return [...rulesOf(agent?.permissions), ...rulesOf(session?.permissions)];
};
export const permissionRulesReader = function permissionRulesReader(
  sources: Ro<PermissionSources>,
): (identity: Ro<PermissionIdentity>) => Promise<PermissionRules> {
  return async (id: Ro<PermissionIdentity>): Promise<PermissionRules> => await readPermissionRules(sources, id);
};
const wildcardSource = function wildcardSource(pattern: string): string {
  let source: string = '^';
  for (const char of pattern) {
    if (char === '*') {
      source += '.*';
    } else if (char === '?') {
      source += '.';
    } else {
      source += char.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    }
  }
  return `${source}$`;
};
const matchesExternalAction = function matchesExternalAction(action: string): boolean {
  return new RegExp(wildcardSource(action), 'su').test('external_directory');
};
const suffixRoot = function suffixRoot(resource: string): string | undefined {
  if (resource === '*') {
    return '';
  }
  if (!resource.startsWith('/')) {
    return NO_VALUE;
  }
  if (resource.endsWith('/**')) {
    return resource.slice(ZERO, resource.length - THREE);
  }
  if (resource.endsWith('/*')) {
    return resource.slice(ZERO, resource.length - TWO);
  }
  return NO_VALUE;
};
const rootPattern = function rootPattern(resource: string): string | undefined {
  const prefix: string | undefined = suffixRoot(resource);
  if (typeof prefix === 'undefined' || prefix.includes('*') || prefix.includes('?')) {
    return NO_VALUE;
  }
  if (prefix.length === ZERO) {
    return '/';
  }
  const root: string = path.resolve(prefix);
  return root === prefix && root !== '/' ? prefix : NO_VALUE;
};
const literalPrefix = (resource: string): string => resource.replace(/[?*][\s\S]*$/u, '');
const pathOverlap = (left: string, right: string): boolean => left === '/' || right === '/'
  || left === right || left.startsWith(`${right}/`) || right.startsWith(`${left}/`);
const prefixOverlap = function prefixOverlap(prefix: string, root: string): boolean {
  if (prefix.length === ZERO) {
    return true;
  }
  const rooted: string = root === '/' ? '/' : `${root}/`;
  return rooted.startsWith(prefix) || prefix.startsWith(rooted);
};
const overlaps = function overlaps(root: string, resource: string): boolean {
  const other: string | undefined = rootPattern(resource);
  return typeof other === 'undefined'
    ? prefixOverlap(literalPrefix(resource), root)
    : pathOverlap(root, other);
};
const invalidates = (root: string, rule: PermissionRule): boolean => rule.effect !== 'allow'
  && overlaps(root, rule.resource);
const covered = (root: string, other: string): boolean => other !== root
  && (other === '/' || root.startsWith(`${other}/`));
const minimalRoots = function minimalRoots(roots: readonly string[]): readonly string[] {
  const unique: string[] = [...new Set(roots)].sort();
  return unique.filter((root: string): boolean => !unique.some((other: string): boolean => covered(root, other)));
};
const externalDirectoryRoots = function externalDirectoryRoots(rules: PermissionRules): readonly string[] {
  const relevant: readonly PermissionRule[] = rules.filter(
    (rule: PermissionRule): boolean => matchesExternalAction(rule.action),
  );
  const allowed: string[] = [];
  for (const [index, rule] of relevant.entries()) {
    if (rule.effect !== 'allow') {
      continue;
    }
    const root: string | undefined = rootPattern(rule.resource);
    if (typeof root === 'undefined') {
      continue;
    }
    const later: readonly PermissionRule[] = relevant.slice(index + ONE);
    if (later.some((candidate: PermissionRule): boolean => invalidates(root, candidate))) {
      continue;
    }
    allowed.push(root);
  }
  return minimalRoots(allowed);
};
const existingExternalRoots = async function existingExternalRoots(
  roots: readonly string[],
  concurrency: number,
): Promise<readonly string[]> {
  const checks: readonly (readonly [string, boolean])[] = await mapLimit(
    roots,
    concurrency,
    async (root: string): Promise<readonly [string, boolean]> => {
      try {
        const real: string = await fs.realpath(root);
        const stats: Stats = await fs.stat(real);
        return [root, real === root && stats.isDirectory()];
      } catch {
        return [root, false];
      }
    },
  );
  return checks.filter((entry: readonly [string, boolean]): boolean => entry[ONE])
    .map((entry: readonly [string, boolean]): string => entry[ZERO]);
};
export const rootsFromRules = async function rootsFromRules(
  rules: PermissionRules,
  concurrency: number,
): Promise<readonly string[]> {
  return await existingExternalRoots(externalDirectoryRoots(rules), concurrency);
};
