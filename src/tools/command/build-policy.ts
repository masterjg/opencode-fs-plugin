import * as path from 'node:path';
import { AddCommandRoots } from './add-command-roots.js';
import { AddExternalRoots } from './add-external-roots.js';
import { AddRule } from './add-rule.js';
import { AddRules } from './add-rules.js';
import type { CagedInput } from './caged-input.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { HardDenyClasses } from './hard-deny-classes.js';
import { IsPolicyDocument } from './is-policy-document.js';
import type { ProcagePolicyBuilding } from './procage-policy-building.js';
import type { ProcagePolicyDocument } from './procage-policy-document.js';
import type { ProcagePolicyDocumentGuarding } from './procage-policy-document-guarding.js';
import type { ProcagePolicyRootsAdding } from './procage-policy-roots-adding.js';
import type { ProcageRulesAdding } from './procage-rules-adding.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds the procage policy document for one command input. */
export class BuildPolicy implements ProcagePolicyBuilding {
  private readonly commandRoots: Ro<ProcagePolicyRootsAdding>;

  private readonly externalRoots: Ro<ProcagePolicyRootsAdding>;

  private readonly guard: Ro<ProcagePolicyDocumentGuarding> = new IsPolicyDocument();

  private readonly rules: Ro<ProcageRulesAdding>;

  public constructor() {
    this.rules = new AddRules(new AddRule());
    this.commandRoots = new AddCommandRoots(this.rules);
    this.externalRoots = new AddExternalRoots(this.rules);
  }

  private static execRoots(input: Ro<CagedInput>): string[] {
    const execDirectory: string = path.dirname(process.execPath);
    return [
      path.dirname(input.executable.path),
      path.dirname(input.executable.real),
      execDirectory,
      path.resolve(execDirectory, '..'),
      path.resolve(path.dirname(input.executable.real), '..'),
    ];
  }

  private static writeRoots(input: Ro<CagedInput>): string[] {
    return [
      input.tempDir,
      input.cwd,
      ...input.allowed.map((entry): string => entry.full),
    ];
  }

  public build(input: Ro<CagedInput>, presetJson: unknown): ProcagePolicyDocument {
    const doc: ProcagePolicyDocument = this.policyDocument(presetJson);
    this.rules.add(
      doc,
      'exec',
      BuildPolicy.execRoots(input),
    );
    this.commandRoots.add(doc, input.commandPaths);
    this.rules.add(
      doc,
      'write',
      BuildPolicy.writeRoots(input),
    );
    this.externalRoots.add(doc, input.externalRoots);
    return doc;
  }

  private policyDocument(presetJson: unknown): ProcagePolicyDocument {
    if (!this.guard.isPolicyDocument(presetJson)) {
      throw new FsError('Invalid procage policy document.', 'unsupported');
    }
    return {
      ...presetJson,
      net: 'none',
      waive: new HardDenyClasses().classes,
    };
  }
}
