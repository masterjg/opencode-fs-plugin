import type { PermissionRule } from './permission-rule.js';

/** Ordered effective permission rules; the last matching rule wins. */
export type PermissionRules = readonly PermissionRule[];
