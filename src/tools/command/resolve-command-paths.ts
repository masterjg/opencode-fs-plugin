import type { CommandPathResolver } from '@/core/environment/command-path-resolver.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { StrictOptionEntryParser } from '@/core/environment/strict-option-entry-parser.js';
import { TrustedCommandPathResolver } from '@/core/environment/trusted-command-path-resolver.js';

/** Resolves the plugin commandPaths option through the trusted path resolver. */
export class ResolveCommandPaths implements CommandPathResolver {
  private readonly resolver: Ro<CommandPathResolver>;

  public constructor(
    runtime: Ro<Runtime>,
    entries: StrictOptionEntryParser,
    errors: Ro<ErrorNormalizer>,
  ) {
    this.resolver = new TrustedCommandPathResolver({
      entries,
      errors,
      runtime,
    });
  }

  public async resolve(
    raw: unknown,
    sandboxRoot: string,
    concurrency: number,
  ): Promise<readonly string[]> {
    return await this.resolver.resolve(
      raw,
      sandboxRoot,
      concurrency,
    );
  }
}
