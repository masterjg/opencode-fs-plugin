import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as fs from "node:fs/promises";
import plugin from "../../src/index.js";
import type { ToolSpec } from "../../src/core/types.js";
import { catTool } from "../../src/tools/cat.js";
import { commandTool } from "../../src/tools/command.js";
import { cpTool } from "../../src/tools/cp.js";
import { makePluginHarness, makeRoot } from "../helpers.js";
import { MANIFESTS } from "./manifests/index.js";
import { PENDING_TOOLS } from "./pending.js";
import { manifestCases } from "./types.js";
import type { ConformanceCase, ConformanceManifest } from "./types.js";

/** The JSON-schema slice the gate interprets. */
interface JsonSchema {
  readonly type?: string;
  readonly const?: unknown;
  readonly anyOf?: readonly JsonSchema[];
  readonly enum?: readonly unknown[];
  readonly items?: JsonSchema;
  readonly limits?: Readonly<{ minLength?: number; minItems?: number; minimum?: number; maximum?: number }>;
  readonly additionalProperties?: boolean;
  readonly description?: string;
  readonly required?: readonly string[];
  readonly properties?: Readonly<Record<string, JsonSchema>>;
}

/** One registered tool's schema. */
type RegisteredTool = Readonly<{ name: string; input: JsonSchema }>;

/** Static tool switches the gate needs. */
type ToolMetadata = Pick<ToolSpec<never>, "name" | "pipeable" | "mutates">;

/** One tool's audit inputs. */
interface Audit {
  readonly tool: RegisteredTool;
  readonly cases: readonly ConformanceCase[];
  readonly problems: string[];
}

const SPECS: readonly ToolMetadata[] = [catTool, cpTool, commandTool];

