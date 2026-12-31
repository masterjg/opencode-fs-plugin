import { BrePatternTranslator } from '@/tools/text/transform/sed/bre-pattern-translator.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Substitution as SedSubstitution } from '@/tools/text/transform/sed/substitution.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const BACKSLASH = '\\';

const CASE_FLAG = 'i';

const DELIMITER_OFFSET = 1;

const DIGIT_PATTERN: RegExp = /\\(?<digit>\d)/gu;

const FLAGS_PART_INDEX = 2;

const FLAG_SEPARATOR = '$';

const GLOBAL_FLAG = 'g';

const MINIMUM_SCRIPT_LENGTH = 4;

const MINIMUM_SUBSTITUTION_PARTS = 2;

const PRINT_FLAG = 'p';

const SCRIPT_BODY_START = 2;

/**
 * Parses sed s/pattern/replacement/flags scripts.
 */
export class ParseSedScript {
  private readonly allowedFlags: ReadonlySet<string> = new Set<string>([
    CASE_FLAG,
    GLOBAL_FLAG,
    PRINT_FLAG,
  ]);

  private readonly backslash: string = BACKSLASH;

  private readonly bre: BrePatternTranslator = new BrePatternTranslator();

  private readonly caseFlag: string = CASE_FLAG;

  private readonly digitPattern: RegExp = DIGIT_PATTERN;

  private readonly flagSeparator: string = FLAG_SEPARATOR;

  private readonly globalFlag: string = GLOBAL_FLAG;

  private readonly printFlag: string = PRINT_FLAG;

  /**
   * Parses one sed substitution script.
   *
   * @param script The script input.
   * @param extended The extended input.
   * @returns The resulting value.
   */
  public parse(script: string, extended: boolean): SedSubstitution {
    if (!script.startsWith('s') || script.length < MINIMUM_SCRIPT_LENGTH) {
      throw new FsError(`Unsupported sed expression: ${script}`, 'unsupported');
    }
    const delimiter: string = script.charAt(DELIMITER_OFFSET);
    const parts: string[] = this.splitParts(script, delimiter);
    if (parts.length < MINIMUM_SUBSTITUTION_PARTS) {
      throw new FsError(`Invalid sed expression: ${script}`, 'invalid');
    }
    const flags: string = parts[FLAGS_PART_INDEX] ?? '';
    this.validateFlags(flags);
    return {
      global: flags.includes(this.globalFlag),
      pattern: this.buildPattern(
        String(parts[SequenceIndexes.first]),
        flags,
        extended,
      ),
      print: flags.includes(this.printFlag),
      replacement: this.toJsReplacement(String(parts[SequenceIndexes.next])),
    };
  }

  /**
   * Builds the pattern.
   *
   * @param pattern The pattern input.
   * @param flags The flags input.
   * @param extended The extended input.
   * @returns The resulting value.
   */
  private buildPattern(pattern: string, flags: string, extended: boolean): RegExp {
    const source: string = extended ? pattern : this.bre.translate(pattern);
    const caseFlag: string = flags.includes(this.caseFlag) ? this.caseFlag : '';
    return new RegExp(source, `${caseFlag}g`);
  }

  /**
   * Handles the split parts operation.
   *
   * @param script The script input.
   * @param delimiter The delimiter input.
   * @returns The resulting value.
   */
  private splitParts(script: string, delimiter: string): string[] {
    const parts: string[] = [];
    let current: string = '';
    for (let index: number = SCRIPT_BODY_START; index < script.length; index += SequenceIndexes.next) {
      const character: string = script.charAt(index);
      if (character === this.backslash) {
        index += SequenceIndexes.next;
        current += character + (script[index] ?? '');
      } else if (character === delimiter) {
        parts.push(current);
        current = '';
      } else {
        current += character;
      }
    }
    parts.push(current);
    return parts;
  }

  /**
   * Handles the to js replacement operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private toJsReplacement(value: string): string {
    const amp: string = value.replaceAll('&', '$$&');
    return amp.replaceAll(this.digitPattern, `${this.flagSeparator}$${this.flagSeparator}<digit>`);
  }

  /**
   * Validates substitution flags.
   *
   * @param flags The flags input.
   */
  private validateFlags(flags: string): void {
    for (const flag of flags) {
      if (!this.allowedFlags.has(flag)) {
        throw new FsError(`Unsupported sed flag: ${flag}`, 'unsupported');
      }
    }
  }
}
