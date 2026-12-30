import type { AgentInfoQuery } from '@/core/permissions/agent-info-query.js';
import { hostPermissionRulesFixtures } from '@support/permissions/host-permission-rules-fixtures.js';
import { PermissionRulesReader as HostPermissionRulesReader } from '@/core/permissions/host/permission-rules-reader.js';
import type { InfoSnapshot as PermissionInfoSnapshot } from '@/core/permissions/info-snapshot.js';
import type { Rules as PermissionRules } from '@/core/permissions/rule/rules.js';
import type { SessionInfoSource } from '@/core/permissions/session-info-source.js';

const NON_CALLABLE_GETTER = 1;

/**
 * Reads the with location.
 *
 * @returns The resulting value.
 */
const readWithLocation = async (): Promise<{
  readonly calls: readonly string[];
  readonly rules: PermissionRules;
}> => {
  const calls: string[] = [];
  const sources = {
    agent: {
      /**
       * Gets the configured value.
       *
       * @param input The input argument.
       * @returns The resulting value.
       */
      get: async (input: unknown): Promise<PermissionInfoSnapshot> => {
        await Promise.resolve();
        calls.push(`agent:${JSON.stringify(input)}`);
        return { data: { permissions: hostPermissionRulesFixtures.mixedRules } };
      },
    },
    location: { directory: '/workspace' },
    session: {
      /**
       * Gets the configured value.
       *
       * @param input The input argument.
       * @returns The resulting value.
       */
      get: async (input: unknown): Promise<PermissionInfoSnapshot> => {
        await Promise.resolve();
        calls.push(`session:${JSON.stringify(input)}`);
        return { permissions: hostPermissionRulesFixtures.sessionRules };
      },
    },
  };
  const rules: PermissionRules = await new HostPermissionRulesReader(sources)
    .read(hostPermissionRulesFixtures.context);
  return { calls, rules };
};

/**
 * Reads the without location.
 *
 * @returns The resulting value.
 */
const readWithoutLocation = async (): Promise<{
  readonly empty: PermissionRules;
  readonly inputs: readonly AgentInfoQuery[];
  readonly rules: PermissionRules;
}> => {
  const inputs: AgentInfoQuery[] = [];
  const agent = {
    /**
     * Gets the configured value.
     *
     * @param input The input argument.
     * @returns The resulting value.
     */
    get: async (input: AgentInfoQuery): Promise<PermissionInfoSnapshot> => {
      await Promise.resolve();
      inputs.push(input);
      return { data: null, permissions: hostPermissionRulesFixtures.sessionRules };
    },
  };
  const rules: PermissionRules = await new HostPermissionRulesReader({ agent })
    .read(hostPermissionRulesFixtures.context);
  const empty: PermissionRules = await new HostPermissionRulesReader({})
    .read(hostPermissionRulesFixtures.context);
  return {
    empty,
    inputs,
    rules,
  };
};

/**
 * Handles the malformed session operation.
 *
 * @returns The resulting value.
 */
const malformedSession = (): SessionInfoSource => {
  const source: SessionInfoSource = {
    /**
     * Gets the configured value.
     *
     * @returns The resulting value.
     */
    get: async (): Promise<null> => {
      await Promise.resolve();
      return null;
    },
  };
  Reflect.set(
    source,
    'get',
    NON_CALLABLE_GETTER,
  );
  return source;
};

/**
 * Reads the malformed.
 *
 * @returns The resulting value.
 */
const readMalformed = async (): Promise<{
  readonly malformedRules: PermissionRules;
  readonly nullRules: PermissionRules;
  readonly rejectedRules: PermissionRules;
}> => {
  const malformed = {
    agent: null,
    session: malformedSession(),
  };
  const nullResult = {
    /**
     * Gets the configured value.
     *
     * @returns The resulting value.
     */
    get: async (): Promise<null> => {
      await Promise.resolve();
      return null;
    },
  };
  const rejecting = {
    /**
     * Gets the configured value.
     *
     * @returns The resulting value.
     */
    get: async (): Promise<never> => await Promise.reject(new Error('unavailable')),
  };
  const malformedRules: PermissionRules = await new HostPermissionRulesReader(malformed)
    .read(hostPermissionRulesFixtures.context);
  const nullRules: PermissionRules = await new HostPermissionRulesReader({ agent: nullResult })
    .read(hostPermissionRulesFixtures.context);
  const rejectedRules: PermissionRules = await new HostPermissionRulesReader({ session: rejecting })
    .read(hostPermissionRulesFixtures.context);
  return {
    malformedRules,
    nullRules,
    rejectedRules,
  };
};

/**
 * Shared host permission rules reader fixtures.
 */
export const hostPermissionRulesReaderSupport = {
  readMalformed,
  readWithLocation,
  readWithoutLocation,
  rules: {
    agent: hostPermissionRulesFixtures.validAgentRules,
    session: hostPermissionRulesFixtures.sessionRules,
  },
};
