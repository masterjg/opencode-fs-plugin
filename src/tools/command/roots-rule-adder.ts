import type { PolicyDocument } from './policy-document.js';
import type { PolicyRootsAdder } from './policy-roots-adder.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RulesAdder } from './rules-adder.js';

/** Base for root policy adders backed by a shared rule adder. */
export abstract class RootsRuleAdder implements PolicyRootsAdder {
  protected readonly rules: Ro<RulesAdder>;

  public constructor(rules: Ro<RulesAdder>) {
    this.rules = rules;
  }

  public abstract add(doc: Ro<PolicyDocument>, roots: readonly string[]): void;
}
