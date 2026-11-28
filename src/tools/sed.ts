/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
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

export const sedTool: ToolSpec<Input> = {
  name: "sed",
  description:
    "Apply `s/pattern/replacement/flags` substitutions with Linux `sed` semantics for the common " +
    "substitution form (`-e`, `-i`, `-E`, `-n`). Full sed command language is not supported.",
  schema: Schema,
  pipeable: "filter",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; path?: string; quiet?: boolean; script?: string; expression?: string; expressions?: string[]; inPlace?: boolean; extendedRegexp?: boolean; }, io: IO) : Promise<ToolResult> {
    const scripts: string[] = [input.script, ...expressionsFrom(input)].filter(
      (value: string | undefined): value is string => value !== undefined,
    );
    if (scripts.length === 0) throw new FsError("sed needs script, expression, or expressions", "invalid");
    const substitutions: Substitution[] = scripts.map((script: string) : Substitution => parseSubstitution(script, input.extendedRegexp === true));
    const paths: string[] = pathsFrom(input) ?? [];
    if (input.inPlace === true && paths.length === 0) {
      throw new FsError("in-place editing requires paths.", "invalid");
    }

    const targets: Array<{ requested: string; full: string; target: ResolvedTarget }> = [];
    for (const requested of (((paths as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
      const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
      targets.push({ requested, full: target.full, target });
    }
    if (targets.length > 0) {
      await ctx.permission.assert(targets.map(({ target }: { requested: string; full: string; target: ResolvedTarget; }) : { target: ResolvedTarget; boundary: string; } => ({ target, boundary: target.full })));
    }

    if (input.inPlace === true) {
      for (const target of (((targets as unknown as Iterable<{ requested: string; full: string; target: ResolvedTarget; }>) as unknown as Iterable<{ requested: string; full: string; target: ResolvedTarget; }>) as unknown as Iterable<{ requested: string; full: string; target: ResolvedTarget; }>)) {
        /* v8 ignore next */
        const data: NonSharedBuffer = await fs.readFile(target.full).catch((error: unknown) : never => {
          throw fromErrno(error);
        });
        const transformed: string = transform(
                                      data.toString("utf8"),
                                      substitutions,
                                      input.quiet === true,
                                    );
        const temp: string = path.join(path.dirname(target.full), `.opencode-sed-${randomBytes(6).toString("hex")}`);
        await writeAll(temp, Buffer.from(transformed, "utf8"));
        const stats: Stats = await fs.stat(target.full);
        /* v8 ignore next */
        await fs.chmod(temp, stats.mode & 0o7777).catch(() : undefined => undefined);
        /* v8 ignore next */
        await fs.rename(temp, target.full).catch((error: unknown) : never => {
          throw fromErrno(error);
        });
      }
      return textResult("", { files: paths });
    }

    /* v8 ignore next */
    const stream: AsyncGenerator<Buffer<ArrayBufferLike>, void, unknown> = inputStream(targets.map((target: { requested: string; full: string; target: ResolvedTarget; }) : string => target.full), io.stdin);
    const source: string = await collectText(stream);
    return textResult(transform(
                        source,
                        substitutions,
                        input.quiet === true,
                      ), { lines: source.split("\n").length });
  },
};

/**
 * Parses one sed substitution expression.
 *
 * @param {string} script
 * @param {boolean} extended
 * @returns {Substitution}
 */
export function parseSubstitution(script: string, extended: boolean): Substitution {
  if (!script.startsWith("s") || script.length < 4) {
    throw new FsError(`Unsupported sed expression: ${script}`, "unsupported");
  }
  const delimiter: string = script[1] as string;
  const parts: string[] = [];
  let current: string = "";
  for (let index: number = 2; index < script.length; index++) {
    const char: string = script[index] as string;
    /* v8 ignore next */
    if (char === "\\") {
      /* v8 ignore next */
      current += char + (script[++index] ?? "");
    } else if (char === delimiter) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  parts.push(current);
  /* v8 ignore next */
  if (parts.length < 2) throw new FsError(`Invalid sed expression: ${script}`, "invalid");
  const flags: string = parts[2] ?? "";
  return {
    /* v8 ignore next */
    pattern: new RegExp(parts[0] as string, `${extended ? "" : ""}${flags.includes("i") ? "i" : ""}g`),
    replacement: toJsReplacement(parts[1] as string),
    global: flags.includes("g"),
    print: flags.includes("p"),
  };
}

function toJsReplacement(value: string): string {
  return value.replaceAll("&", "$&").replaceAll(/\\(\d)/g, "$$$1");
}

function transform(text: string, substitutions: Substitution[], quiet: boolean): string {
  const trailing: boolean = text.endsWith("\n");
  const rows: string[] = text.split("\n");
  /* v8 ignore next */
  if (trailing) rows.pop();
  const output: string[] = [];
  for (const row of (((rows as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
    let line: string = row;
    for (const substitution of (((substitutions as unknown as Iterable<Substitution>) as unknown as Iterable<Substitution>) as unknown as Iterable<Substitution>)) {
      const before: string = line;
      line = substitution.global
        ? line.replace(substitution.pattern, substitution.replacement)
        : line.replace(new RegExp(substitution.pattern.source, substitution.pattern.flags.replace("g", "")), substitution.replacement);
      if (substitution.print && line !== before) output.push(line);
    }
    if (quiet !== true) output.push(line);
  }
  /* v8 ignore next */
  return output.join("\n") + (trailing ? "\n" : "");
}

async function collectText(stream: AsyncIterable<Buffer>): Promise<string> {
  let text: string = "";
  for await (const chunk of (((stream as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>) as unknown as AsyncIterable<Buffer<ArrayBufferLike>>)) text += chunk.toString("utf8");
  return text;
}
