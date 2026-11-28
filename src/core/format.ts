/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import type { ToolResult } from "./types.js";
import { FsError } from "./errors.js";

export interface RenderedResult {
  content: string;
  metadata: Record<string, unknown>;
}

const BINARY_PROBE: number = 8192;

/**
 * Detects binary content in a buffer.
 *
 * @param {Buffer} buffer
 * @returns {boolean}
 */
export function isBinary(buffer: Buffer): boolean {
  const length: number = Math.min(buffer.length, BINARY_PROBE);
  for (let index: number = 0; index < length; index++) {
    if (buffer[index] === 0) return true;
  }
  return false;
}

/**
 * Renders a tool result as text content and metadata.
 * @primary
 *
 * @param {ToolResult} result
 * @returns {RenderedResult}
 */
export function renderResult(result: ToolResult): RenderedResult {
  const exitCode: 0 | 1 | 2 = result.exitCode ?? 0;
  const metadata: Record<string, unknown> = {
    ...result.metadata,
    ok: exitCode === 0,
    exitCode,
  };
  if (result.stderr) metadata.stderr = result.stderr;

  if (result.stdout.length === 0) {
    return { content: "", metadata };
  }

  metadata.bytes = result.stdout.length;

  if (isBinary(result.stdout)) {
    metadata.encoding = "base64";
    return { content: result.stdout.toString("base64"), metadata };
  }

  let content: string = result.stdout.toString("utf8");
  if (result.stderr) content += `${content.endsWith("\n") ? "" : "\n"}[stderr]\n${result.stderr}`;
  return { content, metadata };
}

/**
 * Renders an FsError in the tool response shape.
 *
 * @param {FsError} error
 * @param {boolean} blocked
 * @returns {RenderedResult}
 */
export function renderError(error: FsError, blocked: boolean): RenderedResult {
  return {
    content: `${blocked ? "BLOCKED" : "ERROR"}: ${error.message}`,
    metadata: {
      ok: false,
      blocked,
      code: error.code,
      exitCode: 1,
    },
  };
}

/**
 * Formats a byte count with human-readable units.
 *
 * @param {number} bytes
 * @returns {string}
 */
export function humanSize(bytes: number): string {
  const units: string[] = [
                            "B",
                            "K",
                            "M",
                            "G",
                            "T",
                            "P",
                            "E",
                          ];
  let value: number = Math.abs(bytes);
  let unit: number = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const sign: "" | "-" = bytes < 0 ? "-" : "";
  if (unit === 0) return `${sign}${Math.trunc(value)}`;
  return `${sign}${value < 10 ? value.toFixed(1) : Math.trunc(value)}${units[unit]}`;
}

/**
 * Parses a size expression with an optional unit suffix.
 *
 * @param {string} value
 * @returns {number}
 */
export function parseSize(value: string): number {
  if (typeof value !== "string" || value.length === 0) {
    throw new FsError("size is empty.", "invalid");
  }
  const match: RegExpExecArray | null = /^([+-]?)(\d+(?:\.\d+)?)([KMGTPE]?)(?:i?B)?$/i.exec(value.trim());
  if (!match) throw new FsError(`Invalid size: ${value}`, "invalid");
  const sign: 1 | -1 = match[1] === "-" ? -1 : 1;
  const number: number = Number(match[2]);
  const suffix: string = (match[3] as string).toUpperCase();
  const exponent: number = suffix === "" ? 0 : "KMGTPE".indexOf(suffix) + 1;
  const multiplier: number = exponent === 0 ? 1 : 1024 ** exponent;
  return sign * Math.round(number * multiplier);
}

/**
 * Splits text into lines without a trailing empty line.
 *
 * @param {string} input
 * @returns {string[]}
 */
export function splitLines(input: string): string[] {
  if (input.length === 0) return [];
  const lines: string[] = input.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
}

/**
 * Ensures text ends with exactly one newline.
 *
 * @param {string} text
 * @returns {string}
 */
export function withTrailingNewline(text: string): string {
  return text.endsWith("\n") ? text : `${text}\n`;
}
