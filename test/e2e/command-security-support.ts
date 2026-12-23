import { describe, it } from 'vitest';
import type { FakeEditor, FakeToolContext } from '../helpers.js';
import {
  jsonRecordOf,
  recordOf,
  stringOf,
} from '../values.js';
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

/**
 * Registers every named handler as one test, in declaration order.
 *
 * @param cases - Named handlers.
 */
export const register = (cases: readonly SuiteCase[]): void => {
  for (const [name, run] of cases) {
    it(name, run);
  }
};

/** Builds one named test row. */
export const suiteCase = (name: string, run: SuiteRun): SuiteCase => [name, run];

/**
 * Registers a named suite of cases.
 *
 * @param title - Suite title.
 * @param cases - Named handlers.
 */
export const suite = function suite(title: string, cases: readonly SuiteCase[]): void {
  describe(title, (): void => {
    register(cases);
  });
};

type EnvelopeRunner = (
  tool: DeepReadonly<EditorTool>,
  input: unknown,
  context: DeepReadonly<FakeToolContext>,
) => Promise<Envelope>;

/** Runs a plugin tool and returns its rendered envelope. */
export const execEnvelope: EnvelopeRunner = async (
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
export const execRecord = async (
  tool: DeepReadonly<EditorTool>,
  input: unknown,
  context: DeepReadonly<FakeToolContext>,
): Promise<Record<string, unknown>> => jsonRecordOf((await execEnvelope(
  tool,
  input,
  context,
)).content);
