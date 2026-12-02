import { describe, expect, it } from "vitest";
import { FsError } from "../../src/core/errors.js";
import { formatMode, formatOctalMode, parseMode } from "../../src/core/mode.js";

type ParseRow = readonly [input: string, base: number, execute: boolean, expected: number];
type ParseGroup = readonly [name: string, rows: readonly ParseRow[]];

const PARSE: readonly ParseGroup[] = [
  ["parses octal modes", [["755", 0o777, false, 0o755], ["2755", 0o777, false, 0o2755]]],
  ["parses symbolic additions and removals", [["u+x,g-w,o=r", 0o644, false, 0o744], ["a+x", 0o644, false, 0o755], ["u=rwx,go=rx", 0o600, false, 0o755]]],
  ["handles conditional execute", [["a+X", 0o644, true, 0o755], ["a+X", 0o644, false, 0o644]]],
  ["handles setuid and setgid", [["u+s,g+s,+t", 0o755, false, 0o7755], ["o+s", 0o755, false, 0o755]]],
  ["handles sticky bits", [["a+t", 0o755, false, 0o1755], ["o+t", 0o755, false, 0o1755]]],
  ["ignores non-applicable bits", [["u+t", 0o755, false, 0o755], ["+s", 0o755, false, 0o6755]]],
];

describe("mode parsing", () : void => {
  for (const [name, rows] of PARSE) {
    it(name, () : void => {
      for (const [input, base, execute, expected] of rows) expect(parseMode(input, base, execute)).toBe(expected);
    });
  }

  it("applies the umask when who is omitted", () : void => {
    expect(parseMode("+x", 0o644, false, 0o022)).toBe(0o755);
    expect(parseMode("a-w", 0o666, false)).toBe(0o444);
  });

  const FORMATS: readonly (readonly [number, string])[] = [
    [0o100644, "-rw-r--r--"], [0o40755, "drwxr-xr-x"], [0o120777, "lrwxrwxrwx"],
    [0o010644, "prw-r--r--"], [0o140644, "srw-r--r--"], [0o060644, "brw-r--r--"],
    [0o020644, "crw-r--r--"], [0o104755, "-rwsr-xr-x"], [0o104644, "-rwSr--r--"],
    [0o101777, "-rwxrwxrwt"], [0o101776, "-rwxrwxrwT"],
  ];

  it("formats modes", () : void => {
    for (const [mode, expected] of FORMATS) expect(formatMode(mode)).toBe(expected);
    expect(formatOctalMode(0o644)).toBe("0644");
  });

  const INVALID: readonly (readonly [string, boolean])[] = [
    ["", true], ["u+q", true], ["u", true],
    ["u+", false], ["u=rwx,", true], ["9999", true],
  ];

  it("rejects invalid modes", () : void => {
    for (const [input, throws] of INVALID) {
      /**
       * Parses one invalid case.
       *
       * @returns Nothing.
       */
      const run: () => number = () : number => parseMode(input, 0o644, false);
      if (throws) expect(run).toThrow(FsError);
      else expect(run).not.toThrow();
    }
  });
});
