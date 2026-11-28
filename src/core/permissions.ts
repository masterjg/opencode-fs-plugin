/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { ResolvedTarget } from "./sandbox.js";

export interface PermissionContext {
  readonly sessionID: string;
  readonly agent: string;
  readonly messageID: string;
  readonly id: string;
}

export interface PermissionAssertInput {
  sessionID: string;
  agent: string;
  source: { type: "tool"; messageID: string; id: string };
  action: string;
  resources: string[];
  save: string[];
}

export type PermissionAssert = (input: PermissionAssertInput) => Promise<void>;

export interface PermissionEntry {
  readonly target: ResolvedTarget;
  /** Absolute boundary directory for external_directory. */
  readonly boundary: string;
  /** Optional resource override; defaults to the sandbox-relative path. */
  readonly resource?: string;
}

/**
 * Asserts an action for one or more resolved targets. Internal targets use the
 * project-relative resource; external targets first require external_directory
 * on the absolute boundary, then the action on the absolute path.
 */
export class PermissionGate {
  /**
   *
   * @param {PermissionContext} context
   * @param {string} action
   * @param {(full: string) => string} sandboxResource
   * @param {PermissionAssert} assertPermission
   */
  constructor(
    private readonly context: PermissionContext,
    private readonly action: string,
    private readonly sandboxResource: (full: string) => string,
    private readonly assertPermission: PermissionAssert,
  ) {}

  /**
   * Assert an action on trusted tool-owned paths without an external gate.
   * An empty list is a deliberate wildcard request; any other list saves its
   * exact resources, so "allow always" never widens a specific host or path to
   * every resource of the action.
   *
   * @param {readonly string[]} resources
   * @returns {Promise<void>}
   */
  async assertTrusted(resources: readonly string[]): Promise<void> {
    await this.assertAction(resources.length === 0 ? ["*"] : [...resources]);
  }

  /**
   *
   * @param {readonly PermissionEntry[]} entries
   * @returns {Promise<void>}
   */
  async assert(entries: readonly PermissionEntry[]): Promise<void> {
    if (entries.length === 0) {
      await this.assertAction(["*"]);
      return;
    }

    await this.assertExternal(entries);

    const resources: string[] = unique(
      entries.map((entry: PermissionEntry) : string =>
        entry.target.outside
          ? slash(entry.target.full)
          : (entry.resource ?? this.sandboxResource(entry.target.full)),
      ),
    );
    await this.assertAction(resources);
  }

  /**
   * Assert only the external_directory boundary for targets outside the
   * project, without asserting this gate's action on their paths.
   *
   * @param {readonly PermissionEntry[]} entries
   * @returns {Promise<void>}
   */
  async assertExternal(entries: readonly PermissionEntry[]): Promise<void> {
    const external: PermissionEntry[] = entries.filter((entry: PermissionEntry) : boolean => entry.target.outside);
    const boundaries: Map<string, string[]> = new Map<string, string[]>();
    for (const entry of (((external as unknown as Iterable<PermissionEntry>) as unknown as Iterable<PermissionEntry>) as unknown as Iterable<PermissionEntry>)) {
      const dir: string = path.resolve(entry.boundary);
      const saves: string[] = boundaries.get(dir) ?? [];
      const repoRoot: string = await this.projectRootOf(dir);
      if (!saves.includes(repoRoot)) saves.push(repoRoot);
      boundaries.set(dir, saves);
    }

    for (const [dir, repoRoots] of (((boundaries as unknown as Iterable<[string, string[]]>) as unknown as Iterable<[string, string[]]>) as unknown as Iterable<[string, string[]]>)) {
      await this.assertPermission({
        ...this.base(),
        action: "external_directory",
        resources: [`${slash(dir)}/*`],
        save: repoRoots.map((root: string) : string => `${slash(root)}/*`),
      });
    }
  }

  /**
   * `save` mirrors the asserted resources so a persisted "allow always" rule
   * stays as narrow as the request. The only wildcard is the explicit `*` the
   * caller asked for (an empty-call default or a supplied wildcard).
   *
   * @param {string[]} resources
   * @returns {Promise<void>}
   */
  private async assertAction(resources: string[]): Promise<void> {
    await this.assertPermission({
      ...this.base(),
      action: this.action,
      resources,
      save: [...resources],
    });
  }

  /**
   *
   *
   * @returns {{ sessionID: string; agent: string; source: { type: "tool"; messageID: string; id: string; }; }}
   */
  private base(): { sessionID: string; agent: string; source: { type: "tool"; messageID: string; id: string; }; } {
    return {
      sessionID: this.context.sessionID,
      agent: this.context.agent,
      source: {
        type: "tool" as const,
        messageID: this.context.messageID,
        id: this.context.id,
      },
    };
  }

  /**
   *
   * @param {string} dir
   * @returns {Promise<string>}
   */
  private async projectRootOf(dir: string): Promise<string> {
    let current: string = dir;
    for (;;) {
      for (const marker of ((([".git", ".hg"] as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
        try {
          await fs.lstat(path.join(current, marker));
          return current;
        } catch {
          // keep walking up
        }
      }
      const parent: string = path.dirname(current);
      if (parent === current) return dir;
      current = parent;
    }
  }
}

function slash(value: string): string {
  return value.split(path.sep).join("/");
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
