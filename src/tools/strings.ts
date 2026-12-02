import { mapLimit } from "../core/parallel.js";
import { collect, inputStream } from "../core/stream.js";
import { closedObject, defineTool, intField, pathsField } from "../core/text-tool.js";
import { textResult } from "../core/types.js";
import { resolveReadTargets, type InputTarget } from "../core/targets.js";

const Schema = closedObject({
  minLength: intField("Minimum printable run length. Default: 4.", 1, 255), paths: pathsField("Files to scan. Omit to read stdin."),
});
export const stringsTool = defineTool("source", "strings", "Extract printable ASCII runs from binary files or stdin (`-n` minimum length).", Schema, async (ctx, input, io) => {
  const targets: InputTarget[] = await resolveReadTargets(ctx, input.paths ?? []);
  const minLength: number = input.minLength ?? 4;

  if (targets.length === 0) {
    const data: Buffer = await collect(inputStream([], io.stdin));
    return textResult(extract(data, minLength), { files: 0 });
  }

  const chunks: string[] = await mapLimit(
    targets,
    ctx.concurrency,
    async ({ full }: InputTarget): Promise<string> => extract(await collect(inputStream([full], undefined)), minLength),
    ctx.signal,
  );
  return textResult(chunks.join(""), { files: targets.length });
});

/**
 * Extracts printable runs at or above the minimum length.
 *
 * @param data - Input bytes.
 * @param minLength - Minimum run length.
 * @returns Matching runs, one per line.
 */
function extract(data: Buffer, minLength: number): string {
  const text: string = data.toString("latin1");
  const matches: [] | RegExpMatchArray = text.match(new RegExp(`[\\x20-\\x7e]{${String(minLength)},}`, "g")) ?? [];
  return matches.length === 0 ? "" : `${matches.join("\n")}\n`;
}
