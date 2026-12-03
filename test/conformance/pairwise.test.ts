import { describe, expect, it } from "vitest";
import type { TSchema } from "@sinclair/typebox";
import { createSession } from "./harness.js";
import { MANIFESTS } from "./manifests/index.js";
import { pairwiseRows, type PairwiseFactor, type PairwiseRow } from "./pairwise.js";
import type { ConformanceCase, ConformanceManifest } from "./types.js";

/** One schema slice used to derive factors. */
interface FactorSchema {
  readonly type?: string;
  readonly anyOf?: readonly { readonly const?: unknown }[];
  readonly enum?: readonly unknown[];
}

/** A registered tool slice used by the pairwise pass. */
interface RegisteredSchema {
  readonly name: string;
  readonly input: TSchema;
}

const SKIP: ReadonlySet<string> = new Set(["cat", "cp", "command", "kill"]);

/**
 * Picks the case with the largest input surface as the pairwise base.
 *
 * @param manifest - Tool manifest.
 * @returns The base case.
 */
function baseCase(manifest: ConformanceManifest): ConformanceCase {
  const candidates: readonly ConformanceCase[] = manifest.cases.filter((item: ConformanceCase) : boolean => item.expect?.code === undefined && item.pipeInput === undefined && item.deny !== true);
  return candidates.reduce((best: ConformanceCase, item: ConformanceCase) : ConformanceCase => Object.keys(item.input).length > Object.keys(best.input).length ? item : best);
}

/**
 * Derives one finite factor from a schema field.
 *
 * @param name - Field name.
 * @param field - Field schema.
 * @returns The factor, or undefined when the domain is not finite.
 */
function factorOf(name: string, field: FactorSchema): PairwiseFactor | undefined {
  if (field.type === "boolean") return { name, values: [false, true] };
  const literals: readonly unknown[] = field.anyOf?.flatMap((part) : unknown[] => part.const === undefined ? [] : [part.const]) ?? field.enum ?? [];
  return literals.length === 0 ? undefined : { name, values: literals };
}

/**
 * Derives boolean and enum factors from one live schema.
 *
 * @param schema - Registered tool schema.
 * @returns Factors with finite domains.
 */
function factorsOf(schema: TSchema): PairwiseFactor[] {
  const properties: Record<string, FactorSchema> = (schema as { properties?: Record<string, FactorSchema> }).properties ?? {};
  const factors: PairwiseFactor[] = [];
  for (const [name, field] of Object.entries(properties)) {
    const factor: PairwiseFactor | undefined = factorOf(name, field);
    if (factor !== undefined) factors.push(factor);
  }
  return factors;
}

/**
 * Verifies that every value pair appears in at least one generated row.
 *
 * @param factors - Factors.
 * @param rows - Generated rows.
 */
function assertPairCoverage(factors: readonly PairwiseFactor[], rows: readonly PairwiseRow[]): void {
  for (const [index, left] of factors.entries()) {
    for (const right of factors.slice(index + 1)) {
      for (const leftValue of left.values) {
        for (const rightValue of right.values) {
          const covered: boolean = rows.some((row: PairwiseRow) : boolean => JSON.stringify(row[left.name]) === JSON.stringify(leftValue) && JSON.stringify(row[right.name]) === JSON.stringify(rightValue));
          expect(covered, `${left.name}=${JSON.stringify(leftValue)} x ${right.name}=${JSON.stringify(rightValue)}`).toBe(true);
        }
      }
    }
  }
}

describe("pairwise value matrices", () : void => {
  for (const manifest of MANIFESTS) {
    if (SKIP.has(manifest.tool)) continue;
    it(`${manifest.tool} covers every value pair`, async () : Promise<void> => {
      const probe = await createSession(manifest);
      let factors: PairwiseFactor[];
      try {
        const tool: RegisteredSchema | undefined = probe.editor.tools.find((entry) : boolean => entry.name === manifest.tool) as RegisteredSchema | undefined;
        if (tool === undefined) throw new Error(`missing registered tool: ${manifest.tool}`);
        factors = factorsOf(tool.input);
      } finally {
        await probe.cleanup();
      }
      if (factors.length < 2) return;
      const rows: PairwiseRow[] = pairwiseRows(factors);
      assertPairCoverage(factors, rows);
      const base: Readonly<Record<string, unknown>> = baseCase(manifest).input;
      for (const row of rows) {
        const session = await createSession(manifest);
        try {
          const result = await session.run({ name: `${manifest.tool} pairwise`, input: { ...base, ...row } });
          if (result.outcome.rejected) throw new Error(`${manifest.tool} rejected ${JSON.stringify(row)}: ${String(result.outcome.failure.error)}`);
        } finally {
          await session.cleanup();
        }
      }
    }, 120_000);
  }
});
