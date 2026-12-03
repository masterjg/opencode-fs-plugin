import { describe, expect, it } from "vitest";
import { parseStat, readProcess, type ProcessInfo } from "../../src/core/procfs.js";

const tail: string = "S 1 1 1 0 -1 4194560 0 0 0 0 0 0 0 0 20 0 4 0 12345 100000 256";

describe("procfs stat parsing", () : void => {
  it("falls back to comm and rejects malformed rows", async () : Promise<void> => {
    expect(parseStat(7, row(7, "solo"), undefined, 0)?.command).toBe("solo");
    expect(parseStat(7, row(7, "empty"), Buffer.alloc(0), 0)?.command).toBe("empty");
    const malformed: readonly [string, Buffer | undefined][] = [
      ["no parentheses here", undefined],
      ["7 (short) S 1", undefined],
    ];
    for (const [text, buffer] of malformed) expect(parseStat(7, text, buffer, 0)).toBeUndefined();
    await expect(readProcess(999_999)).resolves.toBeUndefined();
  });

  it("parses comm with spaces and command lines", () : void => {
    const parsed: ProcessInfo | undefined = parseStat(
      42,
      row(42, "a b"),
      Buffer.from("node\0test\0"),
      1000,
    );
    expect(parsed).toMatchObject({
      pid: 42,
      comm: "a b",
      state: "S",
      ppid: 1,
      uid: 1000,
      rssBytes: 256 * 4096,
      startTime: 12345,
      threads: 4,
      command: "node test",
    });
  });
});

/**
 * Builds a stat row around a command name.
 *
 * @param pid - Process id prefix.
 * @param comm - Command name.
 * @returns The stat row text.
 */
function row(pid: number, comm: string): string {
  return `${pid} (${comm}) ${tail}`;
}
