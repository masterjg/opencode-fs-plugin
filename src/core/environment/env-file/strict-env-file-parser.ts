import type { Parser as EnvFileParser } from './parser.js';
import { FsError } from '../../support/errors/fs-error.js';
import { NO_VALUE } from '../../support/no-value.js';
import { ONE } from '../../support/numbers/digits/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { ShellEnvNameValidator } from '../env-vars/shell-env-name-validator.js';
import { SIX } from '../../support/numbers/digits/six.js';
import { TWO } from '../../support/numbers/digits/two.js';
import type { ValidatedCommandEnvVarsResolver } from '../env-vars/validated-command-env-vars-resolver.js';
import { ZERO } from '../../support/numbers/digits/zero.js';

interface LineReference {
  readonly label: string;
  readonly line: number;
}

const BACKSLASH = '\\';
const DOUBLE_QUOTE = '"';
const SINGLE_QUOTE = "'";
const ESCAPES: ReadonlyMap<string, string> = new Map<string, string>([
  ['"', '"'],
  ['\\', '\\'],
  ['n', '\n'],
  ['r', '\r'],
  ['t', '\t'],
]);
const WHITESPACE: RegExp = /\s/u;

/** Parses env-file text with strict quoting, escaping, and validation rules. */
export class StrictEnvFileParser implements EnvFileParser {
  private readonly dependencies: Ro<EnvFileParserDependencies>;

  public constructor(dependencies: Ro<EnvFileParserDependencies>) {
    this.dependencies = dependencies;
  }

  private static assertTrailing(at: Ro<LineReference>, tail: string): void {
    const rest: string = tail.trimStart();
    if (rest.length > ZERO && !rest.startsWith('#')) {
      throw StrictEnvFileParser.invalidLine(at, 'unexpected characters after a quoted value.');
    }
  }

  private static decodeEscape(escaped: string, at: Ro<LineReference>): string {
    const mapped: string | undefined = ESCAPES.get(escaped);
    if (typeof mapped === 'undefined') {
      throw StrictEnvFileParser.invalidLine(
        at,
        'unsupported escape sequence in a double-quoted value.',
      );
    }
    return mapped;
  }

  private static invalidLine(at: Ro<LineReference>, detail: string): FsError {
    return new FsError(`${at.label}: line ${String(at.line)}: ${detail}`, 'invalid');
  }

  private static parseDoubleQuoted(at: Ro<LineReference>, raw: string): string {
    let rest: string = raw.slice(ONE);
    let value: string = '';
    while (rest.length > ZERO) {
      const char: string = rest.charAt(ZERO);
      if (char === DOUBLE_QUOTE) {
        StrictEnvFileParser.assertTrailing(at, rest.slice(ONE));
        return value;
      }
      if (char !== BACKSLASH) {
        value += char;
        rest = rest.slice(ONE);
        continue;
      }
      value += StrictEnvFileParser.decodeEscape(rest.charAt(ONE), at);
      rest = rest.slice(TWO);
    }
    throw StrictEnvFileParser.invalidLine(at, 'unterminated double-quoted value.');
  }

  private static parseSingleQuoted(at: Ro<LineReference>, raw: string): string {
    const close: number = raw.indexOf(SINGLE_QUOTE, ONE);
    if (close < ZERO) {
      throw StrictEnvFileParser.invalidLine(at, 'unterminated single-quoted value.');
    }
    StrictEnvFileParser.assertTrailing(at, raw.slice(close + ONE));
    return raw.slice(ONE, close);
  }

  private static parseUnquoted(raw: string): string {
    let end: number = raw.length;
    for (let index: number = ZERO; index < raw.length; index += ONE) {
      if (raw.charAt(index) !== '#') {
        continue;
      }
      if (index === ZERO || WHITESPACE.test(raw.charAt(index - ONE))) {
        end = index;
        break;
      }
    }
    return raw.slice(ZERO, end).trimEnd();
  }

  private static parseValue(at: Ro<LineReference>, raw: string): string {
    if (raw.startsWith(SINGLE_QUOTE)) {
      return StrictEnvFileParser.parseSingleQuoted(at, raw);
    }
    if (raw.startsWith(DOUBLE_QUOTE)) {
      return StrictEnvFileParser.parseDoubleQuoted(at, raw);
    }
    return StrictEnvFileParser.parseUnquoted(raw);
  }

  private static splitAssignment(
    at: Ro<LineReference>,
    body: string,
    validator: Ro<ShellEnvNameValidator>,
  ): [string, string] {
    const equals: number = body.indexOf('=');
    if (equals < ZERO) {
      throw StrictEnvFileParser.invalidLine(at, 'expected KEY=VALUE.');
    }
    const name: string = body.slice(ZERO, equals).trim();
    if (!validator.isValid(name)) {
      throw StrictEnvFileParser.invalidLine(at, 'invalid environment variable name.');
    }
    return [name, body.slice(equals + ONE).trimStart()];
  }

  private static stripExport(at: Ro<LineReference>, body: string): string {
    const hasExportPrefix: boolean = body.startsWith('export');
    const hasExportBoundary: boolean = body.length === SIX || WHITESPACE.test(body.charAt(SIX));
    if (!hasExportPrefix || !hasExportBoundary) {
      return body;
    }
    const rest: string = body.slice(SIX).trimStart();
    if (rest.length === ZERO || rest.startsWith('#')) {
      throw StrictEnvFileParser.invalidLine(at, 'expected KEY=VALUE after export.');
    }
    return rest;
  }

  public parse(text: string, label: string): Readonly<Record<string, string>> {
    const entries: Map<string, string> = new Map<string, string>();
    const lines: Iterable<[number, string]> = text.split('\n').entries();
    for (const [index, raw] of lines) {
      const line: string = raw.endsWith('\r') ? raw.slice(ZERO, raw.length - ONE) : raw;
      const at: LineReference = { label, line: index + ONE };
      const parsed: [string, string] | undefined = this.parseLine(at, line);
      if (typeof parsed !== 'undefined') {
        entries.set(parsed[ZERO], parsed[ONE]);
      }
    }
    return this.dependencies.commandEnvVars.resolve(Object.fromEntries(entries), label);
  }

  private parseAssignment(at: Ro<LineReference>, body: string): [string, string] {
    const [name, raw]: [string, string] = StrictEnvFileParser.splitAssignment(
      at,
      body,
      this.dependencies.nameValidator,
    );
    const value: string = StrictEnvFileParser.parseValue(at, raw);
    if (value.includes('\0')) {
      throw StrictEnvFileParser.invalidLine(at, `${name} must not contain NUL bytes.`);
    }
    return [name, value];
  }

  private parseLine(at: Ro<LineReference>, text: string): [string, string] | undefined {
    const trimmed: string = text.trimStart();
    if (trimmed.length === ZERO || trimmed.startsWith('#')) {
      return NO_VALUE;
    }
    return this.parseAssignment(at, StrictEnvFileParser.stripExport(at, trimmed));
  }
}

/** Collaborators required by the strict env-file parser. */
interface EnvFileParserDependencies {
  readonly commandEnvVars: Ro<ValidatedCommandEnvVarsResolver>;
  readonly nameValidator: Ro<ShellEnvNameValidator>;
}
