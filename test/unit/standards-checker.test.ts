/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { describe, expect, it } from "vitest";
import ts from "typescript";
// eslint-disable-next-line n/no-missing-import -- the checker is an ESM script without declarations
import { analyzeSource, validateConfig } from "../../scripts/check-standards.mjs";
// eslint-disable-next-line n/no-missing-import -- the checker is an ESM script without declarations
import { checkJSDocSource } from "../../scripts/check-jsdoc-types.mjs";

const config = {
  budgets: {
    src: { maxLines: 900, maxFunctions: 400, maxComplexity: 260, maxExports: 25, maxPrimary: 1 },
    test: { maxLines: 1800, maxFunctions: 500, maxComplexity: 260, maxExports: 12, maxPrimary: 1 },
  },
  primary: { src: 1, test: 1, "src/tools": 2 },
  directories: { "src/core": 20, "src/tools": 65, "test/e2e": 40, "test/unit": 20, test: 10 },
};

function parse(text: string): ts.SourceFile {
  return ts.createSourceFile("fixture.ts", text, ts.ScriptTarget.Latest, true);
}

describe("standards checker", () => {
  it("counts every exported symbol once", () => {
    const result = analyzeSource(
      parse(`
        export interface A {}
        export type B = string;
        export enum C { X }
        export function d(): void {}
        export default 1;
        export { d as e };
      `),
      "src/fixture.ts",
      config,
    );
    expect(result.metrics.exports).toBe(6);
  });

  it("counts callbacks and their complexity without double counting", () => {
    const result = analyzeSource(
      parse("export const f = (): number => { const g = (): number => 1; return g(); };"),
      "src/fixture.ts",
      config,
    );
    expect(result.metrics.functions).toBe(2);
    expect(result.metrics.complexity).toBe(2);
  });

  it("flags extra primary declarations and nested function declarations", () => {
    const result = analyzeSource(
      parse(`
        export class A {}
        export default class B {}
        export function outer(): void {
          function inner(): void {}
          inner();
        }
      `),
      "src/fixture.ts",
      config,
    );
    expect(result.problems).toContain("src/fixture.ts: 2 primary exports exceeds 1");
    expect(result.problems.some((problem) => problem.includes("nested function declaration"))).toBe(true);
  });

  it("rejects malformed budgets", () => {
    expect(() => validateConfig({})).toThrow("budgets is required");
    expect(() =>
      validateConfig({ budgets: { src: {}, test: config.budgets.test }, primary: {}, directories: {} }),
    ).toThrow("budgets.src.maxLines must be a positive integer");
  });

  it("checks JSDoc names, optional/rest shape and return types", () => {
    const source = parse(`
      /**
       * @param {string} missing
       * @returns {number}
       */
      function first(value: string): string { return value; }

      /**
       * @param {number} [count]
       * @param {...string} values
       * @returns {string}
       */
      function second(count: number | undefined, ...values: string[]): string {
        return String(count) + values.join("");
      }
    `);
    const problems = checkJSDocSource(source);
    expect(problems.some((problem) => problem.includes("missing does not name a parameter"))).toBe(true);
    expect(problems.some((problem) => problem.includes("@returns"))).toBe(true);
    expect(problems.some((problem) => problem.includes("second"))).toBe(false);
  });
});
