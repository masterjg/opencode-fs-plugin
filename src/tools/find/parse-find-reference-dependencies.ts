import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { FileMetadataReader } from '@/core/fs/paths/file-metadata-reader.js';
import type { FindTimeMatching } from './find-time-matching.js';
import type { RegexGroups } from '@/core/support/regex/regex-groups.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';

/** Collaborators required by the find reference resolver. */
export interface ParseFindReferenceDependencies {
  readonly identity: Ro<FileIdentityResolver>;
  readonly metadata: Ro<FileMetadataReader>;
  readonly numbers: Ro<StatNumberConverter>;
  readonly regexGroups: Ro<RegexGroups>;
  readonly times: Ro<FindTimeMatching>;
}
