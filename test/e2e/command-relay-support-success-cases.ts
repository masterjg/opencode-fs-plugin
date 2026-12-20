import * as fs from "node:fs/promises";
import * as path from "node:path";
import { copyTrueBinary, deniedCase, type Fixture, grantsByAction, type Outcome, type RelayCase, relayCaseOf, rulesFor } from "./command-relay-support-success-fixtures.js";
import { magic0, magic1 } from "../magic-numbers.js";
import { namedKey127, namedKey136, namedKey137, namedKey43, namedKey54, namedKey62 } from "../named-keys.js";
import { type PolicyRule, relayState } from "./command-relay-support-success-state.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { expect } from "vitest";
import { makeCommandPath } from "./command-support-cli-fixture.js";
import { runtimeEnv } from "../setup-runtime.js";
import { stringOf } from "../values.js";

/** Proxy variables and a canary the child must not inherit. */
const PROXY_ENV: Record<string, string> = ({ [namedKey43]: "must-not-reach-the-child", [namedKey54]: "http://proxy.example:8443", [namedKey127]: "http://proxy.example:8443" });

/** The verdict of an allowed flow. */
const ALLOWED = ({ reason: "allowed", verdict: magic1 });

/**
 * Builds a configured-path fixture for one real directory.
 *
 * @param prefix - Temporary directory prefix.
 * @returns The fixture.
 */
const singlePathFixture = async function singlePathFixture(prefix: string): Promise<Fixture> {
  const real: string = await makeCommandPath(prefix);
  return { options: { commandPaths: [real] }, paths: [real] };
};

/** Builds a symlinked command-path fixture. */
const symlinkFixture = async function symlinkFixture(): Promise<Fixture> {
  const realDir: string = await makeCommandPath("fs-command-link-path-");
  const realTargetDir: string = await makeCommandPath("fs-command-link-target-");
  await fs.symlink((path.relative((realDir), (await copyTrueBinary((realTargetDir))))), (path.join((realDir), ("fs-command-link"))));
  return { options: { commandPaths: [realDir] }, paths: [realDir, realTargetDir] };
};

/** The relay success table. */
const PROXY_CASE: RelayCase = relayCaseOf("passes only TMPDIR and proxy settings to the child", {
  env: PROXY_ENV,
  options: { grantNode: false },
  verify: async (): Promise<void> => { await Promise.resolve();
    const spawnEnv: DeepReadonly<Record<string, string>> | undefined = (relayState().spawnEnv);
    expect((spawnEnv)).toMatchObject(({ [namedKey54]: "http://proxy.example:8443", [namedKey62]: stringOf((spawnEnv?.[namedKey62]), (namedKey62)), [namedKey127]: "http://proxy.example:8443" }));
    expect((Object.keys((spawnEnv ?? {})))).not.toEqual((expect.arrayContaining(([namedKey43, "HOME", "PATH"]))));
  },
});

export const CASES: readonly RelayCase[] = ([
  relayCaseOf(("passes the relay endpoint and authorizes the named flow"), ({
    verify: async (outcome: DeepReadonly<Outcome>): Promise<void> => { await Promise.resolve();
      const options: DeepReadonly<Record<string, unknown>> | undefined = (relayState().options);
      const socketPath: string = (stringOf((options?.[namedKey136]), (namedKey136)));
      const runIdText: string = (stringOf((options?.[namedKey137]), (namedKey137)));
      expect((socketPath.length)).toBeGreaterThan((magic0));
      expect((runIdText)).toMatch((/^\d+$/u));
      expect(([relayState().decision, relayState().repeatDecision])).toEqual(([ALLOWED, ALLOWED]));
      expect((outcome.body)).toMatchObject(({ exitCode: magic0, network: true, networkHosts: ["registry.npmjs.org"], networkMode: "relay", stdout: "allowed" }));
      expect((outcome.body)).not.toHaveProperty(("networkReason"));
      expect((grantsByAction((outcome.result)).get(("fs_command_network")) ?? [])).toContain(("registry.npmjs.org"));
      expect((relayState().closed)).toBe((magic1));
      await expect((fs.access((socketPath)))).rejects.toThrow();
    },
  })),
  PROXY_CASE,
  relayCaseOf(("grants read and exec only for configured command paths"), ({
    fixture: async (): Promise<Fixture> => await singlePathFixture("fs-command-relay-paths-"),
    verify: async (outcome: DeepReadonly<Outcome>, fixture: DeepReadonly<Fixture>): Promise<void> => { await Promise.resolve();
      const real: string = (fixture.paths[magic0] ?? "");
      expect((new Set((rulesFor((real)).map(((rule: PolicyRule): string => rule.access)))))).toEqual((new Set((["read", "exec"]))));
      expect((outcome.body)).toMatchObject(({ exitCode: magic0 }));
      const childPath: string = ([...outcome.result.commandPaths, runtimeEnv().PATH ?? ""].filter(((entry: string): boolean => entry.length > magic0)).join((path.delimiter)));
      expect((relayState().spawnEnv?.PATH)).toBe((childPath));
    },
  })),
  relayCaseOf(("executes a symlink target without granting its directory read or write"), ({
    fixture: symlinkFixture,
    input: { command: "fs-command-link" },
    verify: async (outcome: DeepReadonly<Outcome>, fixture: DeepReadonly<Fixture>): Promise<void> => { await Promise.resolve();
      const [realDir = "", realTargetDir = ""] = (fixture.paths);
      expect((new Set((rulesFor((realDir)).map(((rule: PolicyRule): string => rule.access)))))).toEqual((new Set((["read", "exec"]))));
      // The resolved target's directory gets the existing exec rule needed to
      // Run it, but the option must not add read or write there.
      expect((new Set((rulesFor((realTargetDir)).map(((rule: PolicyRule): string => rule.access)))))).toEqual((new Set((["exec"]))));
      expect((outcome.body)).toMatchObject(({ exitCode: magic0 }));
    },
  })),
  relayCaseOf(("does not consult a legacy fs_exec_network rule"), ({
    options: { denyLegacyNetwork: true },
    verify: async (outcome: DeepReadonly<Outcome>): Promise<void> => { await Promise.resolve();
      // A policy that denies only the removed action must not block the flow:
      // The relay asks fs_command_network, never the old name.
      expect((relayState().decision)).toEqual((ALLOWED));
      expect((outcome.body)).toMatchObject(({ exitCode: magic0, network: true, networkHosts: ["registry.npmjs.org"], stdout: "allowed" }));
      expect((grantsByAction((outcome.result)).has(("fs_exec_network")))).toBe((false));
      expect((grantsByAction((outcome.result)).get(("fs_command_network")) ?? [])).toContain(("registry.npmjs.org"));
    },
  })),
  deniedCase(("denies the flow when fs_command_network rejects the resource"), (async (outcome: DeepReadonly<Outcome>): Promise<void> => { await Promise.resolve();
    expect((relayState().decision)).toEqual(({ reason: "permission denied by test", verdict: magic0 }));
    expect((outcome.body)).toMatchObject(({ exitCode: magic1, networkHosts: [], stdout: "denied" }));
    expect((grantsByAction((outcome.result)).get(("fs_command_network")) ?? [])).toContain(("registry.npmjs.org"));
  })),
]);
