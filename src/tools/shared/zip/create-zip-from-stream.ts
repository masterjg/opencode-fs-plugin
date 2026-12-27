import { ArchiveInputByteReader } from '@/tools/shared/archive/require-tool-input.js';
import type { ArchiveInputReading } from '@/tools/shared/archive/archive-input-reading.js';
import type { ArchiveNamer } from '@/tools/shared/archive/archive-namer.js';
import type { ArchiveOutputWriting } from '@/tools/shared/archive/archive-output-writing.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import type { MemberPathResolving } from '@/tools/shared/archive/member-path-resolving.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SafeArchiveMemberPathResolver } from '@/tools/shared/archive/safe-member-path.js';
import { SafeArchiveOutputWriter } from '@/tools/shared/archive/write-archive-output.js';
import { SIX } from '@/core/support/numbers/six.js';
import { SlashArchiveNamer } from '@/tools/shared/archive/archive-name.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';
import type { ZipArchiveFinishing } from './zip-archive-finishing.js';
import type { ZipCreationInput } from './zip-creation-input.js';
import { ZipFile } from 'yazl';
import type { ZipPathGranting } from './zip-path-granting.js';
import { ZipPathPermissionGranter } from './grant-zip-path.js';
import type { ZipStreamArchiveCreation } from './zip-stream-archive-creation.js';
import type { ZipWriter } from './zip-writer.js';
import { ZipWriterFinisher } from './finish-zip.js';

const OCTAL_644 = 0o644;
const DEFAULT_MEMBER = 'stdin';

/** Creates ZIP archives from inline text or stdin bytes. */
export class ZipStreamArchiveCreator implements ZipStreamArchiveCreation {
  private readonly defaultLevel: number = SIX;

  private readonly defaultMember: string = DEFAULT_MEMBER;

  private readonly defaultMode: number = OCTAL_644;

  private readonly finisher: Ro<ZipArchiveFinishing> = new ZipWriterFinisher();

  private readonly inputs: Ro<ArchiveInputReading> = new ArchiveInputByteReader();

  private readonly namer: Ro<ArchiveNamer> = new SlashArchiveNamer();

  private readonly output: Ro<ArchiveOutputWriting> = new SafeArchiveOutputWriter();

  private readonly paths: Ro<MemberPathResolving> = new SafeArchiveMemberPathResolver();

  private readonly permissions: Ro<ZipPathGranting> = new ZipPathPermissionGranter();

  private readonly results: Ro<ResultFactory> = new BufferResultFactory();

  private readonly zero: number = ZERO;

  public async create(
    ctx: Ro<RunContext>,
    input: Ro<ZipCreationInput>,
    io: Ro<IO>,
    archive: Ro<ResolvedTarget>,
  ): Promise<ToolResult> {
    const data: Buffer = await this.inputs.read(input, io);
    const name: string | undefined = this.paths.resolve(input.member ?? this.defaultMember);
    if (typeof name === 'undefined') {
      throw new FsError('member must not be empty.', 'invalid');
    }
    await this.permissions.grant(ctx, archive);
    const writer: ZipWriter = new ZipFile();
    const level: number = input.level ?? this.defaultLevel;
    writer.addBuffer(data, this.namer.name(name), {
      compress: level !== this.zero,
      compressionLevel: level,
      mode: this.defaultMode,
      mtime: new Date(ctx.runtime.now()),
    });
    await this.output.write(
      ctx,
      archive.full,
      await this.finisher.finish(writer),
    );
    return this.results.text('', {
      archive: input.archive,
      members: ONE,
    });
  }
}
