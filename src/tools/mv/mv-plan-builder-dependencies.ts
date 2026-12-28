import type { CopyPlanValidating } from '@/tools/shared/copy/copy-plan-validating.js';
import type { FileMetadataReader } from '@/core/fs/paths/file-metadata-reader.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SubpathChecker } from '@/core/fs/paths/subpath-checker.js';

/** Collaborators used by the mv plan builder. */
export interface MvPlanBuilderDependencies {
  readonly metadata: Ro<FileMetadataReader>;
  readonly subpaths: Ro<SubpathChecker>;
  readonly support: Ro<CopyPlanValidating>;
}
