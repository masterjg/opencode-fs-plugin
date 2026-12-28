import { FOUR } from '@/core/support/numbers/four.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { SedScriptParsing } from './sed-script-parsing.js';
import type { SedSubstitution } from './sed-substitution.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const BACKSLASH = '\\';
const GLOBAL_FLAG = 'g';
const PRINT_FLAG = 'p';
const CASE_FLAG = 'i';
const FLAG_SEPARATOR = '$';
const DIGIT_PATTERN: RegExp = /\\(?<digit>\d)/gu;

/** Parses sed s/pattern/replacement/flags scripts. */
export class ParseSedScript implements SedScriptParsing {
  private readonly backslash: string = BACKSLASH;

  private readonly caseFlag: string = CASE_FLAG;

  private readonly digitPattern: RegExp = DIGIT_PATTERN;

  private readonly flagSeparator: string = FLAG_SEPARATOR;

  private readonly four: number = FOUR;

  private readonly globalFlag: string = GLOBAL_FLAG;

  private readonly one: number = ONE;

  private readonly printFlag: string = PRINT_FLAG;

  private readonly two: number = TWO;

  private readonly zero: number = ZERO;

  /** Parses one sed substitution script. */
  public parse(script: string, extended: boolean): SedSubstitution {
    if (!script.startsWith('s') || script.length < this.four) {
      throw new FsError(`Unsupported sed expression: ${script}`, 'unsupported');
    }
    const delimiter: string = script.charAt(this.one);
    const parts: string[] = this.splitParts(script, delimiter);
    if (parts.length < this.two) {
      throw new FsError(`Invalid sed expression: ${script}`, 'invalid');
    }
    const flags: string = parts[this.two] ?? '';
    return {
      global: flags.includes(this.globalFlag),
      pattern: this.buildPattern(
        String(parts[this.zero]),
        flags,
        extended,
      ),
      print: flags.includes(this.printFlag),
      replacement: this.toJsReplacement(String(parts[this.one])),
    };
  }

  private buildPattern(pattern: string, flags: string, extended: boolean): RegExp {
    const caseFlag: string = flags.includes(this.caseFlag) ? this.caseFlag : '';
    const extendedPrefix: string = extended ? '' : '';
    return new RegExp(pattern, `${extendedPrefix}${caseFlag}g`);
  }

  private splitParts(script: string, delimiter: string): string[] {
    const parts: string[] = [];
    let current: string = '';
    for (let index: number = this.two; index < script.length; index += this.one) {
      const character: string = script.charAt(index);
      if (character === this.backslash) {
        index += this.one;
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

  private toJsReplacement(value: string): string {
    const amp: string = value.replaceAll('&', '$$&');
    return amp.replaceAll(this.digitPattern, `${this.flagSeparator}$${this.flagSeparator}<digit>`);
  }
}
