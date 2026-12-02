import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import { randomBytes } from "node:crypto";
import type { Stats } from "node:fs";
import { expressionsFrom, pathsFrom } from "../core/aliases.js";
import { FsError, fromErrno } from "../core/errors.js";
import { inputStream, writeAll } from "../core/stream.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ script: TOptional<TString>; expression: TOptional<TString>; expressions: TOptional<TArray<TString>>; paths: TOptional<TArray<TString>>; path: TOptional<TString>; inPlace: TOptional<TBoolean>; extendedRegexp: TOptional<TBoolean>; quiet: TOptional<TBoolean>; }> = Type.Object(
  {
    script: Type.Optional(Type.String({ description: "sed substitution, e.g. s/old/new/g." })),
    expression: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `expressions`." })),
    expressions: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Additional -e expressions." })),
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to process. Omit to read stdin." })),
    path: Type.Optional(Type.String({ minLength: 1, description: "Alias for a single element of `paths`." })),
    inPlace: Type.Optional(Type.Boolean({ description: "Edit files in place (`-i`)." })),
    extendedRegexp: Type.Optional(Type.Boolean({ description: "Use extended regular expressions (`-E`)." })),
    quiet: Type.Optional(Type.Boolean({ description: "Suppress automatic output (`-n`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface Substitution {
  pattern: RegExp;
  replacement: string;
  global: boolean;
  print: boolean;
}

interface Target {
  requested: string;
  full: string;
  target: ResolvedTarget;
}

export const sedTool: ToolSpec<Input> = {
  name: "sed",
  description:
    "Apply `s/pattern/replacement/flags` substitutions with Linux `sed` semantics for the common " +
    "substitution form (`-e`, `-i`, `-E`, `-n`). Full sed command language is not supported.",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; path?: string; quiet?: boolean; script?: string; expression?: string; expressions?: string[]; inPlace?: boolean; extendedRegexp?: boolean; }, io: IO) : Promise<ToolResult> {
    const scripts: string[] = collectScripts(input);
    if (scripts.length === 0) throw new FsError("sed needs script, expression, or expressions", "invalid");
    const substitutions: Substitution[] = scripts.map((script: string) : Substitution => parseSubstitution(script, input.extendedRegexp === true));
    const paths: string[] = pathsFrom(input) ?? [];
    if (input.inPlace === true && paths.length === 0) {
      throw new FsError("in-place editing requires paths.", "invalid");
    }

    const targets: Target[] = await resolveTargets(ctx, paths);
    const quiet: boolean = input.quiet === true;
    if (input.inPlace === true) {
      await rewriteInPlace(
        targets,
        substitutions,
        quiet,
      );
      return textResult("", { files: paths });
    }

    const stream: AsyncGenerator<Buffer> = inputStream(targets.map((target: Target) : string => target.full), io.stdin);
    const source: string = await collectText(stream);
    return textResult(transform(
      source,
      substitutions,
      quiet,
    ), { lines: source.split("\n").length });
  },
};

/**
 * @param input -
 * @returns
 */
function collectScripts(input: Input): string[] {
  return [input.script, ...expressionsFrom(input)].filter(
    (value: string | undefined): value is string => value !== undefined,
  );
}

/**
 * @param ctx -
 * @param paths -
 * @returns
 */
async function resolveTargets(ctx: RunContext, paths: string[]): Promise<Target[]> {
  const targets: Target[] = [];
  for (const requested of paths) {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    targets.push({
      requested,
      full: target.full,
      target,
    });
  }
  if (targets.length > 0) {
    await ctx.permission.assert(targets.map(({ target }: Target) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
  }
  return targets;
}

/**
 * @param targets -
 * @param substitutions -
 * @param quiet -
 * @returns
 */
async function rewriteInPlace(targets: Target[], substitutions: Substitution[], quiet: boolean): Promise<void> {
  for (const target of targets) {
    const data: Buffer = await fs.readFile(target.full).catch((error: unknown) : never => {
      throw fromErrno(error);
    });
    const transformed: string = transform(
      data.toString("utf8"),
      substitutions,
      quiet,
    );
    const temp: string = path.join(path.dirname(target.full), `.opencode-sed-${randomBytes(6).toString("hex")}`);
    await writeAll(temp, Buffer.from(transformed, "utf8"));
    const stats: Stats = await fs.stat(target.full);
    await fs.chmod(temp, stats.mode & 0o7777).catch(() : undefined => undefined);
    await fs.rename(temp, target.full).catch((error: unknown) : never => {
      throw fromErrno(error);
    });
  }
}

/**
 * Parses one sed substitution expression.
 *
 * @param script -
 * @param extended -
 * @returns
 */
function parseSubstitution(script: string, extended: boolean): Substitution {
  if (!script.startsWith("s") || script.length < 4) {
    throw new FsError(`Unsupported sed expression: ${script}`, "unsupported");
  }
  const delimiter: string = script.charAt(1);
  const parts: string[] = splitParts(script, delimiter);
  if (parts.length < 2) throw new FsError(`Invalid sed expression: ${script}`, "invalid");
  const flags: string = parts[2] ?? "";
  return {
    pattern: buildPattern(
      String(parts[0]),
      flags,
      extended,
    ),
    replacement: toJsReplacement(String(parts[1])),
    global: flags.includes("g"),
    print: flags.includes("p"),
  };
}

/**
 * @param script -
 * @param delimiter -
 * @returns
 */
function splitParts(script: string, delimiter: string): string[] {
  const parts: string[] = [];
  let current: string = "";
  for (let index: number = 2; index < script.length; index++) {
    const char: string = script.charAt(index);
    if (char === "\\") {
      current += char + (script[++index] ?? "");
    } else if (char === delimiter) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts;
}

/**
 * @param pattern -
 * @param flags -
 * @param extended -
 * @returns
 */
function buildPattern(pattern: string, flags: string, extended: boolean): RegExp {
  return new RegExp(pattern, `${extended ? "" : ""}${flags.includes("i") ? "i" : ""}g`);
}

/**
 * @param value -
 * @returns
 */
function toJsReplacement(value: string): string {
  return value.replaceAll("&", "$&").replaceAll(/\\(\d)/g, "$$$1");
}

/**
 * @param text -
 * @param substitutions -
 * @param quiet -
 * @returns
 */
function transform(text: string, substitutions: Substitution[], quiet: boolean): string {
  const trailing: boolean = text.endsWith("\n");
  const rows: string[] = text.split("\n");
  if (trailing) rows.pop();
  const output: string[] = [];
  for (const row of rows) {
    let line: string = row;
    for (const substitution of substitutions) {
      const before: string = line;
      line = applySubstitution(line, substitution);
      if (substitution.print && line !== before) output.push(line);
    }
    if (!quiet) output.push(line);
  }
  return joinOutput(output, trailing);
}

/**
 * @param line -
 * @param substitution -
 * @returns
 */
function applySubstitution(line: string, substitution: Substitution): string {
  return substitution.global
    ? line.replace(substitution.pattern, substitution.replacement)
    : line.replace(new RegExp(substitution.pattern.source, substitution.pattern.flags.replace("g", "")), substitution.replacement);
}

/**
 * @param output -
 * @param trailing -
 * @returns
 */
function joinOutput(output: string[], trailing: boolean): string {
  return output.join("\n") + (trailing ? "\n" : "");
}

/**
 * @param stream -
 * @returns
 */
async function collectText(stream: AsyncIterable<Buffer>): Promise<string> {
  let text: string = "";
  for await (const chunk of stream) text += chunk.toString("utf8");
  return text;
}
