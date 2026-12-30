import { FsError } from '@/core/errors/fs-error.js';
import { MutableSchemaParameterCopier } from '@/core/schema/mutable-schema-parameter-copier.js';
import type { RecordingInvocationLog } from '@support/execution/recording-invocation-log.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';
import type { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

interface DemoInput {
  readonly value?: string;
}

/**
 * Builds the demo tool.
 *
 * @param name The name input.
 * @param builder The builder input.
 * @param outcome The outcome input.
 * @param log The log input.
 * @returns The resulting value.
 */
export const buildDemoTool = (
  name: string,
  builder: Ro<TypeBoxSchemaBuilder>,
  outcome: 'ok' | 'outside',
  log: Ro<RecordingInvocationLog>,
): ToolSpec<DemoInput> => ({
  description: 'Demo tool.',
  mutates: false,
  name,
  pipeable: false,

  /**
   * Runs the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  run: async (ctx: Ro<RunContext>, input: Ro<DemoInput>): Promise<ToolResult> => {
    await Promise.resolve();
    log.add({ input: { ...input }, tmpdir: ctx.tmpdir });
    if (outcome === 'outside') {
      throw new FsError('outside failure', 'outside');
    }
    return {
      metadata: { echoed: true },
      stdout: Buffer.from(input.value ?? 'ok'),
    };
  },
  schema: new MutableSchemaParameterCopier().copy(builder.object({
    value: builder.optional(builder.string()),
  }, { additionalProperties: false })),
});
