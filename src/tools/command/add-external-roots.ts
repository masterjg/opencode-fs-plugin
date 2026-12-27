import type { PolicyDocument } from './policy-document.js';
import type { PolicyRootsAdder } from './policy-roots-adder.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RulesAdder } from './rules-adder.js';

const ACCESS_MODES: readonly string[] = [
  'read',
  'write',
  'exec',
];

/** Adds read, write, and exec rules for every allowed external root. */
export class AddExternalRoots implements PolicyRootsAdder {
  private readonly modes: readonly string[] = ACCESS_MODES;

  private readonly rules: Ro<RulesAdder>;

  public constructor(rules: Ro<RulesAdder>) {
    this.rules = rules;
  }

  public add(doc: Ro<PolicyDocument>, roots: readonly string[]): void {
    for (const access of this.modes) {
      this.rules.add(
        doc,
        access,
        roots,
      );
    }
  }
}
