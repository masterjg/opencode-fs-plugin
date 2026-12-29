import type { ProcagePolicyDocument } from '../procage/policy/document.js';
import type { ProcagePolicyRootsAdding } from '../procage/policy/roots-adding.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { RootsRuleAdder } from '../guards/roots-rule-adder.js';

/** Adds read and exec rules for every trusted command directory root. */
export class AddCommandRoots extends RootsRuleAdder implements ProcagePolicyRootsAdding {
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
