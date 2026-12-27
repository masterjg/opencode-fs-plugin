import type { ArchiveOutputWriting } from '@/tools/shared/archive/archive-output-writing.js';
import type { ArchiveSourcePermissionChecking } from '@/tools/shared/archive/archive-source-permission-checking.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveOutputWriter } from '@/tools/shared/archive/write-archive-output.js';
import { SIX } from '@/core/support/numbers/six.js';
import { SourceArchivePermissionChecker } from '@/tools/shared/archive/assert-archive-source-permissions.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ZipArchiveFinishing } from './zip-archive-finishing.js';
import type { ZipCreationInput } from './zip-creation-input.js';
import { ZipFile } from 'yazl';
import type { ZipMember } from './zip-member.js';
import { ZipMemberAppender } from './add-zip-members.js';
import type { ZipMemberAppending } from './zip-member-appending.js';
import type { ZipPathArchiveCreation } from './zip-path-archive-creation.js';
import type { ZipWriter } from './zip-writer.js';
import { ZipWriterFinisher } from './finish-zip.js';

/** Creates ZIP archives from collected filesystem members with permission checks. */
export class ZipPathArchiveCreator implements ZipPathArchiveCreation {
  private readonly appender: Ro<ZipMemberAppending> = new ZipMemberAppender();

  private readonly defaultLevel: number = SIX;

  private readonly finisher: Ro<ZipArchiveFinishing> = new ZipWriterFinisher();

  private readonly output: Ro<ArchiveOutputWriting> = new SafeArchiveOutputWriter();

  private readonly permissions: Ro<ArchiveSourcePermissionChecking> = new SourceArchivePermissionChecker();

  private readonly results: Ro<ResultFactory> = new BufferResultFactory();

  public async create(
    ctx: Ro<RunContext>,
    input: Ro<ZipCreationInput>,
    members: Ro<readonly ZipMember[]>,
    archive: Ro<ResolvedTarget>,
  ): Promise<ToolResult> {
    await this.permissions.check(
      ctx,
      members,
      archive,
    );
    const writer: ZipWriter = new ZipFile();
    await this.appender.add(
      ctx,
      writer,
      members,
      input.level ?? this.defaultLevel,
    );
    await this.output.write(
      ctx,
      archive.full,
      await this.finisher.finish(writer),
    );
    return this.results.text('', {
      archive: input.archive,
      members: members.length,
    });
  }
}
