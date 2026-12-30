import * as path from 'node:path';
import { CommandRoots as AddCommandRoots } from '@/tools/system/command/add/command-roots.js';
import { ExternalRoots as AddExternalRoots } from '@/tools/system/command/add/external-roots.js';
import { Rule as AddRule } from '@/tools/system/command/add/rule.js';
import { Rules as AddRules } from '@/tools/system/command/add/rules.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import { FsError } from '@/core/errors/fs-error.js';
import { HardDenyClasses } from '@/tools/system/command/guards/hard-deny-classes.js';
import { IsPolicyDocument } from '@/tools/system/command/guards/is-policy-document.js';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import type { RootsAdding as ProcagePolicyRootsAdding } from '@/tools/system/command/procage/policy/roots-adding.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Builds the procage policy document for one command input.
 */
export class Policy {
  private readonly commandRoots: Ro<ProcagePolicyRootsAdding>;

  private readonly externalRoots: AddExternalRoots;

  private readonly guard: IsPolicyDocument = new IsPolicyDocument();

  private readonly rules: AddRules;

  public constructor() {
    this.rules = new AddRules(new AddRule());
    this.commandRoots = new AddCommandRoots(this.rules);
    this.externalRoots = new AddExternalRoots(this.rules);
  }

  /**
   * Handles the exec roots operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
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

  /**
   * Writes the roots.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private static writeRoots(input: Ro<CagedInput>): string[] {
    return [
      input.tempDir,
      input.cwd,
      ...input.allowed.map((entry): string => entry.full),
    ];
  }

  /**
   * Builds the configured value.
   *
   * @param input The input argument.
   * @param presetJson The preset json input.
   * @returns The resulting value.
   */
  public build(input: Ro<CagedInput>, presetJson: unknown): ProcagePolicyDocument {
    let doc: ProcagePolicyDocument = this.policyDocument(presetJson);
    doc = this.rules.add(
      doc,
      'exec',
      Policy.execRoots(input),
    );
    doc = this.commandRoots.add(doc, input.commandPaths);
    doc = this.rules.add(
      doc,
      'write',
      Policy.writeRoots(input),
    );
    const rooted: ProcagePolicyDocument = this.externalRoots.add(doc, input.externalRoots);
    return this.externalRoots.addGlobs(rooted, input.externalGlobs);
  }

  /**
   * Handles the policy document operation.
   *
   * @param presetJson The preset json input.
   * @returns The resulting value.
   */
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
