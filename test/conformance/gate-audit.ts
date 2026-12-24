import {
  type Audit,
  hasField,
  type RegisteredTool,
} from './gate-schema.js';
import {
  type ConformanceCase,
  type ConformanceManifest,
  type FileExpectation,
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
import { MANIFESTS } from './manifests/index.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { ToolSpec } from '../../src/core/types.js';

/** Static tool switches the gate needs. */
type ToolMetadata = Pick<ToolSpec<never>, 'name' | 'pipeable' | 'mutates'>;

const SPECS: readonly ToolMetadata[] = [
  catTool,
  cpTool,
  commandTool,
];

const pairKey = (left: string, right: string): string => [left, right].sort().join('\u0000');

/** Reports each missing boolean switch case. */
const background = function background(audit: Audit, field: string): void {
  if (audit.tool.input.properties?.[field] === NO_VALUE) {
    return;
  }
  const cases = [
    { expected: true, label: 'no background case' },
    { expected: false, label: 'no foreground case' },
  ];
  for (const entry of cases) {
    const found = audit.cases.some((item): boolean => item.input[field] === entry.expected);
    if (!found) {
      audit.report(`${audit.tool.name}: ${entry.label}`);
    }
  }
};

const missesFile = (item: DeepReadonly<ConformanceCase>): boolean => {
  const files: readonly FileExpectation[] = item.expect?.files ?? [];
  return files.some((file): boolean => file.exists !== NO_VALUE);
};

const openExpectation = (item: DeepReadonly<ConformanceCase>): boolean => {
  const blocked: boolean = item.expect?.blocked ?? false;
  const denied: boolean = item.deny ?? false;
  return item.expect?.code === NO_VALUE && !blocked && !denied;
};

const validPair = (
  item: DeepReadonly<ConformanceCase>,
  left: string,
  right: string,
): boolean => hasField(item, left) && hasField(item, right) && openExpectation(item);

/** Reports a missing denial case that proves a missing side effect. */
const denial = function denial(audit: Audit, mutates: boolean): void {
  if (mutates && !audit.cases.some((item): boolean => (item.deny ?? false) && missesFile(item))) {
    audit.report(`${audit.tool.name}: no denial case proving a missing side effect`);
  }
};

/** Audits one field pair. */
const pair = function pair(audit: Audit, left: string, right: string, exclusive: boolean): void {
  const paired: readonly DeepReadonly<ConformanceCase>[] = audit.cases.filter(
    (item): boolean => hasField(item, left) && hasField(item, right),
  );
  const label: string = `${audit.tool.name}.${left}+${right}`;
  if (exclusive) {
    if (!paired.some((item): boolean => item.expect?.code === 'invalid')) {
      audit.report(`${label}: no exclusive rejection`);
    }
    return;
  }
  if (!paired.some((item): boolean => validPair(
    item,
    left,
    right,
  ))) {
    audit.report(`${label}: no successful pair case`);
  }
};

/** Reports a missing pipe-stage case. */
const pipe = function pipe(audit: Audit, pipeable: unknown): void {
  const tested: boolean = audit.cases.some((item): boolean => item.pipeInput !== NO_VALUE);
  if (pipeable !== false && !tested) {
    audit.report(`${audit.tool.name}: no pipe-stage case`);
  }
};

/** Audits required fields, unknown properties, and exclusive field pairs. */
const rejections = function rejections(audit: Audit, manifest: DeepReadonly<ConformanceManifest>): void {
  required(audit, audit.tool.input.required ?? []);
  unknown(audit, !(audit.tool.input.additionalProperties ?? true));
  const exclusive: Set<string> = new Set(
    (manifest.exclusive ?? []).map(([left, right]): string => pairKey(left, right)),
  );
  const names: string[] = Object.keys(audit.tool.input.properties ?? {});
  names.forEach((left: string, index: number): void => {
    const later: readonly string[] = names.slice(index + mv('magic1'));
    later.forEach((right: string): void => {
      const joined: string = pairKey(left, right);
      pair(
        audit,
        left,
        right,
        exclusive.has(joined),
      );
    });
  });
};

/** Audits static tool workflow cases. */
const workflows = (audit: Audit, spec: ToolMetadata | undefined): void => {
  if (spec === NO_VALUE) {
    return;
  }
  pipe(audit, spec.pipeable);
  denial(audit, spec.mutates);
  background(audit, 'background');
};

/** Collects every manifest schema problem. */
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
    const audit: Audit = { ...{ cases: manifestCases(manifest), tool }, ...{ report: (problem: string): void => {
      problems.push(problem);
    } } };
    fields(audit, tool.input.properties ?? {});
    rejections(audit, manifest);
    workflows(audit, SPECS.find((entry: ToolMetadata): boolean => entry.name === tool.name));
  }
  return problems;
};

/** Captures the registered tool schemas from a fake editor. */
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
