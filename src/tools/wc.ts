import { type Static } from "@sinclair/typebox";
import { codePointLength } from "../core/format.js";
import { collect, inputStream, readFiles } from "../core/stream.js";
import { anyTrue, boolField, closedObject, defineTool, pathsField } from "../core/text-tool.js";
import { textResult, type IO } from "../core/types.js";
import { resolveReadTargets, type InputTarget } from "../core/targets.js";

const COUNT_FLAGS: readonly (keyof Static<typeof Schema>)[] = ["lines", "words", "bytes", "chars", "maxLineLength"];

const Schema = closedObject({
  lines: boolField("Count lines (`-l`)."), words: boolField("Count words (`-w`)."), bytes: boolField("Count bytes (`-c`)."), chars: boolField("Count characters (`-m`)."), maxLineLength: boolField("Print the longest line length (`-L`)."), paths: pathsField("Files to count. Omit to read stdin."),
});
export const wcTool = defineTool("sink", "wc", "Count lines, words, bytes, characters or maximum line length with Linux `wc` semantics (`-l`, `-w`, `-c`, `-m`, `-L`).", Schema, async (ctx, input, io) => {
  const paths: string[] = input.paths ?? [];
  const targets: InputTarget[] = await resolveReadTargets(ctx, paths);
  const results: NamedCounts[] = await measureTargets(targets, io);
  const total: Counts = sumCounts(results);
  if (results.length > 1) results.push({ name: "total", counts: total });

  const defaults: boolean = !anyTrue(input, COUNT_FLAGS);
  const rows: string[] = results.map((result: NamedCounts): string => format(result.counts, result.name, input, defaults));
  return textResult(`${rows.join("\n")}\n`, { total });
});

interface Counts {
  lines: number;
  words: number;
  bytes: number;
  chars: number;
  maxLine: number;
}

interface NamedCounts {
  name: string;
  counts: Counts;
}

/**
 * Counts stdin once or every target in input order.
 *
 * @param targets - Resolved targets.
 * @param io - IO streams.
 * @returns Named counts.
 */
async function measureTargets(targets: InputTarget[], io: IO): Promise<NamedCounts[]> {
  if (targets.length === 0) {
    return [{ name: "", counts: count(await collect(inputStream([], io.stdin))) }];
  }
  const results: NamedCounts[] = [];
  for (const target of targets) {
    results.push({ name: target.requested, counts: count(await collect(readFiles([target.full]))) });
  }
  return results;
}

/**
 * Sums several count records, taking the maximum line length.
 *
 * @param results - Named counts.
 * @returns The combined counts.
 */
function sumCounts(results: NamedCounts[]): Counts {
  return results.reduce(
    (sum: Counts, result: NamedCounts): Counts => ({
      lines: sum.lines + result.counts.lines,
      words: sum.words + result.counts.words,
      bytes: sum.bytes + result.counts.bytes,
      chars: sum.chars + result.counts.chars,
      maxLine: Math.max(sum.maxLine, result.counts.maxLine),
    }),
    {
      lines: 0,
      words: 0,
      bytes: 0,
      chars: 0,
      maxLine: 0,
    },
  );
}

/**
 * Counts one buffer.
 *
 * @param data - Input bytes.
 * @returns The count record.
 */
function count(data: Buffer): Counts {
  const text: string = data.toString("utf8");
  const lines: number = text.length === 0 ? 0 : text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
  const words: number = text.trim().length === 0 ? 0 : text.trim().split(/\s+/).length;
  const maxLine: number = text.split("\n").reduce((max: number, line: string): number => Math.max(max, codePointLength(line)), 0);
  return {
    lines,
    words,
    bytes: data.length,
    chars: codePointLength(text),
    maxLine,
  };
}

/**
 * Lists each count column in output order with its enabled flag.
 *
 * @param counts - Count record.
 * @param input - Tool input.
 * @param defaults - Whether the default columns are enabled.
 * @returns Enabled flags paired with values.
 */
function columns(counts: Counts, input: Static<typeof Schema>, defaults: boolean): [boolean, number][] {
  return [
    [defaults || input.lines === true, counts.lines],
    [defaults || input.words === true, counts.words],
    [defaults || input.bytes === true, counts.bytes],
    [input.chars === true, counts.chars],
    [input.maxLineLength === true, counts.maxLine],
  ];
}

/**
 * Formats one count record as padded columns and an optional name.
 *
 * @param counts - Count record.
 * @param name - Input name, or an empty string for stdin.
 * @param input - Tool input.
 * @param defaults - Whether the default columns are enabled.
 * @returns The formatted row.
 */
function format(counts: Counts, name: string, input: Static<typeof Schema>, defaults: boolean): string {
  const values: number[] = [];
  for (const [enabled, value] of columns(counts, input, defaults)) {
    if (enabled) values.push(value);
  }
  return `${values.map((value: number): string => String(value).padStart(7)).join(" ")}${name === "" ? "" : ` ${name}`}`;
}