/** Schema-surface audit used by the registry gate. */
const AUDIT = {
  hasField(item: ConformanceCase, field: string): boolean {
    return Object.prototype.hasOwnProperty.call(item.input, field);
  },

  values(cases: readonly ConformanceCase[], field: string): unknown[] {
    return cases.filter((item) : boolean => AUDIT.hasField(item, field)).map((item) : unknown => item.input[field]);
  },

  invalid(cases: readonly ConformanceCase[], field: string, predicate: (value: unknown) => boolean): boolean {
    return cases.some((item) : boolean => AUDIT.hasField(item, field) && predicate(item.input[field]) && item.expect?.code === "invalid");
  },

  literals(schema: JsonSchema): unknown[] {
    if (schema.enum !== undefined) return [...schema.enum];
    return (schema.anyOf ?? []).flatMap((part: JsonSchema) : unknown[] => part.const === undefined ? [] : [part.const]);
  },

  boolean(audit: Audit, field: string, values: readonly unknown[]): void {
    if (!values.includes(true)) audit.problems.push(`${audit.tool.name}.${field}: no true case`);
    if (!values.includes(false)) audit.problems.push(`${audit.tool.name}.${field}: no false case`);
  },

  string(audit: Audit, schema: JsonSchema, field: string): void {
    if ((schema.limits?.minLength ?? 0) < 1) return;
    if (!AUDIT.invalid(audit.cases, field, (value: unknown) : boolean => value === "")) audit.problems.push(`${audit.tool.name}.${field}: no empty-string rejection`);
  },

  literalsFor(values: readonly unknown[], schema: JsonSchema, audit: Audit, field: string): void {
    for (const literal of AUDIT.literals(schema)) {
      if (!values.includes(literal)) audit.problems.push(`${audit.tool.name}.${field}: no ${JSON.stringify(literal)} case`);
    }
  },

  minimum(minimum: number, field: string, audit: Audit, values: readonly unknown[]): void {
    const missing: boolean = !values.includes(minimum);
    const unrejected: boolean = !AUDIT.invalid(audit.cases, field, (value: unknown) : boolean => typeof value === "number" && value < minimum);
    if (missing) audit.problems.push(`${audit.tool.name}.${field}: no minimum value`);
    if (unrejected) audit.problems.push(`${audit.tool.name}.${field}: no below-minimum rejection`);
  },

  maximum(maximum: number, values: readonly unknown[], field: string, audit: Audit): void {
    if (!AUDIT.invalid(audit.cases, field, (value: unknown) : boolean => typeof value === "number" && value > maximum)) audit.problems.push(`${audit.tool.name}.${field}: no above-maximum rejection`);
    if (!values.includes(maximum)) audit.problems.push(`${audit.tool.name}.${field}: no maximum value`);
  },

  arrayMulti(values: readonly unknown[], field: string, audit: Audit): void {
    const arrays: readonly unknown[][] = values.filter((value: unknown) : value is unknown[] => Array.isArray(value));
    if (!arrays.some((value: readonly unknown[]) : boolean => value.length >= 2)) audit.problems.push(`${audit.tool.name}.${field}: no multi-entry case`);
  },

  isEmptyEntry(value: unknown): boolean {
    return Array.isArray(value) && value.includes("");
  },

  arrayItems(audit: Audit, schema: JsonSchema, field: string): void {
    if ((schema.items?.limits?.minLength ?? 0) < 1) return;
    const covered: boolean = AUDIT.invalid(audit.cases, field, AUDIT.isEmptyEntry);
    if (!covered) audit.problems.push(`${audit.tool.name}.${field}: no empty-entry rejection`);
  },

  array(field: string, schema: JsonSchema, audit: Audit): void {
    if (schema.type !== "array") return;
    AUDIT.arrayEmpty(schema, audit, field);
    AUDIT.arrayMulti(AUDIT.values(audit.cases, field), field, audit);
    AUDIT.arrayItems(audit, schema, field);
  },

  fields(audit: Audit, properties: Readonly<Record<string, JsonSchema>>): void {
    for (const [field, schema] of Object.entries(properties)) {
      if (!audit.cases.some((item) : boolean => AUDIT.hasField(item, field))) audit.problems.push(`${audit.tool.name}.${field}: no case exercises the field`);
      const values: unknown[] = AUDIT.values(audit.cases, field);
      if (schema.type === "boolean") AUDIT.boolean(audit, field, values);
      if (schema.type === "string") AUDIT.string(audit, schema, field);
      if (schema.type === "integer") AUDIT.numeric(field, schema, audit);
      AUDIT.literalsFor(values, schema, audit, field);
      AUDIT.array(field, schema, audit);
    }
  },

  arrayEmpty(schema: JsonSchema, audit: Audit, field: string): void {
    const limits = schema.limits;
    if (limits?.minItems === undefined || limits.minItems < 1) return;
    const rejected: boolean = AUDIT.invalid(audit.cases, field, (value: unknown) : boolean => Array.isArray(value) && value.length === 0);
    if (!rejected) audit.problems.push(`${audit.tool.name}.${field}: no empty-array rejection`);
  },

  required(audit: Audit, required: readonly string[]): void {
    for (const field of required) {
      if (!audit.cases.some((item) : boolean => !AUDIT.hasField(item, field) && item.expect?.code === "invalid")) audit.problems.push(`${audit.tool.name}.${field}: no missing-field rejection`);
    }
  },

  unknown(audit: Audit, closed: boolean): void {
    if (!closed) return;
    const unknown: boolean = audit.cases.some((item) : boolean => Object.keys(item.input).some((key: string) : boolean => audit.tool.input.properties?.[key] === undefined) && item.expect?.code === "invalid");
    if (!unknown) audit.problems.push(`${audit.tool.name}: no unknown-property rejection`);
  },

  validPair(item: ConformanceCase, left: string, right: string): boolean {
    return AUDIT.hasField(item, left) && AUDIT.hasField(item, right) && item.expect?.code === undefined && item.expect?.blocked !== true && item.deny !== true;
  },

  pair(audit: Audit, left: string, right: string, exclusive: boolean): void {
    const paired: readonly ConformanceCase[] = audit.cases.filter((item) : boolean => AUDIT.hasField(item, left) && AUDIT.hasField(item, right));
    if (exclusive) {
      if (!paired.some((item) : boolean => item.expect?.code === "invalid")) audit.problems.push(`${audit.tool.name}.${left}+${right}: no exclusive rejection`);
      return;
    }
    if (!paired.some((item) : boolean => AUDIT.validPair(item, left, right))) audit.problems.push(`${audit.tool.name}.${left}+${right}: no successful pair case`);
  },

  rejections(audit: Audit, manifest: ConformanceManifest): void {
    AUDIT.required(audit, audit.tool.input.required ?? []);
    AUDIT.unknown(audit, audit.tool.input.additionalProperties === false);
    const exclusive = new Set<string>((manifest.exclusive ?? []).map(([left, right]) : string => [left, right].sort().join("\u0000")));
    const fields: string[] = Object.keys(audit.tool.input.properties ?? {});
    for (const [index, left] of fields.entries()) {
      for (const right of fields.slice(index + 1)) AUDIT.pair(audit, left, right, exclusive.has([left, right].sort().join("\u0000")));
    }
  },

  numeric(field: string, schema: JsonSchema, audit: Audit): void {
    const values: unknown[] = AUDIT.values(audit.cases, field);
    const minimum: number | undefined = schema.limits?.minimum;
    const maximum: number | undefined = schema.limits?.maximum;
    if (minimum !== undefined) AUDIT.minimum(minimum, field, audit, values);
    if (maximum !== undefined) AUDIT.maximum(maximum, values, field, audit);
  },

  pipe(audit: Audit, pipeable: unknown): void {
    const tested: boolean = audit.cases.some((item) : boolean => item.pipeInput !== undefined);
    if (pipeable !== false && !tested) audit.problems.push(`${audit.tool.name}: no pipe-stage case`);
  },

  denial(audit: Audit, mutates: boolean): void {
    if (!mutates) return;
    const denied: boolean = audit.cases.some((item) : boolean => item.deny === true && (item.expect?.files ?? []).some((file) : boolean => file.exists !== undefined));
    if (!denied) audit.problems.push(`${audit.tool.name}: no denial case proving a missing side effect`);
  },

  background(audit: Audit, field: string): void {
    if (!audit.cases.some((item) : boolean => item.input[field] === true)) audit.problems.push(`${audit.tool.name}: no background case`);
    if (!audit.cases.some((item) : boolean => item.input[field] === false)) audit.problems.push(`${audit.tool.name}: no foreground case`);
  },

  workflows(audit: Audit, spec: ToolMetadata | undefined): void {
    if (spec === undefined) return;
    AUDIT.pipe(audit, spec.pipeable);
    AUDIT.denial(audit, spec.mutates);
    AUDIT.background(audit, "background");
  },

  manifests(tools: ReadonlyMap<string, RegisteredTool>): string[] {
    const problems: string[] = [];
    for (const manifest of MANIFESTS) {
      const tool: RegisteredTool | undefined = tools.get(manifest.tool);
      if (tool === undefined) {
        problems.push(`${manifest.tool}: manifest has no registered tool`);
        continue;
      }
      const audit: Audit = { tool, cases: manifestCases(manifest), problems };
      AUDIT.fields(audit, tool.input.properties ?? {});
      AUDIT.rejections(audit, manifest);
      AUDIT.workflows(audit, SPECS.find((entry: ToolMetadata) : boolean => entry.name === tool.name));
    }
    return problems;
  },
} as const;

