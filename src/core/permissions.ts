import * as path from 'node:path';
import type { DeepReadonly } from './readonly.js';
import { eachSequential } from './sequential.js';
import { projectRootOf } from './project-root.js';
import type { ResolvedTarget } from './sandbox.js';
import { ZERO } from './numbers.js';

export interface PermissionContext {
  readonly agent: string;
  readonly id: string;
  readonly messageID: string;
  readonly sessionID: string;
}

export interface PermissionAssertInput {
  readonly action: string;
  readonly agent: string;
  readonly resources: readonly string[];
  readonly save: readonly string[];
  readonly sessionID: string;
  readonly source: {
    readonly id: string;
    readonly messageID: string;
    readonly type: 'tool';
  };
}

export type PermissionAssert = (input: DeepReadonly<PermissionAssertInput>) => Promise<void>;

export interface PermissionEntry {

  /** Absolute boundary directory for external_directory. */
  readonly boundary: string;

  /** Optional resource override; defaults to the sandbox-relative path. */
  readonly resource?: string;
  readonly target: ResolvedTarget;
}

/** Normalizes path separators to slashes. @param value - Path text. @returns Slash-separated text. */
const slash = function slash(value: string): string {
  return value.split(path.sep).join('/');
};

/** Deduplicates strings in first-seen order. @param values - Candidate values. @returns Unique values. */
const unique = function unique(values: DeepReadonly<string[]>): string[] {
  return [...new Set(values)];
};

/**
 * Asserts an action for one or more resolved targets.
 * Internal targets use the project-relative resource; external targets first
 * require external_directory on the absolute boundary, then the action on the
 * absolute path.
 */
export class PermissionGate {
  private readonly action: string;

  private readonly assertPermission: PermissionAssert;

  private readonly context: PermissionContext;

  private readonly sandboxResource: (full: string) => string;

  /**
   * Create a gate from its permission context.
   * @param context - Session context.
   * @param action - Action name.
   * @param sandboxResource - Resource mapper.
   * @param assertPermission - Assertion callback.
   */
  public constructor(
    context: PermissionContext,
    action: string,
    sandboxResource: (full: string) => string,
    assertPermission: PermissionAssert,
  ) {
    this.context = context;
    this.action = action;
    this.sandboxResource = sandboxResource;
    this.assertPermission = assertPermission;
  }

  /** @param entries - @returns */
  public async assert(entries: DeepReadonly<readonly PermissionEntry[]>): Promise<void> {
    if (entries.length === ZERO) {
      await this.assertAction(['*']);
      return;
    }

    await this.assertExternal(entries);

    const resources: string[] = unique(
      entries.map((entry: DeepReadonly<PermissionEntry>): string => {
        if (entry.target.outside) {
          return slash(entry.target.full);
        }
        return entry.resource ?? this.sandboxResource(entry.target.full);
      }),
    );
    await this.assertAction(resources);
  }

  /**
   * Assert only the external_directory boundary for targets outside the
   * project, without asserting this gate's action on their paths.
   * @param entries - Targets to check.
   * @returns Resolves when all external boundaries are asserted.
   */
  public async assertExternal(entries: DeepReadonly<readonly PermissionEntry[]>): Promise<void> {
    const external: PermissionEntry[] = entries.filter(
      (entry: DeepReadonly<PermissionEntry>): boolean => entry.target.outside,
    );
    const boundaries: Map<string, string[]> = new Map<string, string[]>();
    await eachSequential(external, async (entry): Promise<void> => {
      const dir: string = path.resolve(entry.boundary);
      const saves: string[] = boundaries.get(dir) ?? [];
      const repoRoot: string = await projectRootOf(dir);
      if (!saves.includes(repoRoot)) {
        saves.push(repoRoot);
      }
      boundaries.set(dir, saves);
    });

    await eachSequential(boundaries, async ([dir, repoRoots]): Promise<void> => {
      await this.assertPermission({
        ...this.base(),
        action: 'external_directory',
        resources: [`${slash(dir)}/*`],
        save: repoRoots.map((root: string): string => `${slash(root)}/*`),
      });
    });
  }

  /**
   * Assert an action on trusted tool-owned paths without an external gate.
   * An empty list is a deliberate wildcard request; any other list saves its
   * exact resources, so "allow always" never widens a specific host or path to
   * every resource of the action.
   * @param resources - Resources to assert.
   * @returns Resolves when the action is asserted.
   */
  public async assertTrusted(resources: readonly string[]): Promise<void> {
    await this.assertAction(resources.length === ZERO ? ['*'] : [...resources]);
  }

  /**
   * `save` mirrors the asserted resources so a persisted "allow always" rule
   * stays as narrow as the request. The only wildcard is the explicit `*` the
   * caller asked for (an empty-call default or a supplied wildcard).
   * @param resources - Resources to assert.
   * @returns Resolves when the action is asserted.
   */
  private async assertAction(resources: DeepReadonly<string[]>): Promise<void> {
    await this.assertPermission({
      ...this.base(),
      action: this.action,
      resources,
      save: [...resources],
    });
  }

  /** @returns */
  private base(): {
    agent: string;
    sessionID: string;
    source: {
      id: string;
      messageID: string;
      type: 'tool';
    };
  } {
    return {
      agent: this.context.agent,
      sessionID: this.context.sessionID,
      source: {
        id: this.context.id,
        messageID: this.context.messageID,
        type: <const>'tool',
      },
    };
  }
}
