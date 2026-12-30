import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { CreationRequest as LinkCreationRequest } from '@/tools/filesystem/create/ln/link/creation-request.js';
import type { PathResolver as LinkPathResolver } from '@/tools/filesystem/create/ln/link/path-resolver.js';
import type { Source as LinkSource } from '@/tools/filesystem/create/ln/link/source.js';
import type { Input as LnInput } from '@/tools/filesystem/create/ln/input.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

/**
 * Runtime-backed hard and symbolic link installer.
 */
export class Installer extends RuntimeService {
  private readonly errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly resolver: LinkPathResolver;

  /**
   * Creates the installer instance.
   *
   * @param runtime The runtime input.
   * @param resolver The resolver input.
   */
  public constructor(runtime: Ro<Runtime>, resolver: LinkPathResolver) {
    super(runtime);
    this.resolver = resolver;
  }

  /**
   * Handles the permission entry operation.
   *
   * @param ctx The ctx input.
   * @param target The target input.
   * @returns The resulting value.
   */
  private static permissionEntry(ctx: Ro<RunContext>, target: Ro<ResolvedTarget>): PermissionEntry {
    return {
      boundary: path.dirname(target.full),
      resource: ctx.sandbox.resource(target.full),
      target,
    };
  }

  /**
   * Creates the all.
   *
   * @param request The request input.
   * @returns The resulting value.
   */
  public async createAll(request: Ro<LinkCreationRequest>): Promise<string[]> {
    const {
      ctx,
      destFull,
      input,
      joinInto,
      sourcePaths,
    } = request;
    const created: string[] = [];
    await ctx.tasks.eachSequential(sourcePaths, async (requested: string): Promise<void> => {
      const link: string = this.resolver.linkPathFor(
        requested,
        destFull,
        joinInto,
      );
      await this.install(
        ctx,
        requested,
        link,
        input,
      );
      created.push(link);
    });
    return created;
  }

  /**
   * Handles the install operation.
   *
   * @param ctx The ctx input.
   * @param requested The requested input.
   * @param link The link input.
   * @param input The input argument.
   */
  private async install(
    ctx: Ro<RunContext>,
    requested: string,
    link: string,
    input: Ro<LnInput>,
  ): Promise<void> {
    const linkTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(link);
    const entry: PermissionEntry = Installer.permissionEntry(ctx, linkTarget);
    const source: LinkSource = await this.resolver.sourceFor(
      ctx,
      requested,
      linkTarget.full,
      input,
    );
    const entries: PermissionEntry[] = [entry, ...source.entries];
    await ctx.permission.assert(entries);
    if (input.force ?? false) {
      await this.removeExisting(linkTarget.full);
    }
    await this.makeLink(
      linkTarget.full,
      source.text,
      input.symbolic ?? false,
    );
  }

  /**
   * Creates the link.
   *
   * @param full The full input.
   * @param text The text input.
   * @param symbolic The symbolic input.
   */
  private async makeLink(full: string, text: string, symbolic: boolean): Promise<void> {
    try {
      if (symbolic) {
        await this.runtime.fs.symlink(text, full);
        return;
      }
      await this.runtime.fs.link(text, full);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }

  /**
   * Removes the existing.
   *
   * @param full The full input.
   */
  private async removeExisting(full: string): Promise<void> {
    await this.runtime.fs.unlink(full).catch((error: unknown): void => {
      if (!this.errors.isMissing(error)) {
        throw this.errors.from(error);
      }
    });
  }
}
