import {
  type Audit,
  hasField,
  type RegisteredTool,
} from './gate-schema.js';
import {
  type ConformanceCase,
  type ConformanceManifest,
  manifestCases,
} from './types.js';
import {
  fields,
  required,
  unknown,
} from './gate-fields.js';
import { catTool } from '../../src/tools/cat.js';
import { commandTool } from '../../src/tools/command.js';
import { cpTool } from '../../src/tools/cp.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { FakeEditor } from '../helpers.js';
import { magic1 } from '../magic-numbers.js';
import { MANIFESTS } from './manifests/index.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { ToolSpec } from '../../src/core/types.js';

/** Static tool switches the gate needs. */
type ToolMetadata = Pick<ToolSpec<never>, 'name' | 'pipeable' | 'mutates'>;

const SPECS: readonly ToolMetadata[] = [
  catTool,
  cpTool,
  commandTool,
];

/**
 * Reports a missing background or foreground case.
 *
 * @param audit - Audit collector.
 * @param field - Background field name.
 */
const background = function background(audit: Audit, field: string): void {
  if (audit.tool.input.properties?.[field] === NO_VALUE) {
    return;
  }
  if (!audit.cases.some((item: DeepReadonly<ConformanceCase>): boolean => item.input[field] === true)) {
    audit.report(`${audit.tool.name}: no background case`);
  }
  if (!audit.cases.some((item): boolean => item.input[field] === false)) {
    audit.report(`${audit.tool.name}: no foreground case`);
  }
};

/**
 * Reports a missing denial case that proves a missing side effect.
 *
 * @param audit - Audit collector.
 * @param mutates - Whether the tool mutates.
 */
const denial = function denial(audit: Audit, mutates: boolean): void {
  if (!mutates) {
    return;
  }
  const denied: boolean = audit.cases.some(
    (item): boolean =>
      (item.deny ?? false) && (item.expect?.files ?? []).some((file): boolean => file.exists !== NO_VALUE),
  );
  if (!denied) {
    audit.report(`${audit.tool.name}: no denial case proving a missing side effect`);
  }
};

/**
 * Checks whether a case has an unblocked successful expectation.
 *
 * @param item - Conformance case.
 * @returns True when the case expects an unblocked result.
 */
const openExpectation = function openExpectation(item: DeepReadonly<ConformanceCase>): boolean {
  return item.expect?.code === NO_VALUE && !(item.expect?.blocked ?? false) && !(item.deny ?? false);
};

/**
 * Checks whether a case has both fields and expects success.
 *
 * @param item - Conformance case.
 * @param left - Left field.
 * @param right - Right field.
 * @returns True for an unblocked valid pair case.
 */
const validPair = function validPair(item: DeepReadonly<ConformanceCase>, left: string, right: string): boolean {
  return hasField(item, left) && hasField(item, right) && openExpectation(item);
};

/**
 * Audits one field pair.
 *
 * @param audit - Audit collector.
 * @param left - Left field.
 * @param right - Right field.
 * @param exclusive - Whether the pair is exclusive.
 */
const pair = function pair(audit: Audit, left: string, right: string, exclusive: boolean): void {
  const paired: readonly DeepReadonly<ConformanceCase>[] = audit.cases.filter(
    (item): boolean => hasField(item, left) && hasField(item, right),
  );
  if (exclusive) {
    if (!paired.some((item: DeepReadonly<ConformanceCase>): boolean => item.expect?.code === 'invalid')) {
      audit.report(`${audit.tool.name}.${left}+${right}: no exclusive rejection`);
    }
    return;
  }
  if (!paired.some((item): boolean => validPair(
    item,
    left,
    right,
  ))) {
    audit.report(`${audit.tool.name}.${left}+${right}: no successful pair case`);
  }
};

/**
 * Reports a missing pipe-stage case.
 *
 * @param audit - Audit collector.
 * @param pipeable - Tool pipe mode.
 */
const pipe = function pipe(audit: Audit, pipeable: unknown): void {
  const tested: boolean = audit.cases.some((item): boolean => item.pipeInput !== NO_VALUE);
  if (pipeable !== false && !tested) {
    audit.report(`${audit.tool.name}: no pipe-stage case`);
  }
};

/**
 * Audits required fields, unknown properties, and exclusive field pairs.
 *
 * @param audit - Audit collector.
 * @param manifest - Tool manifest.
 */
const rejections = function rejections(audit: Audit, manifest: DeepReadonly<ConformanceManifest>): void {
  required(audit, audit.tool.input.required ?? []);
  unknown(audit, !(audit.tool.input.additionalProperties ?? true));
  const exclusive: Set<string> = new Set(
    (manifest.exclusive ?? []).map(([left, right]): string => [left, right].sort().join('\u0000')),
  );
  const fieldsList: string[] = Object.keys(audit.tool.input.properties ?? {});
  for (const [index, left] of fieldsList.entries()) {
    for (const right of fieldsList.slice(index + magic1)) {
      pair(
        audit,
        left,
        right,
        exclusive.has([left, right].sort().join('\u0000')),
      );
    }
  }
};

/**
 * Audits static tool workflow cases.
 *
 * @param audit - Audit collector.
 * @param spec - Tool metadata when known.
 */
const workflows = function workflows(audit: Audit, spec: ToolMetadata | undefined): void {
  if (spec === NO_VALUE) {
    return;
  }
  pipe(audit, spec.pipeable);
  denial(audit, spec.mutates);
  background(audit, 'background');
};

/**
 * Collects every manifest schema problem.
 *
 * @param tools - Registered tools by name.
 * @returns Problem descriptions.
 */
export const manifestProblems = function manifestProblems(
  tools: DeepReadonly<ReadonlyMap<string, RegisteredTool>>,
): string[] {
  const problems: string[] = [];
  for (const manifest of MANIFESTS) {
    const tool: RegisteredTool | undefined = tools.get(manifest.tool);
    if (tool === NO_VALUE) {
      problems.push(`${manifest.tool}: manifest has no registered tool`);
      continue;
    }
    const audit: Audit = {
      cases: manifestCases(manifest),
      report: (problem: string): void => {
        problems.push(problem);
      },
      tool,
    };
    fields(audit, tool.input.properties ?? {});
    rejections(audit, manifest);
    workflows(
      audit,
      SPECS.find((entry: ToolMetadata): boolean => entry.name === tool.name),
    );
  }
  return problems;
};

/**
 * Captures the registered tool schemas from a fake editor.
 *
 * @param editor - Registered tool editor.
 * @returns Registered tools by name.
 */
export const registeredTools = function registeredTools(
  editor: DeepReadonly<FakeEditor>,
): ReadonlyMap<string, RegisteredTool> {
  return new Map(
    editor.tools.map((tool: RegisteredTool): readonly [string, RegisteredTool] => [
      tool.name,
      { input: tool.input, name: tool.name },
    ]),
  );
};
