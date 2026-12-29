import type { Rule as AddRule } from '@/tools/system/command/add/rule.js';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';

import type { Ro } from '@/core/readonly/ro.js';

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
