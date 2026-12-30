import type { Ro } from '@/core/readonly/ro.js';
import type { Substitution as SedSubstitution } from '@/tools/text/transform/sed/substitution.js';

const NEWLINE = '\n';

const GLOBAL_FLAG = 'g';

/**
 * Applies parsed sed substitutions to text lines.
 */
export class ApplySedCommand {
  private readonly globalFlag: string = GLOBAL_FLAG;

  private readonly newline: string = NEWLINE;

  /**
   * Applies substitutions to text while honoring print and quiet flags.
   *
   * @param text The text input.
   * @param substitutions The substitutions input.
   * @param quiet The quiet input.
   * @returns The resulting value.
   */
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

  /**
   * Applies the substitution.
   *
   * @param line The line input.
   * @param substitution The substitution input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the join output operation.
   *
   * @param output The output input.
   * @param trailing The trailing input.
   * @returns The resulting value.
   */
  private joinOutput(output: readonly string[], trailing: boolean): string {
    const joined: string = output.join(this.newline);
    return joined + (trailing ? this.newline : '');
  }

  /**
   * Handles the transform row operation.
   *
   * @param row The row input.
   * @param substitutions The substitutions input.
   * @param quiet The quiet input.
   * @returns The resulting value.
   */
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
