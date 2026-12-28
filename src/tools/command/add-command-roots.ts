import type { PolicyDocument } from './policy-document.js';
import type { PolicyRootsAdder } from './policy-roots-adder.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { RootsRuleAdder } from './roots-rule-adder.js';

/** Adds read and exec rules for every trusted command directory root. */
export class AddCommandRoots extends RootsRuleAdder implements PolicyRootsAdder {
  public add(doc: Ro<PolicyDocument>, roots: readonly string[]): void {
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
