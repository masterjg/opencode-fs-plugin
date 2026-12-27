import * as path from 'node:path';
import { AddCommandRoots } from './add-command-roots.js';
import { AddExternalRoots } from './add-external-roots.js';
import { AddRule } from './add-rule.js';
import { AddRules } from './add-rules.js';
import type { CagedInput } from './caged-input.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { HardDenyClasses } from './hard-deny-classes.js';
import { IsPolicyDocument } from './is-policy-document.js';
import type { PolicyBuilder } from './policy-builder.js';
import type { PolicyDocument } from './policy-document.js';
import type { PolicyDocumentGuard } from './policy-document-guard.js';
import type { PolicyRootsAdder } from './policy-roots-adder.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RulesAdder } from './rules-adder.js';

/** Builds the procage policy document for one command input. */
export class BuildPolicy implements PolicyBuilder {
  private readonly commandRoots: Ro<PolicyRootsAdder>;

  private readonly externalRoots: Ro<PolicyRootsAdder>;

  private readonly guard: Ro<PolicyDocumentGuard> = new IsPolicyDocument();

  private readonly rules: Ro<RulesAdder>;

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

  public build(input: Ro<CagedInput>, presetJson: unknown): PolicyDocument {
    const doc: PolicyDocument = this.policyDocument(presetJson);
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

  private policyDocument(presetJson: unknown): PolicyDocument {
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
