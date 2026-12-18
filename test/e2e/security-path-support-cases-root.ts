import * as fs from "node:fs/promises";
import { type Fixture, setup } from "./security-path-support-fixtures.js";
import { expect } from "vitest";
import type { ResolvedTarget } from "../../src/core/sandbox.js";

/**
 * Resolves the sandbox root through the create path.
 */
export const resolvesSandboxRoot = async function resolvesSandboxRoot(): Promise<void> {
  const { root, sb }: Fixture = await setup();
  const resolved: ResolvedTarget = await sb.resolveForCreate(".");
  expect(resolved).toEqual({
    full: sb.root,
    outside: false,
    realAncestor: sb.root,
    requested: ".",
  });
  expect(sb.root).toBe(await fs.realpath(root));
};
