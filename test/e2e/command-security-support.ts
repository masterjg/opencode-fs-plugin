import { describe, it } from 'vitest';
import type { FakeEditor, FakeToolContext } from '../helpers.js';
import {
  jsonRecordOf,
  recordOf,
  stringOf,
} from '../values.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { decodeHookTriples } from './command-data-tables.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

/** One tool registered by the loaded plugin. */
export type EditorTool = FakeEditor['tools'][number];

/** One named test handler. */
export type SuiteRun = () => void | Promise<void>;

/** One named test handler tuple. */
export type SuiteCase = readonly [name: string, run: SuiteRun];

/** The rendered envelope returned by a plugin tool. */
export interface Envelope {
  readonly content: string;
  readonly metadata: Record<string, unknown>;
}

/** Registers every named handler as one test, in declaration order. */
export const register = (cases: readonly SuiteCase[]): void => {
  cases.forEach(([name, run]: SuiteCase): void => {
    it(name, run);
  });
};

/** Builds one named test row. */
export const suiteCase = (name: string, run: SuiteRun): SuiteCase => {
  const entry: SuiteCase = [name, run];
  return entry;
};

/** Registers a named suite of cases. */
export const suite = (title: string, cases: readonly SuiteCase[]): void => {
  describe(title, (): void => {
    register(cases);
  });
};

/** Registers a named suite decoded from a compact JSON table. */
export const suiteTable = function suiteTable(
  text: string,
  hooks: readonly (() => void | Promise<void>)[],
): void {
  const rows = decodeHookTriples(text, hooks);
  const first = rows[ZERO];
  if (typeof first === 'undefined') {
    return;
  }
  const cases: readonly SuiteCase[] = rows.map((row): SuiteCase => [row[ONE], row[TWO]]);
  suite(first[ZERO], cases);
};

/** Runs a plugin tool and returns its rendered envelope. */
export const execEnvelope = async (
  tool: DeepReadonly<EditorTool>,
  input: unknown,
  context: DeepReadonly<FakeToolContext>,
): Promise<Envelope> => {
  const raw: unknown = await tool.execute(input, context);
  const record: Record<string, unknown> = recordOf(raw, 'tool result');
  const metadata: Record<string, unknown> = recordOf(record.metadata, 'tool metadata');
  return { content: stringOf(record.content, 'tool content'), metadata };
};

/** Runs a plugin tool and parses its JSON content. */
export const execRecord = async function execRecord(
  spec: Readonly<{
    context: DeepReadonly<FakeToolContext>;
    input: unknown;
    tool: DeepReadonly<EditorTool>;
  }>,
): Promise<Record<string, unknown>> {
  const result: Envelope = await execEnvelope(
    spec.tool,
    spec.input,
    spec.context,
  );
  return jsonRecordOf(result.content);
};
