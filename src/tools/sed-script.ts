import * as path from "node:path";
import { FOUR, ONE, SIX, TWO, ZERO } from "../core/numbers.js";
import { fromErrno, FsError } from "../core/errors.js";
import { bitwiseAnd } from "../core/bitwise.js";
import type { DeepReadonly } from "../core/readonly.js";
import { eachSequential } from "../core/sequential.js";
import { fs } from "../core/runtime.js";
import { NO_VALUE } from "../core/absent.js";
import { OCTAL_7777 } from "../core/numbers-base.js";
import { randomBytes } from "node:crypto";
import type { Stats } from "node:fs";
import type { InputTarget as Target } from "../core/targets.js";
import { writeAll } from "../core/stream.js";

export interface Substitution {
  global: boolean;
  pattern: RegExp;
  print: boolean;
  replacement: string;
}
/**
 * @param script -
 * @param delimiter -
 * @returns
 */
const splitParts = function splitParts(script: string, delimiter: string): string[] {
  const parts: string[] = [];
  let current: string = "";
  for (let index: number = TWO; index < script.length; index += ONE) {
    const char: string = script.charAt(index);
    if (char === "\\") {
      index += ONE;
      current += char + (script[index] ?? "");
    } else if (char === delimiter) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts;
};
/**
 * @param pattern -
 * @param flags -
 * @param extended -
 * @returns
 */
const buildPattern = function buildPattern(pattern: string, flags: string, extended: boolean): RegExp {
  return new RegExp(pattern, `${extended ? "" : ""}${flags.includes("i") ? "i" : ""}g`);
};
/**
 * @param value -
 * @returns
 */
const toJsReplacement = function toJsReplacement(value: string): string {
  return value.replaceAll("&", "$&").replaceAll(/\\(?<digit>\d)/gu, "$$$<digit>");
};
/**
 * Parses one sed substitution expression.
 *
 * @param script -
 * @param extended -
 * @returns
 */
export const parseSubstitution = function parseSubstitution(script: string, extended: boolean): Substitution {
  if (!script.startsWith("s") || script.length < FOUR) {
    throw new FsError(`Unsupported sed expression: ${script}`, "unsupported");
  }
  const delimiter: string = script.charAt(ONE);
  const parts: string[] = splitParts(script, delimiter);
  if (parts.length < TWO) {throw new FsError(`Invalid sed expression: ${script}`, "invalid");}
  const flags: string = parts[TWO] ?? "";
  return {
    global: flags.includes("g"),
    pattern: buildPattern(
      String(parts[ZERO]),
      flags,
      extended,
    ),
    print: flags.includes("p"),
    replacement: toJsReplacement(String(parts[ONE])),
  };
};
/**
 * @param line -
 * @param substitution -
 * @returns
 */
const applySubstitution = function applySubstitution(line: string, substitution: DeepReadonly<Substitution>): string {
  return substitution.global
    ? line.replace(substitution.pattern, substitution.replacement)
    : line.replace(new RegExp(substitution.pattern.source, substitution.pattern.flags.replace("g", "")), substitution.replacement);
};
/**
 * @param output -
 * @param trailing -
 * @returns
 */
const joinOutput = function joinOutput(output: DeepReadonly<string[]>, trailing: boolean): string {
  return output.join("\n") + (trailing ? "\n" : "");
};
/**
 * @param text -
 * @param substitutions -
 * @param quiet -
 * @returns
 */
export const transform = function transform(text: string, substitutions: DeepReadonly<Substitution[]>, quiet: boolean): string {
  const trailing: boolean = text.endsWith("\n");
  const rows: string[] = text.split("\n");
  if (trailing) {rows.pop();}
  const output: string[] = [];
  for (const row of rows) {
    let line: string = row;
    for (const substitution of substitutions) {
      const before: string = line;
      line = applySubstitution(line, substitution);
      if (substitution.print && line !== before) {output.push(line);}
    }
    if (!quiet) {output.push(line);}
  }
  return joinOutput(output, trailing);
};
/**
 * @param targets -
 * @param substitutions -
 * @param quiet -
 * @returns
 */
export const rewriteInPlace = async function rewriteInPlace(targets: DeepReadonly<Target[]>, substitutions: DeepReadonly<Substitution[]>, quiet: boolean): Promise<void> {
  await eachSequential(targets, async (target): Promise<void> => {
    const data: Buffer = await fs.readFile(target.full).catch((error: unknown) : never => {
      throw fromErrno(error);
    });
    const transformed: string = transform(
      data.toString("utf8"),
      substitutions,
      quiet,
    );
    const temp: string = path.join(path.dirname(target.full), `.opencode-sed-${randomBytes(SIX).toString("hex")}`);
    await writeAll(temp, Buffer.from(transformed, "utf8"));
    const stats: Stats = await fs.stat(target.full);
    await fs.chmod(temp, bitwiseAnd(stats.mode, OCTAL_7777)).catch(() : undefined => NO_VALUE);
    await fs.rename(temp, target.full).catch((error: unknown) : never => {
      throw fromErrno(error);
    });
  });
};
