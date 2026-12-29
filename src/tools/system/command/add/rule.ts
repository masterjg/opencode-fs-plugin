import * as path from 'node:path';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import type { Rule as ProcagePolicyRule } from '@/tools/system/command/procage/policy/rule.js';
import type { Ro } from '@/core/readonly/ro.js';

/** Adds one deduplicated access rule to a policy document. */
export class Rule {
  private readonly pathApi = path;

  public add(
    doc: Ro<ProcagePolicyDocument>,
    access: string,
    target: string,
  ): ProcagePolicyDocument {
    const subpath: string = this.pathApi.resolve(target);
    if (
      doc.fs.some((rule: Ro<ProcagePolicyRule>): boolean => rule.access === access
        && 'subpath' in rule.target
        && rule.target.subpath === subpath)
    ) {
      return doc;
    }
    return {
      ...doc,
      fs: [
        ...doc.fs,
        {
          access,
          target: { subpath },
        },
      ],
    };
  }

  public addGlob(
    doc: Ro<ProcagePolicyDocument>,
    access: string,
    glob: string,
  ): ProcagePolicyDocument {
    const normalized: string = this.pathApi.normalize(glob);
    if (
      doc.fs.some((rule: Ro<ProcagePolicyRule>): boolean => rule.access === access
        && 'glob' in rule.target
        && rule.target.glob === normalized)
    ) {
      return doc;
    }
    return {
      ...doc,
      fs: [
        ...doc.fs,
        {
          access,
          target: { glob: normalized },
        },
      ],
    };
  }
}
