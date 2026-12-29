import type { Rule as PermissionRule } from './rule.js';

/** Ordered effective permission rules; the last matching rule wins. */
export type Rules = readonly PermissionRule[];
