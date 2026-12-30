import * as path from 'node:path';
import type { Gate as BasePermissionGate } from '@/core/permissions/gate/gate.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { HostPermissionRequester } from '@/core/permissions/host/host-permission-requester.js';
import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { Services as PermissionGateServices } from '@/core/permissions/gate/services.js';
import type { Rules as PermissionRules } from '@/core/permissions/rule/rules.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

/**
 * Permission gate that delegates assertions to the OpenCode host.
 */
export class PermissionGate implements BasePermissionGate {
  private readonly action: string;

  private readonly context: Ro<PermissionContext>;

  private readonly requester: HostPermissionRequester;

  private readonly services: Ro<PermissionGateServices>;

  /**
   * Creates the permission gate instance.
   *
   * @param context The context input.
   * @param action The action input.
   * @param services The services input.
   */
  public constructor(
    context: Ro<PermissionContext>,
    action: string,
    services: Ro<PermissionGateServices>,
  ) {
    this.action = action;
    this.context = context;
    this.requester = new HostPermissionRequester(context, services);
    this.services = services;
  }

  /**
   * Asserts the configured value.
   *
   * @param entries The entries input.
   */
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

  /**
   * Asserts the external.
   *
   * @param entries The entries input.
   */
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

  /**
   * Asserts the trusted.
   *
   * @param resources The resources input.
   */
  public async assertTrusted(resources: readonly string[]): Promise<void> {
    await this.assertAction(resources.length === CollectionSizes.empty ? ['*'] : [...resources]);
  }

  /**
   * Handles the rules operation.
   *
   * @returns The resulting value.
   */
  public async rules(): Promise<PermissionRules> {
    const reader = this.services.rulesReader;
    return typeof reader === 'undefined' ? [] : await reader.read(this.context);
  }

  /**
   * Asserts the action.
   *
   * @param resources The resources input.
   */
  private async assertAction(resources: readonly string[]): Promise<void> {
    await this.requester.request(
      this.action,
      resources,
      [...resources],
    );
  }

  /**
   * Asserts the boundaries.
   *
   * @param entries The entries input.
   * @param index The index input.
   */
  private async assertBoundaries(
    entries: readonly (readonly [string, readonly string[]])[],
    index: number,
  ): Promise<void> {
    const entry: readonly [string, readonly string[]] | undefined = entries[index];
    if (typeof entry === 'undefined') {
      return;
    }
    const [dir, roots] = entry;
    await this.requester.request(
      'external_directory',
      [`${HostPermissionRequester.slash(dir)}/*`],
      roots.map((root: string): string => `${HostPermissionRequester.slash(root)}/*`),
    );
    await this.assertBoundaries(entries, index + SequenceIndexes.next);
  }

  /**
   * Collects the boundaries.
   *
   * @param entries The entries input.
   * @param index The index input.
   * @param boundaries The boundaries input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the entry resource operation.
   *
   * @param entry The entry input.
   * @returns The resulting value.
   */
  private entryResource(entry: Ro<PermissionEntry>): string {
    if (entry.target.outside) {
      return HostPermissionRequester.slash(entry.target.full);
    }
    return entry.resource ?? this.services.sandboxResource(entry.target.full);
  }
}
