import * as path from 'node:path';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Input as MktempInput } from '@/tools/filesystem/create/mktemp/input.js';
import { PathCreator as MktempPathCreator } from '@/tools/filesystem/create/mktemp/path-creator.js';
import type { PathRequest as MktempPathRequest } from '@/tools/filesystem/create/mktemp/path-request.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_TEMPLATE = 'tmp.XXXXXXXXXX';

const MINIMUM_TAIL_LENGTH = 3;

/**
 * Handler implementing the `mktemp` tool.
 */
export class Handler implements ToolHandler<MktempInput> {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Asserts the component.
   *
   * @param value The value input.
   * @param label The label input.
   */
  private static assertComponent(value: string, label: string): void {
    if (value === '.' || value === '..' || value.includes('\0') || value.includes('/') || value.includes('\\')) {
      throw new FsError(`${label} must be a single path component.`, 'invalid');
    }
  }

  /**
   * Asserts the under target.
   *
   * @param ctx The ctx input.
   * @param userTarget The user target input.
   * @param dir The dir input.
   */
  private static async assertUnderTarget(
    ctx: Ro<RunContext>,
    userTarget: Ro<ResolvedTarget>,
    dir: string,
  ): Promise<void> {
    const relative: string = ctx.sandbox.resource(dir);
    await ctx.permission.assert([{
      boundary: dir,
      resource: relative === '.' ? './*' : `${relative}/*`,
      target: { ...userTarget, full: path.join(dir, '*') },
    }]);
  }

  /**
   * Resolves the base dir.
   *
   * @param ctx The ctx input.
   * @param tmpdir The tmpdir input.
   * @returns The resulting value.
   */
  private static async resolveBaseDir(ctx: Ro<RunContext>, tmpdir: string | undefined): Promise<string> {
    if (typeof tmpdir === 'undefined') {
      const trusted: string = path.resolve(ctx.tmpdir);
      await ctx.permission.assertTrusted([path.join(trusted, '*')]);
      return trusted;
    }
    const userTarget: ResolvedTarget = await ctx.sandbox.resolveForWrite(tmpdir);
    const dir: string = userTarget.full;
    await Handler.assertUnderTarget(
      ctx,
      userTarget,
      dir,
    );
    return dir;
  }

  /**
   * Handles the template tail operation.
   *
   * @param template The template input.
   * @returns The resulting value.
   */
  private static templateTail(template: string): string {
    const tail: string = (/X+$/u).exec(template)?.[SequenceIndexes.first] ?? '';
    if (tail.length < MINIMUM_TAIL_LENGTH) {
      throw new FsError('template must end with at least three X characters.', 'invalid');
    }
    return tail;
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<MktempInput>): Promise<ToolResult> {
    const template: string = input.template ?? DEFAULT_TEMPLATE;
    const tail: string = Handler.templateTail(template);
    Handler.assertComponent(template, 'template');
    if (typeof input.suffix !== 'undefined') {
      Handler.assertComponent(input.suffix, 'suffix');
    }
    const dir: string = await Handler.resolveBaseDir(ctx, input.tmpdir);
    const creator: MktempPathCreator = new MktempPathCreator(ctx.runtime);
    const directory: boolean = input.directory ?? false;
    const request: MktempPathRequest = {
      dir,
      directory,
      prefix: template.slice(SequenceIndexes.first, -tail.length),
      suffix: input.suffix,
      tail,
    };
    const candidate: string = await creator.create(request);
    return this.results.text(`${candidate}\n`, {
      directory,
      path: candidate,
    });
  }
}
