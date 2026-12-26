import * as path from 'node:path';
import { eachSequential } from './sequential.js';
import { projectRootOf } from './project-root.js';
import type { ResolvedTarget } from './sandbox.js';
import type { Ro } from './readonly.js';
import { ZERO } from './numbers.js';

export type PermissionContext = { readonly agent: string; readonly id: string }
  & { readonly messageID: string; readonly sessionID: string };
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
export type PermissionAssert = (input: Ro<PermissionAssertInput>) => Promise<void>;
export interface PermissionEntry {
  readonly boundary: string;
  readonly resource?: string;
  readonly target: ResolvedTarget;
}
export interface PermissionRule {
  readonly action: string;
  readonly effect: 'allow' | 'ask' | 'deny';
  readonly resource: string;
}
export type PermissionRules = readonly PermissionRule[];
export type PermissionRulesProvider = () => Promise<PermissionRules>;
const slash = function slash(value: string): string {
  return value.split(path.sep).join('/');
};
const unique = function unique(values: Ro<string[]>): string[] {
  return [...new Set(values)];
};
export class PermissionGate {
  private readonly action: string;

  private readonly assertPermission: PermissionAssert;

  private readonly context: PermissionContext;

  private readonly readRules: PermissionRulesProvider | undefined;

  private readonly sandboxResource: (full: string) => string;

  public constructor(
    context: PermissionContext,
    action: string,
    sandboxResource: (full: string) => string,
    assertPermission: PermissionAssert,
    readRules?: PermissionRulesProvider,
  ) {
    this.context = context;
    this.action = action;
    this.sandboxResource = sandboxResource;
    this.assertPermission = assertPermission;
    this.readRules = readRules;
  }

  public async assert(entries: Ro<readonly PermissionEntry[]>): Promise<void> {
    if (entries.length === ZERO) {
      await this.assertAction(['*']);
      return;
    }
    await this.assertExternal(entries);
    const resources: string[] = unique(
      entries.map((entry: Ro<PermissionEntry>): string => {
        if (entry.target.outside) {
          return slash(entry.target.full);
        }
        return entry.resource ?? this.sandboxResource(entry.target.full);
      }),
    );
    await this.assertAction(resources);
  }

  public async assertExternal(entries: Ro<readonly PermissionEntry[]>): Promise<void> {
    const external: PermissionEntry[] = entries.filter((entry: Ro<PermissionEntry>): boolean => entry.target.outside);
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

  public async assertTrusted(resources: readonly string[]): Promise<void> {
    await this.assertAction(resources.length === ZERO ? ['*'] : [...resources]);
  }

  public async rules(): Promise<PermissionRules> {
    return typeof this.readRules === 'undefined' ? [] : await this.readRules();
  }

  private async assertAction(resources: Ro<string[]>): Promise<void> {
    await this.assertPermission({
      ...this.base(),
      action: this.action,
      resources,
      save: [...resources],
    });
  }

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
      source: { ...{ id: this.context.id, messageID: this.context.messageID }, ...{ type: <const>'tool' } },
    };
  }
}
