import * as path from 'node:path';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { MktempInput } from './mktemp-input.js';
import { MktempPathCreator } from './mktemp-path-creator.js';
import type { MktempPathRequest } from './mktemp-path-request.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { THREE } from '@/core/support/numbers/three.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DEFAULT_TEMPLATE = 'tmp.XXXXXXXXXX';

/** Handler implementing the `mktemp` tool. */
export class MktempHandler implements ToolHandler<MktempInput> {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private static assertComponent(value: string, label: string): void {
    if (value === '.' || value === '..' || value.includes('\0') || value.includes('/') || value.includes('\\')) {
      throw new FsError(`${label} must be a single path component.`, 'invalid');
    }
  }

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

  private static async resolveBaseDir(ctx: Ro<RunContext>, tmpdir: string | undefined): Promise<string> {
    if (typeof tmpdir === 'undefined') {
      const trusted: string = path.resolve(ctx.tmpdir);
      await ctx.permission.assertTrusted([path.join(trusted, '*')]);
      return trusted;
    }
    const userTarget: ResolvedTarget = await ctx.sandbox.resolveForWrite(tmpdir);
    const dir: string = userTarget.full;
    await MktempHandler.assertUnderTarget(
      ctx,
      userTarget,
      dir,
    );
    return dir;
  }

  private static templateTail(template: string): string {
    const tail: string = (/X+$/u).exec(template)?.[ZERO] ?? '';
    if (tail.length < THREE) {
      throw new FsError('template must end with at least three X characters.', 'invalid');
    }
    return tail;
  }

  public async execute(ctx: Ro<RunContext>, input: Ro<MktempInput>): Promise<ToolResult> {
    const template: string = input.template ?? DEFAULT_TEMPLATE;
    const tail: string = MktempHandler.templateTail(template);
    MktempHandler.assertComponent(template, 'template');
    if (typeof input.suffix !== 'undefined') {
      MktempHandler.assertComponent(input.suffix, 'suffix');
    }
    const dir: string = await MktempHandler.resolveBaseDir(ctx, input.tmpdir);
    await this.ensureBaseDir(ctx.runtime, dir);
    const creator: MktempPathCreator = new MktempPathCreator(ctx.runtime);
    const directory: boolean = input.directory ?? false;
    const request: MktempPathRequest = {
      dir,
      directory,
      prefix: template.slice(ZERO, -tail.length),
      suffix: input.suffix,
      tail,
    };
    const candidate: string = await creator.create(request);
    return this.results.text(`${candidate}\n`, {
      directory,
      path: candidate,
    });
  }

  private async ensureBaseDir(runtime: Ro<Runtime>, dir: string): Promise<void> {
    try {
      await runtime.fs.mkdir(dir, { recursive: true });
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
