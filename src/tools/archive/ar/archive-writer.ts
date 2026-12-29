import * as path from 'node:path';

import type { Member as ArchiveMember } from '@/core/archive/members/member.js';

import type { Input as ArInput } from './input.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import { FsError } from '@/core/support/errors/fs-error.js';

import { FsErrorNormalizingRunner } from '@/core/archive/shared/fs-error-normalizing-runner.js';
import { IntegerBitwiseOperations } from '@/core/support/integer-bitwise-operations.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { OCTAL_7777 } from '@/core/support/numbers/values/octal-7777.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ArchiveOutputWriter as SafeArchiveOutputWriter } from '@/core/archive/safe/archive-output-writer.js';
import { ShortNameArHeaderFormatter } from './short-name-ar-header-formatter.js';
import { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';
import type { Stats } from 'node:fs';
import { THOUSAND } from '@/core/support/numbers/values/thousand.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { WorkspaceArchiveResultBuilder } from '@/core/archive/shared/workspace-archive-result-builder.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const MAGIC = '!<arch>\n';
const PADDING_BYTE = '\n';

/** Creates Unix ar archives with GNU short names, modes, and mtimes. */
export class ArchiveWriter {
  private readonly abort: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly files: FsErrorNormalizingRunner = new FsErrorNormalizingRunner();

  private readonly formatter: ShortNameArHeaderFormatter = new ShortNameArHeaderFormatter();

  private readonly magic: Buffer = Buffer.from(MAGIC, 'ascii');

  private readonly memberModeMask: number = OCTAL_7777;

  private readonly nameLimit: number = SIXTEEN;

  private readonly nodePath: typeof path = path;

  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  private readonly one: number = ONE;

  private readonly outputs: SafeArchiveOutputWriter = new SafeArchiveOutputWriter();

  private readonly results: WorkspaceArchiveResultBuilder = new WorkspaceArchiveResultBuilder();

  private readonly thousand: number = THOUSAND;

  private readonly two: number = TWO;

  private readonly zero: number = ZERO;

  public async create(
    ctx: Ro<RunContext>,
    input: Ro<ArInput>,
    archive: Ro<ResolvedTarget>,
  ): Promise<ToolResult> {
    const members: ArchiveMember[] = await this.createMembers(ctx, input.paths);
    await this.outputs.write(
      ctx,
      archive.full,
      this.encode(members),
    );
    return this.results.build(
      input.archive,
      members.map((member: Ro<ArchiveMember>): string => member.name),
    );
  }

  private async createMembers(
    ctx: Ro<RunContext>,
    paths: readonly string[] | undefined,
  ): Promise<ArchiveMember[]> {
    const requestedPaths: readonly string[] = paths ?? [];
    if (requestedPaths.length === this.zero) {
      throw new FsError('create requires paths.', 'invalid');
    }
    const members: ArchiveMember[] = [];
    await ctx.tasks.eachSequential(requestedPaths, async (requested: string): Promise<void> => {
      this.abort.check(ctx.signal);
      members.push(await this.memberFor(ctx, requested));
    });
    return members;
  }

  private encode(members: Ro<readonly ArchiveMember[]>): Buffer {
    const chunks: Buffer[] = [this.magic];
    for (const member of members) {
      chunks.push(
        Buffer.from(this.formatter.format(member), 'ascii'),
        Buffer.from(member.data),
      );
      if (member.data.length % this.two === this.one) {
        chunks.push(Buffer.from(PADDING_BYTE, 'ascii'));
      }
    }
    return Buffer.concat(chunks);
  }

  private async memberFor(ctx: Ro<RunContext>, requested: string): Promise<ArchiveMember> {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    const boundary: string = this.nodePath.dirname(target.full);
    await ctx.permission.assert([{ boundary, target }]);
    const stats: Stats = await ctx.sandbox.stat(target.full, requested);
    if (!stats.isFile()) {
      throw new FsError(`Not a regular file: "${requested}".`, 'not-file');
    }
    const name: string = this.nodePath.basename(requested);
    if (Buffer.byteLength(name) > this.nameLimit) {
      throw new FsError(
        `Member name too long for the short ar format: "${name}".`,
        'invalid',
      );
    }
    const data: Buffer = await this.files.run(
      async (): Promise<Buffer> => await ctx.runtime.fs.readFile(target.full),
    );
    return {
      data,
      gid: stats.gid,
      mode: this.bitwise.and(stats.mode, this.memberModeMask),
      mtime: Math.floor(this.numbers.toNumber(stats.mtimeMs) / this.thousand),
      name,
      uid: stats.uid,
    };
  }
}
