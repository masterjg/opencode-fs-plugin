import type { Rule as AddRule } from './rule.js';
import type { Document as ProcagePolicyDocument } from '../procage/policy/document.js';

import type { Ro } from '@/core/support/readonly/ro.js';

/** Adds a list of targets as access rules through one rule writer. */
export class Rules {
  private readonly rule: AddRule;

  public constructor(rule: AddRule) {
    this.rule = rule;
  }

  public add(
    doc: Ro<ProcagePolicyDocument>,
    access: string,
    targets: readonly string[],
  ): ProcagePolicyDocument {
    let current: ProcagePolicyDocument = doc;
    for (const target of targets) {
      current = this.rule.add(
        current,
        access,
        target,
      );
    }
    return current;
  }

  public addGlobs(
    doc: Ro<ProcagePolicyDocument>,
    access: string,
    globs: readonly string[],
  ): ProcagePolicyDocument {
    let current: ProcagePolicyDocument = doc;
    for (const glob of globs) {
      current = this.rule.addGlob(
        current,
        access,
        glob,
      );
    }
    return current;
  }
}
