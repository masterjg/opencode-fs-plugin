import { ENV_NAME, resolveCommandEnvVars } from "./env.js";
import { NEGATIVE_ONE, ONE, SIX, TWO, ZERO } from "./numbers.js";
import { FsError } from "./errors.js";
import { NO_VALUE } from "./absent.js";

/** Escape sequences accepted inside a double-quoted value. */
const DOUBLE_QUOTE_ESCAPES: ReadonlyMap<string, string> = new Map(([
  ([(('"')), (('"'))]),
  ([(("\\")), (("\\"))]),
  ([(("n")), (("\n"))]),
  ([(("r")), (("\r"))]),
  ([(("t")), (("\t"))]),
]));

/**
 * Builds a line-numbered invalid-value error without echoing the input.
 *
 * @param label - Source name prefixed to the message.
 * @param line - Offending line position.
 * @param detail - Non-sensitive reason text.
 * @returns The error to throw.
 */
const invalidLine = (label: string, line: number, detail: string): FsError => new FsError(((`${label}: line ${String((line))}: ${detail}`)), (("invalid")));

/** A quoted value may be followed only by whitespace and an optional comment.
 *
 * @param at - Source label and line of the quoted value.
 * @param tail - Characters after the closing quote.
 * @returns Nothing; throws on non-comment trailing text.
 */
const assertTrailing = (at: { readonly label: string; readonly line: number }, tail: string): void => {
  const rest: string = tail.trimStart();
  if (rest.length > ZERO && !rest.startsWith((("#")))) {throw invalidLine((at.label), (at.line), (("unexpected characters after a quoted value.")));}
};

/**
 * Reads a single-quoted value up to the next single quote.
 *
 * @param label - Name of the configured source.
 * @param line - Line holding the single-quoted value.
 * @param raw - Value text beginning with the opening quote.
 * @returns The unquoted value.
 */
const parseSingleQuoted = (label: string, line: number, raw: string): string => {
  const close: number = raw.indexOf((("'")), (ONE));
  if (close < ZERO) {throw invalidLine((label), (line), (("unterminated single-quoted value.")));}
  assertTrailing(({ label, line }), (raw.slice((close + ONE))));
  return raw.slice((ONE), (close));
};

/**
 * Reads a double-quoted value, applying the supported escape sequences.
 *
 * @param label - Description shown when decoding fails.
 * @param line - Position of the double-quoted line.
 * @param raw - Value text beginning with the opening quote.
 * @returns The unescaped value.
 */
const parseDoubleQuoted = (label: string, line: number, raw: string): string => {
  let rest: string = raw.slice((ONE));
  let value: string = ("");
  while (rest.length > ZERO) {
    const char: string = rest.charAt((ZERO));
    if (char === ('"')) {
      assertTrailing(({ label, line }), (rest.slice((ONE))));
      return value;
    }
    if (char !== ("\\")) {
      value += char;
      rest = rest.slice((ONE));
      continue;
    }
    const escaped: string = rest.charAt((ONE));
    const mapped: string | undefined = escaped === ("") ? NO_VALUE : DOUBLE_QUOTE_ESCAPES.get((escaped));
    // The escape itself is never echoed: it may be part of a secret value.
    if (typeof mapped === ("undefined")) {throw invalidLine((label), (line), (("unsupported escape sequence in a double-quoted value.")));}
    value += mapped;
    rest = rest.slice((TWO));
  }
  throw invalidLine((label), (line), (("unterminated double-quoted value.")));
};

/**
 * An unquoted value ends at `#` when the `#` starts the value or follows
 * whitespace; otherwise `#` is literal. Surrounding whitespace is trimmed.
 *
 * @param raw - Unquoted value text.
 * @returns The trimmed value before any comment.
 */
