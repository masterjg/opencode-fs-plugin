import { DeduplicatedEnvFileSourceResolver } from '@/core/environment/deduplicated-env-file-source-resolver.js';
import type { EnvFileSource } from '@/core/environment/env-file/env-file-source.js';
import type { EnvFileSourceResolver } from '@/core/environment/env-file-source-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StrictOptionEntryParser } from '@/core/environment/strict-option-entry-parser.js';

/** Resolves the plugin commandEnvFiles option into deduplicated sources. */
export class ResolveCommandEnvFiles implements EnvFileSourceResolver {
  private readonly resolver: Ro<EnvFileSourceResolver>;

  public constructor(entries: StrictOptionEntryParser) {
    this.resolver = new DeduplicatedEnvFileSourceResolver(entries);
  }

  public resolve(raw: unknown, projectRoot: string): readonly EnvFileSource[] {
    return this.resolver.resolve(
      raw,
      projectRoot,
    );
  }
}
