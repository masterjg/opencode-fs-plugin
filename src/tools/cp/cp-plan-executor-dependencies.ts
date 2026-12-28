import type { CopyPlanValidating } from '@/tools/shared/copy/copy-plan-validating.js';
import type { FileMetadataReader } from '@/core/fs/paths/file-metadata-reader.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SubpathChecker } from '@/core/fs/paths/subpath-checker.js';
import type { TreeCopier } from '@/core/fs/copy/tree-copier.js';

/** Collaborators used by the cp plan executor. */
export interface CpPlanExecutorDependencies {
  readonly copier: Ro<TreeCopier>;
  readonly metadata: Ro<FileMetadataReader>;
  readonly subpaths: Ro<SubpathChecker>;
  readonly support: Ro<CopyPlanValidating>;
}
