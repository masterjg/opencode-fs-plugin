import type { PermissionRule } from './rule.js';

/** Ordered effective permission rules; the last matching rule wins. */
export type PermissionRules = readonly PermissionRule[];
