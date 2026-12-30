import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import type { RootsAdding as ProcagePolicyRootsAdding } from '@/tools/system/command/procage/policy/roots-adding.js';
import type { Ro } from '@/core/readonly/ro.js';
import { RootsRuleAdder } from '@/tools/system/command/guards/roots-rule-adder.js';

/**
 * Adds read and exec rules for every trusted command directory root.
 */
export class CommandRoots extends RootsRuleAdder implements ProcagePolicyRootsAdding {
  /**
   * Adds the configured value.
   *
   * @param doc The doc input.
   * @param roots The roots input.
   * @returns The resulting value.
   */
  public add(
    doc: Ro<ProcagePolicyDocument>,
    roots: readonly string[],
  ): ProcagePolicyDocument {
    const read: ProcagePolicyDocument = this.rules.add(
      doc,
      'read',
      roots,
    );
    return this.rules.add(
      read,
      'exec',
      roots,
    );
  }
}
