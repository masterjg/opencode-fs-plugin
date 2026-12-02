import { describe, expect, it } from "vitest";
import ts from "typescript";

interface Budget {
  maxLines: number;
  maxFunctions: number;
  maxComplexity: number;
  maxExports: number;
}

interface Config {
  budgets: { src: Budget; test: Budget };
  directories: {
    "src/core": number;
    "src/tools": number;
    "test/e2e": number;
    "test/unit": number;
    test: number;
  };
}

interface Analysis {
  metrics: {
    file: string;
    lines: number;
    functions: number;
    namedFunctions: number;
    complexity: number;
    exports: number;
    primary: number;
  };
  problems: string[];
}

const config: Config = {
  budgets: {
    src: {
      maxLines: 950,
      maxFunctions: 30,
      maxComplexity: 180,
      maxExports: 25,
    },
    test: {
      maxLines: 2800,
      maxFunctions: 30,
      maxComplexity: 210,
      maxExports: 12,
    },
  },
  directories: {
    "src/core": 20,
    "src/tools": 65,
    "test/e2e": 40,
    "test/unit": 20,
    test: 10,
  },
};

interface StandardsChecker {
  analyzeSource: (sourceFile: ts.SourceFile, relative: string, settings: Config) => Analysis;
  collectAnnotationProblems: (file: string, text: string) => string[];
  validateConfig: (raw: unknown) => Config;
}

interface JSDocChecker {
  checkJSDocSource: (sourceFile: ts.SourceFile) => string[];
}

const standardsModuleUrl: string = new URL("../../scripts/check-standards.mjs", import.meta.url).href;
const jsdocModuleUrl: string = new URL("../../scripts/check-jsdoc-types.mjs", import.meta.url).href;
const standardsChecker: StandardsChecker = await import(standardsModuleUrl);
const jsdocChecker: JSDocChecker = await import(jsdocModuleUrl);
const analyze: (sourceFile: ts.SourceFile, relative: string, settings: Config) => Analysis = standardsChecker.analyzeSource;
const annotations: (file: string, text: string) => string[] = standardsChecker.collectAnnotationProblems;
const validate: (raw: unknown) => Config = standardsChecker.validateConfig;
const checkJSDoc: (sourceFile: ts.SourceFile) => string[] = jsdocChecker.checkJSDocSource;

/**
 * Parses fixture text as a TypeScript source file.
 *
 * @param {string} text
 * @returns {ts.SourceFile}
 */
function parse(text: string): ts.SourceFile {
  return ts.createSourceFile(
    "fixture.ts",
    text,
    ts.ScriptTarget.Latest,
    true,
  );
}

