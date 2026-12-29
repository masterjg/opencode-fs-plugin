import type { Document as ProcagePolicyDocument } from '../procage/policy/document.js';
import type { RootsAdding as ProcagePolicyRootsAdding } from '../procage/policy/roots-adding.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { RootsRuleAdder } from '../guards/roots-rule-adder.js';

const ACCESS_MODES: readonly string[] = [
  'read',
  'write',
  'exec',
];

/** Adds read, write, and exec rules for every allowed external root. */
export class ExternalRoots extends RootsRuleAdder implements ProcagePolicyRootsAdding {
  private readonly modes: readonly string[] = ACCESS_MODES;

  public add(
    doc: Ro<ProcagePolicyDocument>,
    roots: readonly string[],
  ): ProcagePolicyDocument {
    return this.modes.reduce(
      (current: ProcagePolicyDocument, access: string): ProcagePolicyDocument => this.rules.add(
        current,
        access,
        roots,
      ),
      doc,
    );
  }

  /** Adds read, write, and exec glob rules for allowed external patterns. */
  public addGlobs(
    doc: Ro<ProcagePolicyDocument>,
    globs: readonly string[],
  ): ProcagePolicyDocument {
    return this.modes.reduce(
      (current: ProcagePolicyDocument, access: string): ProcagePolicyDocument => this.rules.addGlobs(
        current,
        access,
        globs,
      ),
      doc,
    );
  }
}
