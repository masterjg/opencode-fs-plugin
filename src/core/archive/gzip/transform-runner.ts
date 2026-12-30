import * as path from 'node:path';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import type { Entry as PermissionEntry } from '@/core/permissions/entry.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SingleTransformExecutor } from '@/core/archive/gzip/single-transform-executor.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Mode as TransformMode } from '@/core/archive/gzip/transform/mode.js';
import type { Request as TransformRequest } from '@/core/archive/gzip/transform/request.js';
import { TargetPlanner as TransformTargetPlanner } from '@/core/archive/gzip/transform/target-planner.js';
import type { Task as TransformTask } from '@/core/archive/gzip/transform/task.js';

interface FileResults {
  readonly results: readonly Buffer[];
  readonly stdout: boolean;
}

/**
 * Runs gzip-style transforms for files or stdin with permission checks.
 */
export class TransformRunner {
  private readonly executor: SingleTransformExecutor = new SingleTransformExecutor();

  private readonly nodePath: typeof path = path;

  private readonly planner: TransformTargetPlanner = new TransformTargetPlanner();

  private readonly reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Runs the configured value.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @returns The resulting value.
   */
  public async run(
    ctx: Ro<RunContext>,
    request: Ro<TransformRequest>,
  ): Promise<ToolResult> {
    const paths: readonly string[] = request.input.paths ?? [];
    if (paths.length === CollectionSizes.empty) {
      return await this.stdinResult(request.io, request.mode);
    }
    const stdout: boolean = request.input.stdout ?? false;
    const targets: TransformTask[] = await this.planner.plan(
      ctx,
      paths,
      stdout,
      request.mode,
    );
    await ctx.permission.assert(this.permissionEntries(targets, stdout));
    const results: Buffer[] = await this.transformAll(
      ctx,
      request,
      targets,
    );
    return this.fileResult(paths, {
      results,
      stdout,
    });
  }

  /**
   * Handles the file result operation.
   *
   * @param paths The paths input.
   * @param file The file input.
   * @returns The resulting value.
   */
  private fileResult(paths: readonly string[], file: Ro<FileResults>): ToolResult {
    if (file.stdout) {
      return this.results.binary(
        Buffer.concat(file.results),
        { files: paths },
      );
    }
    return this.results.text('', { files: paths });
  }

  /**
   * Handles the permission entries operation.
   *
   * @param targets The targets input.
   * @param stdout The stdout input.
   * @returns The resulting value.
   */
  private permissionEntries(
    targets: Ro<readonly TransformTask[]>,
    stdout: boolean,
  ): PermissionEntry[] {
    return targets.flatMap((task: Ro<TransformTask>): PermissionEntry[] => [
      {
        boundary: this.nodePath.dirname(task.source.full),
        target: task.source,
      },
      ...stdout
        ? []
        : [{
          boundary: this.nodePath.dirname(task.destination.full),
          target: task.destination,
        }],
    ]);
  }

  /**
   * Handles the stdin result operation.
   *
   * @param io The io input.
   * @param mode The mode input.
   * @returns The resulting value.
   */
  private async stdinResult(
    io: Ro<IO>,
    mode: Ro<TransformMode>,
  ): Promise<ToolResult> {
    if (typeof io.stdin === 'undefined') {
      throw new FsError('no input files and no stdin.', 'invalid');
    }
    const data: Buffer = await mode.transform(await this.reader.collect(io.stdin));
    return this.results.binary(data, { stdin: true });
  }

  /**
   * Handles the transform all operation.
   *
   * @param ctx The ctx input.
   * @param request The request input.
   * @param targets The targets input.
   * @returns The resulting value.
   */
  private async transformAll(
    ctx: Ro<RunContext>,
    request: Ro<TransformRequest>,
    targets: Ro<readonly TransformTask[]>,
  ): Promise<Buffer[]> {
    return await ctx.tasks.map({
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param task The task input.
       * @returns The resulting value.
       */
      mapper: async (task: Ro<TransformTask>): Promise<Buffer> => await this.executor.execute(
        ctx,
        request.input,
        request.mode,
        task,
      ),
      signal: ctx.signal,
    });
  }
}
