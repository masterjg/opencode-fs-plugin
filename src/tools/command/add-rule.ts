import * as path from 'node:path';
import type { PolicyDocument } from './policy-document.js';
import type { PolicyRule } from './policy-rule.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RuleAdder } from './rule-adder.js';

/** Adds one deduplicated access rule to a mutable policy document. */
export class AddRule implements RuleAdder {
  private readonly pathApi = path;

  public add(doc: Ro<PolicyDocument>, access: string, target: string): void {
    const subpath: string = this.pathApi.resolve(target);
    if (
      doc.fs.some((rule: Ro<PolicyRule>): boolean => rule.access === access && rule.target.subpath === subpath)
    ) {
      return;
    }
    doc.fs.push({
      access,
      target: { subpath },
    });
  }
}
