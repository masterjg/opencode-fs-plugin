import type { FileMetadataReader } from '@/core/fs/paths/file-metadata-reader.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';

/** Collaborators used by the metadata-backed copy plan validator. */
export interface MetadataCopyPlanValidatorDependencies {
  readonly metadata: Ro<FileMetadataReader>;
  readonly numbers: Ro<StatNumberConverter>;
}
