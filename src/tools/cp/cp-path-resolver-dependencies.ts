import type { FileMetadataReader } from '@/core/fs/paths/file-metadata-reader.js';
import type { InputAliasResolving } from '@/core/input/input-alias-resolving.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';

/** Collaborators used by the cp source resolver. */
export interface CpPathResolverDependencies {
  readonly aliases: Ro<InputAliasResolving>;
  readonly metadata: Ro<FileMetadataReader>;
  readonly numbers: Ro<StatNumberConverter>;
}