const parseUnquoted = (raw: string): string => {
  let end: number = raw.length;
  for (let index: number = (0); index < raw.length; index += ONE) {
    if (raw[index] !== ("#")) {continue;}
    if (index === ZERO || (/\s/u).test((raw.charAt((index - ONE))))) {
      end = index;
      break;
    }
  }
  return raw.slice((ZERO), (end)).trimEnd();
};

/**
 * Dispatches a value to its single-quoted, double-quoted, or bare parser.
 *
 * @param label - Origin identifier for errors.
 * @param line - Source line offset of this value.
 * @param raw - Value text after the equals sign.
 * @returns The parsed value.
 */
const parseValue = (label: string, line: number, raw: string): string => {
  if (raw.startsWith((("'")))) {return parseSingleQuoted((label), (line), (raw));}
  if (raw.startsWith((('"')))) {return parseDoubleQuoted((label), (line), (raw));}
  return parseUnquoted((raw));
};

/**
 * Removes an optional leading `export` keyword from a `.env` line.
 *
 * @param body - Trimmed line body.
 * @param label - Configuration file description.
 * @param line - One-based line index for errors.
 * @returns The body without an `export` prefix.
 */
const stripExport = (body: string, label: string, line: number): string => {
  // Accept the common `export KEY=VALUE` form; it is still plain text, not a
  // Shell command.
  if (!body.startsWith((("export"))) || (body.length !== SIX && !(/\s/u).test((body.charAt((SIX)))))) {
    return body;
  }
  const rest: string = body.slice((SIX)).trimStart();
  if (rest.length === ZERO || rest.startsWith((("#")))) {throw invalidLine((label), (line), (("expected KEY=VALUE after export.")));}
  return rest;
};

/**
 * Parse one `.env` line. Returns `undefined` for a blank or comment line.
 * Malformed input fails with a line number but never echoes the line, the
 * key when invalid, or the value: a configured file may hold credentials.
 *
 * @param label - Label used by the shared env validator.
 * @param line - Physical line being parsed.
 * @param text - Untrimmed source line.
 * @returns The key/value pair, or undefined for a blank or comment line.
 */
const parseLine = (label: string, line: number, text: string): [string, string] | undefined => {
  const trimmed: string = text.trimStart();
  if (trimmed.length === ZERO || trimmed.startsWith((("#")))) {return NO_VALUE;}
  const body: string = stripExport((trimmed), (label), (line));
  const equals: number = body.indexOf((("=")));
  if (equals < ZERO) {throw invalidLine((label), (line), (("expected KEY=VALUE.")));}
  const name: string = body.slice((ZERO), (equals)).trim();
  if (!ENV_NAME.test((name))) {throw invalidLine((label), (line), (("invalid environment variable name.")));}
  const value: string = parseValue((label), (line), (body.slice((equals + ONE)).trimStart()));
  if (value.includes((("\0")))) {throw invalidLine((label), (line), ((`${name} must not contain NUL bytes.`)));}
  return [(name), (value)];
};

/**
 * Parse `.env` text into environment entries. This is a data format, never a
 * shell: there is no sourcing, command substitution, or variable expansion.
 * Later duplicate keys win within one file. The shared environment validator
 * applies the same name/value rules as `commandEnvVars`, including refusing
 * `PATH` and `TMPDIR`.
 *
 * @param text - Whole `.env` file text.
 * @param label - Name of the file being parsed.
 * @returns The validated environment entries.
 */
export const parseEnvFile = (text: string, label: string): Record<string, string> => {
  const entries: Map<string, string> = new Map<string, string>();
  const indexed: Iterable<[number, string]> = text.split((("\n"))).entries();
  for (const [index, raw] of indexed) {
    const line: string = raw.endsWith((("\r"))) ? raw.slice((ZERO), (NEGATIVE_ONE)) : raw;
    const parsed: [string, string] | undefined = parseLine((label), (index + ONE), (line));
    if (typeof parsed !== ("undefined")) {entries.set((parsed[ZERO]), (parsed[ONE]));}
  }
  return resolveCommandEnvVars((Object.fromEntries((entries))), (label));
};
