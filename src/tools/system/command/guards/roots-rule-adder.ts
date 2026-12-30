import type { Rules as AddRules } from '@/tools/system/command/add/rules.js';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import type { RootsAdding as ProcagePolicyRootsAdding } from '@/tools/system/command/procage/policy/roots-adding.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Base for root policy adders backed by a shared rule adder.
 */
export abstract class RootsRuleAdder implements ProcagePolicyRootsAdding {
  protected readonly rules: AddRules;

  /**
   * Creates the roots rule adder instance.
   *
   * @param rules The rules input.
   */
  public constructor(rules: AddRules) {
    this.rules = rules;
  }

  public abstract add(
    doc: Ro<ProcagePolicyDocument>,
    roots: readonly string[],
  ): ProcagePolicyDocument;
}
