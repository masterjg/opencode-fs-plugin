import type { ProcagePolicyDocument } from './procage-policy-document.js';
import type { ProcagePolicyRootsAdding } from './procage-policy-roots-adding.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { RootsRuleAdder } from './roots-rule-adder.js';

/** Adds read and exec rules for every trusted command directory root. */
export class AddCommandRoots extends RootsRuleAdder implements ProcagePolicyRootsAdding {
  public add(doc: Ro<ProcagePolicyDocument>, roots: readonly string[]): void {
    this.rules.add(
      doc,
      'read',
      roots,
    );
    this.rules.add(
      doc,
      'exec',
      roots,
    );
  }
}
