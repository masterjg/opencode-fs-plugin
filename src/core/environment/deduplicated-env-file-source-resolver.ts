import * as path from 'node:path';
import type { Source as EnvFileSource } from '@/core/environment/env-file/source.js';
import type { StrictOptionEntryParser } from '@/core/environment/strict-option-entry-parser.js';

/** Resolves env-file options against a root and keeps the first index per path. */
export class DeduplicatedEnvFileSourceResolver {
  private readonly entriesParser: StrictOptionEntryParser;

  public constructor(entriesParser: StrictOptionEntryParser) {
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
