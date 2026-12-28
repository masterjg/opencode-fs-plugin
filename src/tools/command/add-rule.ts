import * as path from 'node:path';
import type { ProcagePolicyDocument } from './procage-policy-document.js';
import type { ProcagePolicyRule } from './procage-policy-rule.js';
import type { ProcageRuleAdding } from './procage-rule-adding.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Adds one deduplicated access rule to a mutable policy document. */
export class AddRule implements ProcageRuleAdding {
  private readonly pathApi = path;

  public add(doc: Ro<ProcagePolicyDocument>, access: string, target: string): void {
    const subpath: string = this.pathApi.resolve(target);
    if (
      doc.fs.some((rule: Ro<ProcagePolicyRule>): boolean => rule.access === access && rule.target.subpath === subpath)
    ) {
      return;
    }
    doc.fs.push({
      access,
      target: { subpath },
    });
  }
}
