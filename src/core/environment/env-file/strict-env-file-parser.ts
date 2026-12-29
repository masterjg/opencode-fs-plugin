import { Digits } from '@/core/support/numbers/digits.js';
import type { Parser as EnvFileParser } from './parser.js';
import { FsError } from '../../support/errors/fs-error.js';
import { NO_VALUE } from '../../support/no-value.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { ShellEnvNameValidator } from '../env-vars/shell-env-name-validator.js';
import type { ValidatedCommandEnvVarsResolver } from '../env-vars/validated-command-env-vars-resolver.js';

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
    if (rest.length > Digits.zero && !rest.startsWith('#')) {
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
    let rest: string = raw.slice(Digits.one);
    let value: string = '';
    while (rest.length > Digits.zero) {
      const char: string = rest.charAt(Digits.zero);
      if (char === DOUBLE_QUOTE) {
        StrictEnvFileParser.assertTrailing(at, rest.slice(Digits.one));
        return value;
      }
      if (char !== BACKSLASH) {
        value += char;
        rest = rest.slice(Digits.one);
        continue;
      }
      value += StrictEnvFileParser.decodeEscape(rest.charAt(Digits.one), at);
      rest = rest.slice(Digits.two);
    }
    throw StrictEnvFileParser.invalidLine(at, 'unterminated double-quoted value.');
  }

  private static parseSingleQuoted(at: Ro<LineReference>, raw: string): string {
    const close: number = raw.indexOf(SINGLE_QUOTE, Digits.one);
    if (close < Digits.zero) {
      throw StrictEnvFileParser.invalidLine(at, 'unterminated single-quoted value.');
    }
    StrictEnvFileParser.assertTrailing(at, raw.slice(close + Digits.one));
    return raw.slice(Digits.one, close);
  }

  private static parseUnquoted(raw: string): string {
    let end: number = raw.length;
    for (let index: number = Digits.zero; index < raw.length; index += Digits.one) {
      if (raw.charAt(index) !== '#') {
        continue;
      }
      if (index === Digits.zero || WHITESPACE.test(raw.charAt(index - Digits.one))) {
        end = index;
        break;
      }
    }
    return raw.slice(Digits.zero, end).trimEnd();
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
    if (equals < Digits.zero) {
      throw StrictEnvFileParser.invalidLine(at, 'expected KEY=VALUE.');
    }
    const name: string = body.slice(Digits.zero, equals).trim();
    if (!validator.isValid(name)) {
      throw StrictEnvFileParser.invalidLine(at, 'invalid environment variable name.');
    }
    return [name, body.slice(equals + Digits.one).trimStart()];
  }

  private static stripExport(at: Ro<LineReference>, body: string): string {
    const hasExportPrefix: boolean = body.startsWith('export');
    const hasExportBoundary: boolean = body.length === Digits.six || WHITESPACE.test(body.charAt(Digits.six));
    if (!hasExportPrefix || !hasExportBoundary) {
      return body;
    }
    const rest: string = body.slice(Digits.six).trimStart();
    if (rest.length === Digits.zero || rest.startsWith('#')) {
      throw StrictEnvFileParser.invalidLine(at, 'expected KEY=VALUE after export.');
    }
    return rest;
  }

  public parse(text: string, label: string): Readonly<Record<string, string>> {
    const entries: Map<string, string> = new Map<string, string>();
    const lines: Iterable<[number, string]> = text.split('\n').entries();
    for (const [index, raw] of lines) {
      const line: string = raw.endsWith('\r') ? raw.slice(Digits.zero, raw.length - Digits.one) : raw;
      const at: LineReference = { label, line: index + Digits.one };
      const parsed: [string, string] | undefined = this.parseLine(at, line);
      if (typeof parsed !== 'undefined') {
        entries.set(parsed[Digits.zero], parsed[Digits.one]);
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
    if (trimmed.length === Digits.zero || trimmed.startsWith('#')) {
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
