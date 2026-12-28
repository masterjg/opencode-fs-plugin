import type { PolicyDocument } from './policy-document.js';
import type { PolicyRootsAdder } from './policy-roots-adder.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { RootsRuleAdder } from './roots-rule-adder.js';

const ACCESS_MODES: readonly string[] = [
  'read',
  'write',
  'exec',
];

/** Adds read, write, and exec rules for every allowed external root. */
export class AddExternalRoots extends RootsRuleAdder implements PolicyRootsAdder {
  private readonly modes: readonly string[] = ACCESS_MODES;

  public add(doc: Ro<PolicyDocument>, roots: readonly string[]): void {
    this.modes.forEach((access: string): void => {
      this.rules.add(
        doc,
        access,
        roots,
      );
    });
  }
}
