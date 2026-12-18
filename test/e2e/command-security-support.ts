import type { FakeEditor, FakeToolContext } from "../helpers.js";
import { jsonRecordOf, recordOf, stringOf } from "../values.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { it } from "vitest";

/** One tool registered by the loaded plugin. */
export type EditorTool = FakeEditor["tools"][number];

/** One named test handler. */
export type SuiteCase = readonly [name: string, run: () => void | Promise<void>];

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
export const register = ((cases: readonly SuiteCase[]): void => {
  for (const [name, run] of cases) {it((name), (run));}
});

/**
 * Runs a plugin tool and returns its rendered envelope.
 *
 * @param tool - Tool to run.
 * @param input - Raw tool input.
 * @param context - Tool context.
 * @returns The envelope.
 */
export const execEnvelope = (async function execEnvelope(
  tool: DeepReadonly<EditorTool>,
  input: unknown,
  context: DeepReadonly<FakeToolContext>,
): Promise<Envelope> {
  const raw: unknown = await tool.execute((input), (context));
  const record: Record<string, unknown> = recordOf((raw), ("tool result"));
  const metadata: Record<string, unknown> = recordOf((record.metadata), ("tool metadata"));
  return { content: stringOf((record.content), ("tool content")), metadata };
});

/**
 * Runs a plugin tool and parses its JSON content.
 *
 * @param tool - Tool to run.
 * @param input - Raw tool input.
 * @param context - Tool context.
 * @returns The parsed record.
 */
export const execRecord = (async function execRecord(
  tool: DeepReadonly<EditorTool>,
  input: unknown,
  context: DeepReadonly<FakeToolContext>,
): Promise<Record<string, unknown>> {
  return jsonRecordOf(((await execEnvelope((tool), (input), (context))).content));
});
