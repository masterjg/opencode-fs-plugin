import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Parser as EnvFileParser } from '@/core/environment/env-file/parser.js';
import { EnvFileValueParser } from '@/core/environment/env-file/env-file-value-parser.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';
import type {
  ValidatedCommandEnvVarsResolver,
} from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';

interface LineReference {
  readonly label: string;
  readonly line: number;
}

const EXPORT_PREFIX = 'export';

const EXPORT_PREFIX_LENGTH = EXPORT_PREFIX.length;

const WHITESPACE: RegExp = /\s/u;

/**
 * Parses env-file text with strict quoting, escaping, and validation rules.
 */
export class StrictEnvFileParser implements EnvFileParser {
  private readonly dependencies: Ro<EnvFileParserDependencies>;

  /**
   * Creates the strict env file parser instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<EnvFileParserDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Handles the split assignment operation.
   *
   * @param at The at input.
   * @param body The body input.
   * @param validator The validator input.
   * @returns The resulting value.
   */
  private static splitAssignment(
    at: Ro<LineReference>,
    body: string,
    validator: Ro<ShellEnvNameValidator>,
  ): [string, string] {
    const equals: number = body.indexOf('=');
    if (equals === SequenceIndexes.notFound) {
      throw EnvFileValueParser.invalidLine(at, 'expected KEY=VALUE.');
    }
    const name: string = body.slice(SequenceIndexes.first, equals).trim();
    if (!validator.isValid(name)) {
      throw EnvFileValueParser.invalidLine(at, 'invalid environment variable name.');
    }
    return [name, body.slice(equals + SequenceIndexes.next).trimStart()];
  }

  /**
   * Handles the strip export operation.
   *
   * @param at The at input.
   * @param body The body input.
   * @returns The resulting value.
   */
  private static stripExport(at: Ro<LineReference>, body: string): string {
    const hasExportPrefix: boolean = body.startsWith(EXPORT_PREFIX);
    const hasExportBoundary: boolean = body.length === EXPORT_PREFIX_LENGTH
      || WHITESPACE.test(body.charAt(EXPORT_PREFIX_LENGTH));
    if (!hasExportPrefix || !hasExportBoundary) {
      return body;
    }
    const rest: string = body.slice(EXPORT_PREFIX_LENGTH).trimStart();
    if (rest.length === CollectionSizes.empty || rest.startsWith('#')) {
      throw EnvFileValueParser.invalidLine(at, 'expected KEY=VALUE after export.');
    }
    return rest;
  }

  /**
   * Parses the configured value.
   *
   * @param text The text input.
   * @param label The label input.
   * @returns The resulting value.
   */
  public parse(text: string, label: string): Readonly<Record<string, string>> {
    const entries: Map<string, string> = new Map<string, string>();
    const lines: Iterable<[number, string]> = text.split('\n').entries();
    for (const [index, raw] of lines) {
      const line: string = raw.endsWith('\r')
        ? raw.slice(SequenceIndexes.first, raw.length - SequenceIndexes.next)
        : raw;
      const at: LineReference = { label, line: index + SequenceIndexes.next };
      const parsed: [string, string] | undefined = this.parseLine(at, line);
      if (typeof parsed !== 'undefined') {
        entries.set(parsed[SequenceIndexes.first], parsed[SequenceIndexes.next]);
      }
    }
    return this.dependencies.commandEnvVars.resolve(Object.fromEntries(entries), label);
  }

  /**
   * Parses the assignment.
   *
   * @param at The at input.
   * @param body The body input.
   * @returns The resulting value.
   */
  private parseAssignment(at: Ro<LineReference>, body: string): [string, string] {
    const [name, raw]: [string, string] = StrictEnvFileParser.splitAssignment(
      at,
      body,
      this.dependencies.nameValidator,
    );
    const value: string = EnvFileValueParser.parseValue(
      at.label,
      at.line,
      raw,
    );
    if (value.includes('\0')) {
      throw EnvFileValueParser.invalidLine(at, `${name} must not contain NUL bytes.`);
    }
    return [name, value];
  }

  /**
   * Parses the line.
   *
   * @param at The at input.
   * @param text The text input.
   * @returns The resulting value.
   */
  private parseLine(at: Ro<LineReference>, text: string): [string, string] | undefined {
    const trimmed: string = text.trimStart();
    if (trimmed.length === CollectionSizes.empty || trimmed.startsWith('#')) {
      return NO_VALUE;
    }
    return this.parseAssignment(at, StrictEnvFileParser.stripExport(at, trimmed));
  }
}

/**
 * Collaborators required by the strict env-file parser.
 */
interface EnvFileParserDependencies {
  readonly commandEnvVars: Ro<ValidatedCommandEnvVarsResolver>;
  readonly nameValidator: Ro<ShellEnvNameValidator>;
}