describe("standards checker", () : void => {
  it("counts every exported symbol once", () : void => {
    const result: Analysis = analyze(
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

  it("counts callbacks and their complexity without double counting", () : void => {
    const result: Analysis = analyze(
      parse("export const f = (): number => { const g = (): number => 1; return g(); };"),
      "src/fixture.ts",
      config,
    );
    expect(result.metrics.functions).toBe(2);
    expect(result.metrics.namedFunctions).toBe(2);
    expect(result.metrics.complexity).toBe(2);
  });

  it("requires exactly one designated primary", () : void => {
    const missing: Analysis = analyze(
      parse("export function a(): void {} export function b(): void {}"),
      "src/fixture.ts",
      config,
    );
    expect(missing.problems).toContain("src/fixture.ts: missing primary export");
    const arrow: Analysis = analyze(
      parse("/** @primary */ export const a = (): void => {};"),
      "src/fixture.ts",
      config,
    );
    expect(arrow.problems.some((problem: string) : boolean => problem.includes("primary"))).toBe(false);
    expect(arrow.metrics.primary).toBe(1);
    const paired: Analysis = analyze(
      parse("export const a: ToolSpec<Input> = x; export const b: ToolSpec<Input> = y;"),
      "src/tools/gzip.ts",
      config,
    );
    expect(paired.problems.some((problem: string) : boolean => problem.includes("primary"))).toBe(false);
    expect(paired.metrics.primary).toBe(2);
    const reexported: Analysis = analyze(
      parse("function a(): void {} function b(): void {} export { a, b };"),
      "src/fixture.ts",
      config,
    );
    expect(reexported.problems).toContain("src/fixture.ts: missing primary export");
    const taggedReexport: Analysis = analyze(
      parse("/** @primary */ function a(): void {} function b(): void {} export { a, b };"),
      "src/fixture.ts",
      config,
    );
    expect(taggedReexport.problems.some((problem: string) : boolean => problem.includes("primary"))).toBe(false);
    expect(taggedReexport.metrics.primary).toBe(1);
    const defaultFunction: Analysis = analyze(
      parse("export default function f(): void {}"),
      "src/fixture.ts",
      config,
    );
    expect(defaultFunction.problems.some((problem: string) : boolean => problem.includes("primary"))).toBe(false);
    expect(defaultFunction.metrics.primary).toBe(1);
    const defaultReexport: Analysis = analyze(
      parse("function a(): void {} export { a as default };"),
      "src/fixture.ts",
      config,
    );
    expect(defaultReexport.problems.some((problem: string) : boolean => problem.includes("primary"))).toBe(false);
    expect(defaultReexport.metrics.primary).toBe(1);
    const declaredLater: Analysis = analyze(
      parse("export { a };\n/** @primary */\nfunction a(): void {}"),
      "src/fixture.ts",
      config,
    );
    expect(declaredLater.problems.some((problem: string) : boolean => problem.includes("primary"))).toBe(false);
    expect(declaredLater.metrics.primary).toBe(1);
  });

  it("flags extra primary declarations and nested function declarations", () : void => {
    const result: Analysis = analyze(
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
    expect(result.problems.some((problem: string) : boolean => problem.includes("nested function declaration"))).toBe(true);
  });

  it("flags unannotated arrow, function and as-const bindings", () : void => {
    const problems: string[] = annotations(
      "src/fixture.ts",
      `
        const arrow = (x: number): number => x;
        const expression = function (x: number): number { return x; };
        const literal = "x" as const;
        const ok: number = 1;
      `,
    );
    expect(problems.some((problem: string) : boolean => problem.includes("binding arrow"))).toBe(true);
    expect(problems.some((problem: string) : boolean => problem.includes("binding expression"))).toBe(true);
    expect(problems.some((problem: string) : boolean => problem.includes("binding literal"))).toBe(true);
    expect(problems.some((problem: string) : boolean => problem.includes("binding ok"))).toBe(false);
  });

  it("requires a typed identifier or narrow Iterable assertion for loop sources", () : void => {
    const problems: string[] = annotations(
      "src/fixture.ts",
      `
        const array: string[] = [];
        const loose: unknown = [];
        const typed: Iterable<string> = array;
        for (const value of array) void value;
        for (const value of typed) void value;
        for (const value of (array as Iterable<string>)) void value;
        for (const value of (loose as unknown as Iterable<string>)) void value;
        for (const value of (array as unknown as Iterable<string>)) void value;
        for (const value of (array as string[])) void value;
      `,
    );
    expect(problems.filter((problem: string) : boolean => problem.includes("loop source"))).toHaveLength(3);
  });

  it("requires explicit setter and signature parameter types", () : void => {
    const problems: string[] = annotations(
      "src/fixture.ts",
      `
        class Fixture {
          value: string = "";
          set item(next) { this.value = next; }
        }
        interface Signature { method(value): void; }
        type Callback = (value) => void;
      `,
    );
    expect(problems.some((problem: string) : boolean => problem.includes("parameter next"))).toBe(true);
    expect(problems.filter((problem: string) : boolean => problem.includes("parameter value")).length).toBeGreaterThanOrEqual(2);
  });

  it("flags more than two in-line arguments, arrays, objects and tuples", () : void => {
    const result: Analysis = analyze(
      parse(`
        const value: number = f(1, 2, 3);
        const items: number[] = [1, 2, 3];
        const object: { a: number; b: number; c: number } = { a: 1, b: 2, c: 3 };
        type Tuple = [string, string, string];
      `),
      "src/fixture.ts",
      config,
    );
    expect(result.problems.filter((problem: string) : boolean => problem.includes("one per line"))).toHaveLength(4);
  });

  it("flags list items indented past two spaces beyond the opener", () : void => {
    const result: Analysis = analyze(
      parse(`
        const value: number = f(
                              1,
                              2,
                              3,
                            );
      `),
      "src/fixture.ts",
      config,
    );
    expect(result.problems.some((problem: string) : boolean => problem.includes("list item must be indented"))).toBe(true);
  });

  it("accepts one-per-line arguments and collection items", () : void => {
    const result: Analysis = analyze(
      parse(`
        const value: number = f(
          1,
          2,
          3,
        );
        const items: number[] = [
          1,
          2,
          3,
        ];
        const object: { a: number; b: number; c: number } = {
          a: 1,
          b: 2,
          c: 3,
        };
        type Tuple = [
          string,
          string,
          string,
        ];
      `),
      "src/fixture.ts",
      config,
    );
    expect(result.problems.some((problem: string) : boolean => problem.includes("one per line"))).toBe(false);
  });

  it("rejects malformed budgets", () : void => {
    expect(() : void => validate({})).toThrow("budgets is required");
    expect(() : void =>
      validate({
        budgets: {
          src: {},
          test: config.budgets.test,
        },
        directories: {},
      }),
    ).toThrow("budgets.src.maxLines must be a positive integer");
  });

  it("checks JSDoc names, optional/rest shape and return types", () : void => {
    const source: ts.SourceFile = parse(`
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
      function second(count?: number, ...values: string[]): string {
        return String(count) + values.join("");
      }
    `);
    const problems: string[] = checkJSDoc(source);
    expect(problems.some((problem: string) : boolean => problem.includes("missing does not name a parameter"))).toBe(true);
    expect(problems.some((problem: string) : boolean => problem.includes("@returns"))).toBe(true);
    expect(problems.some((problem: string) : boolean => problem.includes("second"))).toBe(false);
  });

  it("rejects missing tags, optional/rest notation and destructured mismatches", () : void => {
    const source: ts.SourceFile = parse(`
      /** @returns {void} */
      function missing(value: string): void {}

      /** @param {string} value @returns {void} */
      function optional(value?: string): void {}

      /** @param {string} values @returns {void} */
      function rest(...values: string[]): void {}

      /** @param {number} name @returns {void} */
      function destructured({ name }: { name: number }): void {}

      /** @param {string} name @returns {void} */
      function wrong({ name }: { name: number }): void {}

      /** @param {number} options.name @returns {void} */
      function nested(options: { name: number }): void {}

      /**
       * @param {string} [profile.name]
       * @returns {void}
       */
      function optionalNested(profile: { name?: string }): void {}

      /** @param {string} value */
      function noReturn(value: string): string { return value; }
    `);
    const problems: string[] = checkJSDoc(source);
    expect(problems.some((problem: string) : boolean => problem.includes("missing @param value"))).toBe(true);
    expect(problems.some((problem: string) : boolean => problem.includes("value must use [name]"))).toBe(true);
    expect(problems.some((problem: string) : boolean => problem.includes("values must use a rest type"))).toBe(true);
    expect(problems.some((problem: string) : boolean => problem.includes("@param name: JSDoc {string}"))).toBe(true);
    expect(problems.some((problem: string) : boolean => problem.includes("destructured"))).toBe(false);
    expect(problems.some((problem: string) : boolean => problem.includes("nested"))).toBe(false);
    expect(problems.some((problem: string) : boolean => problem.includes("profile"))).toBe(false);
    expect(problems.filter((problem: string) : boolean => problem.includes("missing @returns"))).toHaveLength(1);
  });

  it("resolves named interface and type-alias properties", () : void => {
    const source: ts.SourceFile = parse(`
      interface Profile { name: string; }
      type Alias = { name: string };
      type Pair = [string, number];

      /**
       * @param {string} profile.name
       * @returns {void}
       */
      function named(profile: Profile): void {}

      /**
       * @param {string} alias.name
       * @returns {void}
       */
      function aliased(alias: Alias): void {}

      /**
       * @param {string} pair.0
       * @returns {void}
       */
      function tuple(pair: Pair): void {}

      /**
       * @param {string} missing.name
       * @returns {void}
       */
      function unresolved(missing: Missing): void {}
    `);
    const problems: string[] = checkJSDoc(source);
    expect(problems.some((problem: string) : boolean => problem.includes("named"))).toBe(false);
    expect(problems.some((problem: string) : boolean => problem.includes("aliased"))).toBe(false);
    expect(problems.some((problem: string) : boolean => problem.includes("tuple"))).toBe(false);
    expect(problems.some((problem: string) : boolean => problem.includes("resolvable"))).toBe(true);
  });

  it("requires JSDoc on exported defaults, arrows and public property arrows", () : void => {
    const source: ts.SourceFile = parse(`
      export default function (): void {}
      export const exportedArrow = (): void => {};
      export class Widget {
        run = (): void => {};
        private hidden = (): void => {};
        method(): void {}
      }
    `);
    const problems: string[] = checkJSDoc(source);
    expect(problems.filter((problem: string) : boolean => problem.includes("missing JSDoc"))).toHaveLength(5);
    const documented: ts.SourceFile = parse(`
      /** Default entry point. */
      export default function (): void {}
    `);
    expect(checkJSDoc(documented).some((problem: string) : boolean => problem.includes("missing JSDoc"))).toBe(false);
  });
});
