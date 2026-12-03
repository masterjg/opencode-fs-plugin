import type { PermissionAssertInput } from "../../src/core/permissions.js";

/** One fixture write, mode change, symlink, directory, or timestamp update. */
export type FixtureOp =
  | { readonly op: "write"; readonly path: string; readonly content: string; readonly mode?: number }
  | { readonly op: "writeBase64"; readonly path: string; readonly data: string; readonly mode?: number }
  | { readonly op: "mkdir"; readonly path: string }
  | { readonly op: "symlink"; readonly path: string; readonly target: string }
  | { readonly op: "chmod"; readonly path: string; readonly mode: number }
  | { readonly op: "utimes"; readonly path: string; readonly atime: number; readonly mtime: number }
  | { readonly op: "tool"; readonly tool: string; readonly input: Readonly<Record<string, unknown>> }
  | { readonly op: "job"; readonly tool: string; readonly input: Readonly<Record<string, unknown>> };

/** One expected permission request. */
interface PermissionExpectation {
  readonly action: string;
  readonly resources?: readonly string[];
}

/** One expected filesystem state after a run. */
export type FileExpectation = Readonly<{
  path: string;
  mode?: number;
  directory?: boolean;
  exists?: boolean;
  content?: string;
  symlink?: string;
}>;

/** Declarative assertions for one conformance invocation. */
export type ConformanceExpect = Readonly<{
  contentEquals?: string;
  contentContains?: string;
  contentMatches?: RegExp;
  code?: string;
  blocked?: boolean;
  rejected?: boolean;
  errorContains?: string;
  metadata?: Readonly<Record<string, unknown>>;
  files?: readonly FileExpectation[];
  requests?: readonly PermissionExpectation[];
}>;

/** The terminal state of one invocation. */
type ConformanceOutcome = Readonly<{
  rejected: boolean;
  failure: { error: unknown; requests: readonly PermissionAssertInput[] };
}>;

/** Normalized plugin result seen by a custom conformance check. */
export type ConformanceResult = Readonly<{
  content: string;
  metadata: Readonly<Record<string, unknown>>;
  outcome: ConformanceOutcome;
}>;

/** Values available to a custom conformance check. */
export type ConformanceContext = Readonly<{ root: string }>;

/** One plugin-level invocation and its assertions. */
export interface ConformanceCase {
  readonly name: string;
  readonly input: Readonly<Record<string, unknown>>;
  /** When set, invoke the tool as a pipe stage with this initial stdin. */
  readonly pipeInput?: string;
  /** Deny every permission request before the tool read or mutation. */
  readonly deny?: boolean;
  readonly expect?: ConformanceExpect;
  /** Named check from the conformance registry. */
  readonly check?: string;
}

/** A related case group executed in one test after one plugin setup. */
interface ConformanceMatrix {
  readonly name: string;
  readonly cases: readonly ConformanceCase[];
}

/** One tool's conformance manifest. */
export interface ConformanceManifest {
  readonly tool: string;
  readonly cases: readonly ConformanceCase[];
  readonly setup?: readonly FixtureOp[];
  /** Start a local HTTP fixture server and expose `{{base}}`. */
  readonly server?: boolean;
  /** Plugin options, such as command allowlists, used for every case. */
  readonly options?: Readonly<Record<string, unknown>>;
  /** Extra runtime environment entries for every case. */
  readonly env?: Readonly<Record<string, string>>;
  /** Field pairs that must only appear together on the rejection path. */
  readonly exclusive?: readonly (readonly [string, string])[];
  readonly matrices?: readonly ConformanceMatrix[];
}

/**
 * Flattens every case of a manifest, matrix members included.
 *
 * @param manifest - Tool manifest.
 * @returns Every case in declaration order.
 */
export function manifestCases(manifest: ConformanceManifest): readonly ConformanceCase[] {
  const matrices: readonly ConformanceCase[] = (manifest.matrices ?? []).flatMap((matrix: ConformanceMatrix) : readonly ConformanceCase[] => matrix.cases);
  return [...manifest.cases, ...matrices];
}
