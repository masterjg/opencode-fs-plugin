import { NO_VALUE } from '@/core/support/no-value.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const ROOT = '/';
const STAR = '*';
const GLOBSTAR = '**';
const DOT = '.';
const DOT_DOT = '..';
const STAR_RUN: RegExp = /\*+/gu;
const ALL_STARS: RegExp = /^\*+$/u;
const ESCAPED_LITERALS: RegExp = /[\\[\]{}]/gu;

/** Translates OpenCode external-directory patterns to procage globs. */
export class WildcardGlobPatternTranslator {
  private readonly allStars: RegExp = ALL_STARS;

  private readonly dot: string = DOT;

  private readonly dotDot: string = DOT_DOT;

  private readonly escapedLiterals: RegExp = ESCAPED_LITERALS;

  private readonly globstar: string = GLOBSTAR;

  private readonly root: string = ROOT;

  private readonly star: string = STAR;

  private readonly starRun: RegExp = STAR_RUN;

  public translate(resource: string): string | undefined {
    if (!resource.startsWith(this.root) || !resource.endsWith(this.star)) {
      return NO_VALUE;
    }
    const segments: string[] = resource.slice(ONE).split(this.root);
    const translated: string[] = [];
    for (const segment of segments) {
      const output: string | undefined = this.segment(segment);
      if (typeof output === 'undefined') {
        return NO_VALUE;
      }
      translated.push(output);
    }
    return `${this.root}${translated.join(this.root)}`;
  }

  private segment(value: string): string | undefined {
    if (value.length === ZERO || value === this.dot || value === this.dotDot) {
      return NO_VALUE;
    }
    if (this.allStars.test(value)) {
      return this.globstar;
    }
    return value.replace(this.starRun, this.star).replace(this.escapedLiterals, '\\$&');
  }
}
