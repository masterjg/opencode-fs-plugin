import type { ArchiveSourcePermissionChecking } from '@/tools/shared/archive/archive-source-permission-checking.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIX } from '@/core/support/numbers/six.js';
import { SourceArchivePermissionChecker } from '@/tools/shared/archive/source-archive-permission-checker.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZipArchiveCompleter } from './zip-archive-completer.js';
import type { ZipArchiveCompleting } from './zip-archive-completing.js';
import { ZipFile } from 'yazl';
import { ZipMemberAppender } from './zip-member-appender.js';
import type { ZipMemberAppending } from './zip-member-appending.js';
import type { ZipPathArchiveCreation } from './zip-path-archive-creation.js';
import type { ZipWriter } from './zip-writer.js';

/** Creates ZIP archives from collected filesystem members with permission checks. */
export class ZipPathArchiveCreator implements ZipPathArchiveCreation {
  private readonly appender: Ro<ZipMemberAppending> = new ZipMemberAppender();

  private readonly completer: Ro<ZipArchiveCompleting> = new ZipArchiveCompleter();

  private readonly defaultLevel: number = SIX;

  private readonly permissions: Ro<ArchiveSourcePermissionChecking> = new SourceArchivePermissionChecker();

  public readonly create: ZipPathArchiveCreation['create'] = async (
    ctx,
    input,
    members,
    archive,
  ): Promise<ToolResult> => {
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
    return await this.completer.complete(
      ctx,
      writer,
      archive,
      input,
      members.length,
    );
  };
}
