import type { Ro } from '@/core/support/readonly/ro.js';
import type { SedApplying } from './sed-applying.js';
import type { SedSubstitution } from './sed-substitution.js';

const NEWLINE = '\n';
const GLOBAL_FLAG = 'g';

/** Applies parsed sed substitutions to text lines. */
export class ApplySedCommand implements SedApplying {
  private readonly globalFlag: string = GLOBAL_FLAG;

  private readonly newline: string = NEWLINE;

  /** Applies substitutions to text while honoring print and quiet flags. */
  public transform(
    text: string,
    substitutions: Ro<readonly SedSubstitution[]>,
    quiet: boolean,
  ): string {
    const trailing: boolean = text.endsWith(this.newline);
    const rows: string[] = text.split(this.newline);
    if (trailing) {
      rows.pop();
    }
    const output: string[] = [];
    for (const row of rows) {
      output.push(...this.transformRow(
        row,
        substitutions,
        quiet,
      ));
    }
    return this.joinOutput(output, trailing);
  }

  private applySubstitution(line: string, substitution: Ro<SedSubstitution>): string {
    if (substitution.global) {
      return line.replace(substitution.pattern, substitution.replacement);
    }
    const pattern = new RegExp(
      substitution.pattern.source,
      substitution.pattern.flags.replace(this.globalFlag, ''),
    );
    return line.replace(pattern, substitution.replacement);
  }

  private joinOutput(output: readonly string[], trailing: boolean): string {
    const joined: string = output.join(this.newline);
    return joined + (trailing ? this.newline : '');
  }

  private transformRow(
    row: string,
    substitutions: Ro<readonly SedSubstitution[]>,
    quiet: boolean,
  ): string[] {
    const produced: string[] = [];
    let line: string = row;
    for (const substitution of substitutions) {
      const before: string = line;
      line = this.applySubstitution(line, substitution);
      if (substitution.print && line !== before) {
        produced.push(line);
      }
    }
    if (!quiet) {
      produced.push(line);
    }
    return produced;
  }
}
