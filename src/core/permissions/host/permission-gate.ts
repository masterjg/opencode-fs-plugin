import * as path from 'node:path';
import type { Gate as BasePermissionGate } from '@/core/permissions/gate/gate.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { AssertInput as PermissionAssertInput } from '@/core/permissions/assert-input.js';
import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { Services as PermissionGateServices } from '@/core/permissions/gate/services.js';
import type { Rules as PermissionRules } from '@/core/permissions/rule/rules.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

interface PermissionCaller {
  readonly agent: string;
  readonly sessionID: string;
  readonly source: {
    readonly id: string;
    readonly messageID: string;
    readonly type: 'tool';
  };
}

/** Permission gate that delegates assertions to the OpenCode host. */
export class PermissionGate implements BasePermissionGate {
  private readonly action: string;

  private readonly context: Ro<PermissionContext>;

  private readonly services: Ro<PermissionGateServices>;

  public constructor(
    context: Ro<PermissionContext>,
    action: string,
    services: Ro<PermissionGateServices>,
  ) {
    this.action = action;
    this.context = context;
    this.services = services;
  }

  private static slash(value: string): string {
    return value.split(path.sep).join('/');
  }

  public async assert(entries: Ro<readonly PermissionEntry[]>): Promise<void> {
    if (entries.length === CollectionSizes.empty) {
      await this.assertAction(['*']);
      return;
    }
    await this.assertExternal(entries);
    const resources: string[] = [
      ...new Set(entries.map(
        (entry: Ro<PermissionEntry>): string => this.entryResource(entry),
      )),
    ];
    await this.assertAction(resources);
  }

  public async assertExternal(entries: Ro<readonly PermissionEntry[]>): Promise<void> {
    const external: readonly Ro<PermissionEntry>[] = entries.filter(
      (entry: Ro<PermissionEntry>): boolean => entry.target.outside,
    );

    const boundaries: ReadonlyMap<string, readonly string[]> = await this.collectBoundaries(
      external,
      SequenceIndexes.first,
      new Map<string, readonly string[]>(),
    );
    await this.assertBoundaries([...boundaries.entries()], SequenceIndexes.first);
  }

  public async assertTrusted(resources: readonly string[]): Promise<void> {
    await this.assertAction(resources.length === CollectionSizes.empty ? ['*'] : [...resources]);
  }

  public async rules(): Promise<PermissionRules> {
    const reader = this.services.rulesReader;
    return typeof reader === 'undefined' ? [] : await reader.read(this.context);
  }

  private async assertAction(resources: readonly string[]): Promise<void> {
    await this.request(
      this.action,
      resources,
      [...resources],
    );
  }

  private async assertBoundaries(
    entries: readonly (readonly [string, readonly string[]])[],
    index: number,
  ): Promise<void> {
    const entry: readonly [string, readonly string[]] | undefined = entries[index];
    if (typeof entry === 'undefined') {
      return;
    }
    const [dir, roots] = entry;
    await this.request(
      'external_directory',
      [`${PermissionGate.slash(dir)}/*`],
      roots.map((root: string): string => `${PermissionGate.slash(root)}/*`),
    );
    await this.assertBoundaries(entries, index + SequenceIndexes.next);
  }

  private base(): PermissionCaller {
    return {
      agent: this.context.agent,
      sessionID: this.context.sessionID,
      source: {
        id: this.context.id,
        messageID: this.context.messageID,
        type: 'tool',
      },
    };
  }

  private async collectBoundaries(
    entries: readonly Ro<PermissionEntry>[],
    index: number,
    boundaries: Ro<ReadonlyMap<string, readonly string[]>>,
  ): Promise<ReadonlyMap<string, readonly string[]>> {
    const entry: Ro<PermissionEntry> | undefined = entries[index];
    if (typeof entry === 'undefined') {
      return boundaries;
    }
    const dir: string = path.resolve(entry.boundary);

    const saves: readonly string[] = boundaries.get(dir) ?? [];

    const repoRoot: string = await this.services.projectRootLocator.find(dir);

    const nextSaves: readonly string[] = saves.includes(repoRoot) ? saves : [...saves, repoRoot];

    const next: Map<string, readonly string[]> = new Map<string, readonly string[]>(boundaries);
    next.set(dir, nextSaves);
    return await this.collectBoundaries(
      entries,
      index + SequenceIndexes.next,
      next,
    );
  }

  private entryResource(entry: Ro<PermissionEntry>): string {
    if (entry.target.outside) {
      return PermissionGate.slash(entry.target.full);
    }
    return entry.resource ?? this.services.sandboxResource(entry.target.full);
  }

  private async request(
    action: string,
    resources: readonly string[],
    save: readonly string[],
  ): Promise<void> {
    const caller: PermissionCaller = this.base();

    const input: PermissionAssertInput = {
      action,
      agent: caller.agent,
      resources,
      save,
      sessionID: caller.sessionID,
      source: caller.source,
    };
    await this.services.assertPermission.assert(input);
  }
}
