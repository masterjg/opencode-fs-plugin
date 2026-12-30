import type { Handler as BaseToolHandler } from '@/core/contracts/tool/handler.js';
import type { Buf } from '@/core/readonly/buf.js';
import type { CollectedTextInput } from '@/core/text/collected-text-input.js';
import { CollectingTextLineMapper } from '@/core/text/collecting-text-line-mapper.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import type { TextInput as LineTextInput } from '@/core/text/line/text-input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { Environment as TextInputEnvironment } from '@/core/text/input/environment.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

interface TextToolRequest {
  readonly input: { readonly paths?: readonly string[] };
  readonly io: Ro<IO>;
}

/**
 * Shared sandbox readers and line mapper for text tool handlers.
 */
export abstract class ToolHandler<I> implements BaseToolHandler<I> {
  protected readonly inputs: TextInputEnvironment = new TextInputEnvironment();

  protected readonly mapper: CollectingTextLineMapper = new CollectingTextLineMapper();

  /**
   * Joins target groups, separating headed multi-file output with a blank line.
   *
   * @param groups The groups input.
   * @param header The header input.
   * @returns The resulting value.
   */
  private static joinTargetGroups(
    groups: readonly (readonly Buf[])[],
    header: boolean,
  ): Buffer[] {
    return groups.flatMap((group: readonly Buf[], index: number): Buffer[] => {
      if (header && index > SequenceIndexes.first) {
        return [Buffer.from('\n', 'utf8'), ...group];
      }
      return [...group];
    });
  }

  /**
   * Collects complete text input from files or stdin.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @returns The resulting value.
   */
  protected async collect(
    ctx: Ro<RunContext>,
    request: TextToolRequest,
  ): Promise<CollectedTextInput> {
    return await this.inputs.collector.read(
      ctx,
      request.input.paths ?? [],
      request.io.stdin,
    );
  }

  /**
   * Maps decoded line input from files or stdin through a renderer.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @param render The render input.
   * @returns The resulting value.
   */
  protected async mapLines(
    ctx: Ro<RunContext>,
    request: TextToolRequest,
    render: (line: Ro<TextLine>) => string | readonly string[],
  ): Promise<string[]> {
    const opened: LineTextInput = await this.readLines(ctx, request);
    return await this.mapper.map(opened.stream, render);
  }

  /**
   * Maps each resolved target stream through a selector and optional headers.
   *
   * @param ctx The ctx input.
   * @param targets The targets input.
   * @param header The header input.
   * @param select The select input.
   * @returns The resulting value.
   */
  protected async mapTargetData(
    ctx: Ro<RunContext>,
    targets: readonly InputTarget[],
    header: boolean,
    select: (stream: Ro<AsyncIterable<Buffer>>) => Promise<Buffer>,
  ): Promise<Buffer[]> {
    const groups: Buffer[][] = await ctx.tasks.map({
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      mapper: async (target: Ro<InputTarget>): Promise<Buffer[]> => {
        const data: Buffer = await select(this.inputs.stream.readFiles([target.full]));
        if (!header) {
          return [data];
        }
        return [
          Buffer.from(`==> ${target.requested} <==\n`, 'utf8'),
          data,
        ];
      },
      signal: ctx.signal,
    });
    return ToolHandler.joinTargetGroups(groups, header);
  }

  /**
   * Opens line-oriented text input from files or stdin.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @returns The resulting value.
   */
  protected async readLines(
    ctx: Ro<RunContext>,
    request: TextToolRequest,
  ): Promise<LineTextInput> {
    return await this.inputs.lines.readLines(
      ctx,
      request.input.paths ?? [],
      request.io.stdin,
    );
  }

  /**
   * Reads the complete standard input stream as one buffer.
   *
   * @param io The io argument.
   * @returns The resulting value.
   */
  protected async readStandardInput(io: Ro<IO>): Promise<Buf> {
    return await this.inputs.stream.collect(
      this.inputs.stream.inputStream([], io.stdin),
    );
  }

  /**
   * Reads one resolved path target into a collected buffer.
   *
   * @param target The target input.
   * @returns The resulting value.
   */
  protected async readTargetBuffer(target: Ro<InputTarget>): Promise<Buf> {
    return await this.inputs.stream.collect(
      this.inputs.stream.readFiles([target.full]),
    );
  }

  public abstract execute(
    ctx: Ro<RunContext>,
    input: Ro<I>,
    io: Ro<IO>,
  ): Promise<ToolResult>;
}