let toolsByName: ReadonlyMap<string, RegisteredTool> = new Map();
let disposePlugin: (() => void) | undefined;
let gateRoot: string = "";

beforeAll(async () : Promise<void> => {
  gateRoot = await makeRoot("fs-conformance-gate-");
  const harness = makePluginHarness(gateRoot);
  disposePlugin = (await plugin.setup(harness.context as never)) as (() => void) | undefined;
  toolsByName = new Map(harness.editor.tools.map((tool) : [string, RegisteredTool] => [tool.name, { name: tool.name, input: tool.input as JsonSchema }]));
});

afterAll(async () : Promise<void> => {
  if (disposePlugin !== undefined) disposePlugin();
  await fs.rm(gateRoot, { recursive: true, force: true });
});

describe("conformance registry gate", () : void => {
  it("accounts for every registered tool", () : void => {
    const manifestNames: readonly string[] = MANIFESTS.map((manifest: ConformanceManifest) : string => manifest.tool);
    const registered: readonly string[] = [...toolsByName.keys()];
    const accounted = new Set<string>([...manifestNames, ...PENDING_TOOLS]);
    expect(new Set(manifestNames).size).toBe(manifestNames.length);
    expect(new Set(PENDING_TOOLS).size).toBe(PENDING_TOOLS.length);
    expect(registered.filter((name: string) : boolean => !accounted.has(name))).toEqual([]);
    expect([...accounted].filter((name: string) : boolean => !toolsByName.has(name))).toEqual([]);
    expect(manifestNames.filter((name: string) : boolean => PENDING_TOOLS.includes(name))).toEqual([]);
  });

  it("enforces the manifest schema surface", () : void => {
    expect(AUDIT.manifests(toolsByName)).toEqual([]);
  });
});
