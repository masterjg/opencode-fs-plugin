import * as path from 'node:path';
import type { EnvFileSource } from './env-file/env-file-source.js';
import type { EnvFileSourceResolver } from './env-file-source-resolver.js';
import type { OptionEntryParser } from './option-entry-parser.js';
import type { Ro } from '../support/readonly/ro.js';

/** Resolves env-file options against a root and keeps the first index per path. */
export class DeduplicatedEnvFileSourceResolver implements EnvFileSourceResolver {
  private readonly entriesParser: Ro<OptionEntryParser>;

  public constructor(entriesParser: Ro<OptionEntryParser>) {
    this.entriesParser = entriesParser;
  }

  public resolve(raw: unknown, sandboxRoot: string): readonly EnvFileSource[] {
    const entries: readonly unknown[] = this.entriesParser.entries(
      raw,
      'commandEnvFiles must be an array of .env file paths.',
    );
    const seen: Set<string> = new Set<string>();
    const files: EnvFileSource[] = [];
    for (const [index, entry] of entries.entries()) {
      const candidate: string = this.entriesParser.string(entry, 'commandEnvFiles');
      const full: string = path.resolve(sandboxRoot, candidate);
      if (seen.has(full)) {
        continue;
      }
      seen.add(full);
      files.push({ index, path: full });
    }
    return files;
  }
}
