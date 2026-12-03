import { describe, expect, it } from "vitest";
import { Type, type TObject, type TString } from "@sinclair/typebox";
import { FsError, errorMessage, errnoCode, fromErrno, isMissing } from "../../src/core/errors.js";
import { humanSize, isBinary, parseSize, renderError, renderResult, splitLines, type RenderedResult } from "../../src/core/format.js";
import { parseSchema } from "../../src/core/schema.js";

const BINARY: Buffer = Buffer.from([1, 0, 2]);

const ERRNO_CODES: string = "ENOENT:not-found ENOTDIR:not-found EACCES:access EPERM:access EEXIST:exists ENOTEMPTY:not-empty EXDEV:cross-device EISDIR:not-file EIO:io";

const schema: TObject<{ name: TString }> = Type.Object({ name: Type.String() }, { additionalProperties: false });

type Row = readonly [string, () => void];

const FORMAT_ROWS: readonly Row[] = [
  ["detects binary content", () : void => { expect([isBinary(Buffer.from("hello")), isBinary(BINARY)]).toEqual([false, true]); }],
  ["renders text, empty, binary and stderr results", () : void => {
    const empty: RenderedResult = renderResult({ stdout: Buffer.alloc(0), metadata: {} });
    const text: RenderedResult = renderResult({ stdout: Buffer.from("hello\n"), stderr: "warn", metadata: {} });
    const bare: RenderedResult = renderResult({ stdout: Buffer.from("hello"), stderr: "warn", metadata: {} });
    expect(empty).toEqual({ content: "", metadata: { ok: true, exitCode: 0 } });
    expect([text.content.includes("hello"), text.content.includes("[stderr]\nwarn"), bare.content.includes("hello\n[stderr]\nwarn")]).toEqual([true, true, true]);
    expect(text.metadata).toMatchObject({ ok: true, exitCode: 0, stderr: "warn" });
    expect(renderResult({ stdout: BINARY, metadata: {} }).metadata.encoding).toBe("base64");
    const full: RenderedResult = renderResult({ stdout: Buffer.from("abcdef"), metadata: {} });
    expect([full.content, full.metadata.bytes]).toEqual(["abcdef", 6]);
    const failed: RenderedResult = renderResult({ stdout: Buffer.from("x"), exitCode: 1, metadata: {} });
    expect(failed.metadata).toMatchObject({ ok: false, exitCode: 1 });
  }],
  ["renders errors", () : void => {
    const blocked: RenderedResult = renderError(new FsError("no", "outside"), true);
    const failed: RenderedResult = renderError(new FsError("bad", "io"), false);
    expect([blocked.content, failed.content]).toEqual(["BLOCKED: no", "ERROR: bad"]);
    expect(blocked.metadata).toMatchObject({ blocked: true, code: "outside" });
  }],
  ["formats and parses sizes", () : void => {
    expect([humanSize(0), humanSize(1024), humanSize(10 * 1024), humanSize(-1024)]).toEqual(["0", "1.0K", "10K", "-1.0K"]);
    expect([parseSize("10"), parseSize("1K"), parseSize("1.5M"), parseSize("-2G")]).toEqual([10, 1024, 1572864, -2147483648]);
    for (const input of ["", "nope"]) expect(() : number => parseSize(input)).toThrow(FsError);
  }],
  ["splits lines", () : void => {
    expect([splitLines(""), splitLines("a\nb\n"), splitLines("a\nb")]).toEqual([[], ["a", "b"], ["a", "b"]]);
  }],
];

const ERROR_ROWS: Row[] = [
  ["reads errno codes and messages", () : void => {
    const errno: Error & { code: string } = Object.assign(new Error("nope"), { code: "ENOENT" });
    expect([errnoCode(errno), errnoCode(null), errnoCode({})]).toEqual(["ENOENT", undefined, undefined]);
    expect([errorMessage(errno), errorMessage("x"), isMissing(errno)]).toEqual(["nope", "x", true]);
  }],
  ["maps errno failures", () : void => {
    for (const entry of ERRNO_CODES.split(" ")) {
      const [errno, code] = entry.split(":");
      expect(fromErrno(Object.assign(new Error(errno), { code: errno })).code).toBe(code);
    }
  }],
];

const SCHEMA_ROWS: readonly (readonly [string, () => void])[] = [
  ["accepts valid input", () : void => { expect(parseSchema(schema, { name: "x" })).toEqual({ name: "x" }); }],
  ["rejects invalid input with a useful label", () : void => {
    /**
     * Parses an invalid name.
     *
     * @returns The parse result.
     */
    const bad: () => unknown = () : unknown => parseSchema(schema, { name: 1 }, "tool input");
    expect(bad).toThrow(/Invalid tool input/);
    expect(() : unknown => parseSchema(schema, {}, "tool input")).toThrow(FsError);
    expect(() : unknown => parseSchema(schema, { name: "x", extra: true }, "tool input")).toThrow(/Unexpected property/);
  }],
];

const SUITES: readonly (readonly [string, readonly Row[]])[] = [
  ["format helpers", FORMAT_ROWS],
  ["error helpers", ERROR_ROWS],
  ["schema parsing", SCHEMA_ROWS],
];

for (const [title, rows] of SUITES) { describe(title, () : void => { for (const [name, body] of rows) it(name, body); }); }
