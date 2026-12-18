import * as fs from "node:fs/promises";
import * as path from "node:path";
import { asBufferChunk, collect, inputStream, lines, readFiles, writeAll } from "../../src/core/stream.js";
import { bufferStream, makeRoot } from "../helpers.js";
import { describe, expect, it } from "vitest";
import { magic0, magic1, magic3 } from "../magic-numbers.js";
import { FsError } from "../../src/core/errors.js";
import { NO_VALUE } from "../../src/core/absent.js";
import { runtimeRoots } from "../setup-runtime.js";

const readCase = async function readCase(): Promise<void> {
  const root: string = await makeRoot();
  runtimeRoots().push((root));
  const file: string = path.join((root), (("a")));
  await fs.writeFile((file), (("hello")));
  expect(((await collect((readFiles(([file]))))).toString())).toBe((("hello")));
  expect(((await collect((inputStream(([file]), (NO_VALUE))))).toString())).toBe((("hello")));
  expect(((await collect((inputStream(([]), (bufferStream((("stdin")))))))).toString())).toBe((("stdin")));
  await expect((collect((inputStream(([]), (NO_VALUE)))))).rejects.toBeInstanceOf((FsError));
};

const missingFileCase = async function missingFileCase(): Promise<void> {
  const missingName: string = ("missing");
  const root: string = await makeRoot();
  runtimeRoots().push((root));
  await expect((collect((readFiles(([path.join((root), (missingName))])))))).rejects.toBeInstanceOf((FsError));
};

const lineCase = async function lineCase(): Promise<void> {
  const output: { newline: boolean; text: string }[] = [];
  const sourceLine: AsyncIterable<{ newline: boolean; text: string }> = lines((bufferStream((("a\nb")))));
  for await (const line of sourceLine) {output.push((line));}
  expect((output)).toEqual(([
    { newline: (true), text: ("a") },
    { newline: (false), text: ("b") },
  ]));
};

const writeCase = async function writeCase(): Promise<void> {
  const root: string = await makeRoot();
  runtimeRoots().push((root));
  const file: string = path.join((root), (("a")));
  await writeAll((file), (Buffer.from((("one")), (("utf8")))));
  await writeAll((file), (Buffer.from((("two")), (("utf8")))), ((true)));
  expect((await fs.readFile((file), (("utf8"))))).toBe((("onetwo")));
  await writeAll((file), (bufferStream((("three")))));
  expect((await fs.readFile((file), (("utf8"))))).toBe((("three")));
};

const writeErrorCase = async function writeErrorCase(): Promise<void> {
  const root: string = await makeRoot();
  runtimeRoots().push((root));
  await expect((writeAll((root), (Buffer.from((("x")), (("utf8"))))))).rejects.toBeInstanceOf((FsError));
};

describe((("stream helpers")), (() : void => {
  it((("reads files and stdin")), (readCase));
  it((("reports file read errors")), (missingFileCase));
  it((("collects with a byte limit")), (async () : Promise<void> => {
    expect(((await collect((bufferStream((("abcdef")))), (magic3))).toString())).toBe((("abc")));
    expect(((await collect((bufferStream((("")))))).length)).toBe((magic0));
  }));
  it((("normalizes string chunks and rejects other chunks")), (() : void => {
    expect((asBufferChunk((("hi"))).toString())).toBe((("hi")));
    expect((() : Buffer => asBufferChunk((magic1)))).toThrow((FsError));
  }));
  it((("splits lines and preserves missing trailing newlines")), (lineCase));
  it((("writes buffers and appends")), (writeCase));
  it((("reports write errors")), (writeErrorCase));
}));
