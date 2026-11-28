/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { describe, expect, it } from "vitest";
import { Type } from "@sinclair/typebox";
import { FsError, errorMessage, errnoCode, fromErrno, isMissing, isPermission } from "../../src/core/errors.js";
import {
  humanSize,
  isBinary,
  parseSize,
  renderError,
  renderResult,
  splitLines,
  withTrailingNewline,
} from "../../src/core/format.js";
import { parseSchema } from "../../src/core/schema.js";

describe("format helpers", () : void => {
  it("detects binary content", () : void => {
    expect(isBinary(Buffer.from("hello"))).toBe(false);
    expect(isBinary(Buffer.from([
                                  1,
                                  0,
                                  2,
                                ]))).toBe(true);
  });

  it("renders text, empty, binary and stderr results", () : void => {
    expect(renderResult({ stdout: Buffer.alloc(0) })).toEqual({
      content: "",
      metadata: { ok: true, exitCode: 0 },
    });

    const text: RenderedResult = renderResult({ stdout: Buffer.from("hello\n"), stderr: "warn" });
    expect(text.content).toContain("hello");
    expect(text.content).toContain("[stderr]\nwarn");
    expect(text.metadata).toMatchObject({ ok: true, exitCode: 0, stderr: "warn" });

    const textWithoutNewline: RenderedResult = renderResult({ stdout: Buffer.from("hello"), stderr: "warn" });
    expect(textWithoutNewline.content).toContain("hello\n[stderr]\nwarn");

    const binary: RenderedResult = renderResult({ stdout: Buffer.from([
                                                                        1,
                                                                        0,
                                                                        2,
                                                                      ]) });
    expect(binary.metadata.encoding).toBe("base64");

    const full: RenderedResult = renderResult({ stdout: Buffer.from("abcdef") });
    expect(full.content).toBe("abcdef");
    expect(full.metadata.bytes).toBe(6);

    const failed: RenderedResult = renderResult({ stdout: Buffer.from("x"), exitCode: 1 });
    expect(failed.metadata.ok).toBe(false);
    expect(failed.metadata.exitCode).toBe(1);
  });

  it("renders errors", () : void => {
    const blocked: RenderedResult = renderError(new FsError("no", "outside"), true);
    expect(blocked.content).toBe("BLOCKED: no");
    expect(blocked.metadata).toMatchObject({ blocked: true, code: "outside" });
    const failed: RenderedResult = renderError(new FsError("bad", "io"), false);
    expect(failed.content).toBe("ERROR: bad");
  });

  it("formats and parses sizes", () : void => {
    expect(humanSize(0)).toBe("0");
    expect(humanSize(1024)).toBe("1.0K");
    expect(humanSize(10 * 1024)).toBe("10K");
    expect(humanSize(-1024)).toBe("-1.0K");
    expect(parseSize("10")).toBe(10);
    expect(parseSize("1K")).toBe(1024);
    expect(parseSize("1.5M")).toBe(1572864);
    expect(parseSize("-2G")).toBe(-2147483648);
    expect(() : number => parseSize("")).toThrow(FsError);
    expect(() : number => parseSize("nope")).toThrow(FsError);
  });

  it("splits lines and adds newlines", () : void => {
    expect(splitLines("")).toEqual([]);
    expect(splitLines("a\nb\n")).toEqual(["a", "b"]);
    expect(splitLines("a\nb")).toEqual(["a", "b"]);
    expect(withTrailingNewline("a")).toBe("a\n");
    expect(withTrailingNewline("a\n")).toBe("a\n");
  });
});

describe("error helpers", () : void => {
  it("reads errno codes and messages", () : void => {
    const errno: Error & { code: string; } = Object.assign(new Error("nope"), { code: "ENOENT" });
    expect(errnoCode(errno)).toBe("ENOENT");
    expect(errnoCode(null)).toBeUndefined();
    expect(errnoCode({})).toBeUndefined();
    expect(errorMessage(errno)).toBe("nope");
    expect(errorMessage("x")).toBe("x");
    expect(isMissing(errno)).toBe(true);
    expect(isPermission(Object.assign(new Error("no"), { code: "EACCES" }))).toBe(true);
    expect(isPermission(Object.assign(new Error("no"), { code: "EPERM" }))).toBe(true);
  });

  it("maps errno failures", () : void => {
    const cases: Array<[string, string]> = [
      ["ENOENT", "not-found"],
      ["ENOTDIR", "not-found"],
      ["EACCES", "access"],
      ["EPERM", "access"],
      ["EPERM", "access"],
      ["EEXIST", "exists"],
      ["ENOTEMPTY", "not-empty"],
      ["EXDEV", "cross-device"],
      ["EISDIR", "not-file"],
      ["EIO", "io"],
    ];
    for (const [errno, code] of (((cases as unknown as Iterable<[string, string]>) as unknown as Iterable<[string, string]>) as unknown as Iterable<[string, string]>)) {
      expect(fromErrno(Object.assign(new Error(errno), { code: errno })).code).toBe(code);
    }
  });
});

describe("schema parsing", () : void => {
  const schema: TObject<{ name: TString; }> = Type.Object({ name: Type.String() }, { additionalProperties: false });

  it("accepts valid input", () : void => {
    expect(parseSchema(schema, { name: "x" })).toEqual({ name: "x" });
  });

  it("rejects invalid input with a useful label", () : void => {
    expect(() : unknown => parseSchema(
                             schema,
                             { name: 1 },
                             "tool input"),
                           ).toThrow(/Invalid tool input/);
    expect(() : unknown => parseSchema(
                             schema,
                             {},
                             "tool input"),
                           ).toThrow(FsError);
    expect(() : unknown => parseSchema(
                             schema,
                             { name: "x", extra: true },
                             "tool input"),
                           ).toThrow(/Unexpected property/);
  });
});
