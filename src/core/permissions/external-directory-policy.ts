import type { PermissionRule } from './permission-rule.js';
import type { Ro } from '../support/readonly/ro.js';

/** Translates effective permission rules into allowed canonical directory roots. */
export interface ExternalDirectoryPolicy {
  readonly roots: (
    rules: Ro<readonly PermissionRule[]>,
    concurrency: number,
  ) => Promise<readonly string[]>;
}
