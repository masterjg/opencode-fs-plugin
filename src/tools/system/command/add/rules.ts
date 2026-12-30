import type { Rule as AddRule } from '@/tools/system/command/add/rule.js';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Adds a list of targets as access rules through one rule writer.
 */
export class Rules {
  private readonly rule: AddRule;

  /**
   * Creates the rules instance.
   *
   * @param rule The rule input.
   */
  public constructor(rule: AddRule) {
    this.rule = rule;
  }

  /**
   * Adds the configured value.
   *
   * @param doc The doc input.
   * @param access The access input.
   * @param targets The targets input.
   * @returns The resulting value.
   */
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

  /**
   * Adds the globs.
   *
   * @param doc The doc input.
   * @param access The access input.
   * @param globs The globs input.
   * @returns The resulting value.
   */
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
