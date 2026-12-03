import { execFile } from "node:child_process";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { ConformanceContext, ConformanceResult } from "./types.js";

/** One named assertion used by JSON conformance cases. */
export type NamedCheck = (result: ConformanceResult, context: ConformanceContext, input: Readonly<Record<string, unknown>>) => void | Promise<void>;

/** GNU cat option for every formatting field. */
const CAT_ARGS: Readonly<Record<string, string>> = { number: "-n", numberNonBlank: "-b", squeezeBlank: "-s", showEnds: "-E", showTabs: "-T", showNonPrinting: "-v" };

/** Parsed command envelope. */
type CommandOutput = Readonly<{ stdout: string; exitCode: number; timedOut: boolean }>;

const ORACLE = {
  catArgs(input: Readonly<Record<string, unknown>>): string[] {
    return Object.entries(CAT_ARGS).filter(([name]) : boolean => input[name] === true).map(([, arg]) : string => arg);
  },

  normalize(text: string, input: Readonly<Record<string, unknown>>): string {
    if (input.number !== true && input.numberNonBlank !== true) return text;
    return text.split("\n").map((line: string) : string => line.replace(/^(\s*\d+)\t/, (_match: string, digits: string) : string => `${digits}  `)).join("\n");
  },

  run(input: Readonly<Record<string, unknown>>, root: string): Promise<string> {
    const files: string[] = Array.isArray(input.paths) ? input.paths.map(String) : [String(input.path)];
    return new Promise((resolve, reject) : void => {
      execFile("cat", [...ORACLE.catArgs(input), ...files], { cwd: root, encoding: "utf8" }, (error: Error | null, stdout: string) : void => {
        if (error === null) resolve(ORACLE.normalize(stdout, input));
        else reject(error);
      });
    });
  },

  async cat(input: Readonly<Record<string, unknown>>, result: ConformanceResult, context: ConformanceContext): Promise<void> {
    const expected: string = await ORACLE.run(input, context.root);
    if (result.content !== expected) throw new Error(`cat output differs from GNU cat: ${JSON.stringify(result.content)} !== ${JSON.stringify(expected)}`);
  },

  async copy(context: ConformanceContext, input: Readonly<Record<string, unknown>>, result: ConformanceResult): Promise<void> {
    const destination: string = String(input.destination);
    const body: string = await fs.readFile(path.join(context.root, destination), "utf8");
    if (body !== "source\n") throw new Error(`copied bytes differ for ${destination}`);
    if (result.metadata.force !== (input.force === true)) throw new Error(`force metadata differs for ${destination}`);
    if (input.verbose === true && !result.content.includes("src.txt")) throw new Error(`verbose report missing for ${destination}`);
    if (input.verbose !== true && result.content !== "") throw new Error(`unexpected report for ${destination}`);
  },

  probe(input: Readonly<Record<string, unknown>>, root: string): object {
    const args: readonly string[] = Array.isArray(input.args) ? input.args.map(String) : [];
    const separator: number = args.indexOf("--");
    return {
      args: separator === -1 ? args.slice(2) : args.slice(separator + 1),
      cwd: input.cwd === undefined ? root : path.join(root, String(input.cwd)),
      env: input.envVars === undefined ? null : "yes",
      input: input.stdin === undefined ? "" : String(input.stdin),
    };
  },

  async command(result: ConformanceResult, context: ConformanceContext, input: Readonly<Record<string, unknown>>): Promise<void> {
    const output: CommandOutput = JSON.parse(result.content) as CommandOutput;
    const actual: unknown = JSON.parse(output.stdout);
    if (JSON.stringify(actual) !== JSON.stringify(ORACLE.probe(input, context.root))) throw new Error(`probe payload differs: ${output.stdout}`);
    if (output.exitCode !== 0) throw new Error(`probe exited ${String(output.exitCode)}`);
  },

  timeout(result: ConformanceResult): void {
    const output: CommandOutput = JSON.parse(result.content) as CommandOutput;
    if (!output.timedOut || output.exitCode !== 124) throw new Error(`unexpected timeout envelope: ${result.content}`);
  },
} as const;

/** Named checks referenced by JSON manifests. */
export const CHECKS: Readonly<Record<string, NamedCheck>> = {
  "cat-oracle": (result, context, input) : Promise<void> => ORACLE.cat(input, result, context),
  "cp-copy": (result, context, input) : Promise<void> => ORACLE.copy(context, input, result),
  "command-probe": (result, context, input) : Promise<void> => ORACLE.command(result, context, input),
  "command-timeout": (result) : void => ORACLE.timeout(result),
};
