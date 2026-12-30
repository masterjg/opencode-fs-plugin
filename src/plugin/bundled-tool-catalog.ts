import type { AnyTool } from '@/core/contracts/any-tool.js';
import { ArTool } from '@/tools/archive/ar-tool.js';
import { Base64Tool } from '@/tools/text/transform/base64-tool.js';
import { CatTool } from '@/tools/text/read/cat-tool.js';
import { ChmodTool } from '@/tools/filesystem/modify/chmod-tool.js';
import { ChownTool } from '@/tools/filesystem/modify/chown-tool.js';
import { CommandTool } from '@/tools/system/command-tool.js';
import { CommTool } from '@/tools/text/compare/comm-tool.js';
import { CpioTool } from '@/tools/archive/cpio-tool.js';
import { CpTool } from '@/tools/filesystem/create/cp-tool.js';
import { CurlTool } from '@/tools/system/curl-tool.js';
import { CutTool } from '@/tools/text/transform/cut-tool.js';
import { DateTool } from '@/tools/system/date-tool.js';
import { DdTool } from '@/tools/filesystem/create/dd-tool.js';
import { DfTool } from '@/tools/filesystem/inspect/df-tool.js';
import { DiffTool } from '@/tools/text/compare/diff-tool.js';
import { DuTool } from '@/tools/filesystem/inspect/du-tool.js';
import { FileTool } from '@/tools/filesystem/inspect/file-tool.js';
import { FindmntTool } from '@/tools/search/findmnt-tool.js';
import { FindTool } from '@/tools/search/find-tool.js';
import { FoldTool } from '@/tools/text/transform/fold-tool.js';
import { GrepTool } from '@/tools/search/grep-tool.js';
import { GunzipTool } from '@/tools/archive/gunzip-tool.js';
import { GzipTool } from '@/tools/archive/gzip-tool.js';
import { HashTool } from '@/tools/filesystem/inspect/hash-tool.js';
import { HeadTool } from '@/tools/text/read/head-tool.js';
import { IdTool } from '@/tools/system/id-tool.js';
import { JobTool } from '@/tools/system/job-tool.js';
import { KillTool } from '@/tools/system/kill-tool.js';
import { LnTool } from '@/tools/filesystem/create/ln-tool.js';
import { LsTool } from '@/tools/filesystem/inspect/ls-tool.js';
import { MkdirTool } from '@/tools/filesystem/create/mkdir-tool.js';
import { MktempTool } from '@/tools/filesystem/create/mktemp-tool.js';
import { MountpointTool } from '@/tools/filesystem/inspect/mountpoint-tool.js';
import { MvTool } from '@/tools/filesystem/create/mv-tool.js';
import { NlTool } from '@/tools/text/read/nl-tool.js';
import { OdTool } from '@/tools/text/read/od-tool.js';
import { PasteTool } from '@/tools/text/transform/paste-tool.js';
import { PgrepTool } from '@/tools/system/pgrep-tool.js';
import { PipeTool } from '@/tools/system/pipe-tool.js';
import { PsTool } from '@/tools/system/ps-tool.js';
import { ReadlinkTool } from '@/tools/filesystem/inspect/readlink-tool.js';
import { RevTool } from '@/tools/text/transform/rev-tool.js';
import { RmdirTool } from '@/tools/filesystem/modify/rmdir-tool.js';
import { RmTool } from '@/tools/filesystem/modify/rm-tool.js';
import { SedTool } from '@/tools/text/transform/sed-tool.js';
import { ShufTool } from '@/tools/text/transform/shuf-tool.js';
import { SortTool } from '@/tools/text/transform/sort-tool.js';
import { SplitTool } from '@/tools/text/transform/split-tool.js';
import { StatTool } from '@/tools/filesystem/inspect/stat-tool.js';
import { StringsTool } from '@/tools/text/read/strings-tool.js';
import { SyncTool } from '@/tools/filesystem/create/sync-tool.js';
import { TacTool } from '@/tools/text/read/tac-tool.js';
import { TailTool } from '@/tools/text/read/tail-tool.js';
import { TarTool } from '@/tools/archive/tar-tool.js';
import { TeeTool } from '@/tools/text/transform/tee-tool.js';
import type { Catalog as ToolCatalog } from '@/core/contracts/tool/catalog.js';
import { TouchTool } from '@/tools/filesystem/create/touch-tool.js';
import { TrashTool } from '@/tools/filesystem/modify/trash-tool.js';
import { TrTool } from '@/tools/text/transform/tr-tool.js';
import { TruncateTool } from '@/tools/filesystem/modify/truncate-tool.js';
import { UnameTool } from '@/tools/system/uname-tool.js';
import { UniqTool } from '@/tools/text/transform/uniq-tool.js';
import { UnzipTool } from '@/tools/archive/unzip-tool.js';
import { UptimeTool } from '@/tools/system/uptime-tool.js';
import { WcTool } from '@/tools/text/read/wc-tool.js';
import { ZipTool } from '@/tools/archive/zip-tool.js';

/**
 * Immutable catalog containing every bundled filesystem tool specification.
 */
export class BundledToolCatalog implements ToolCatalog {
  private readonly tools: readonly AnyTool[] = [
    new ArTool(),
    new Base64Tool(),
    new CatTool(),
    new ChmodTool(),
    new ChownTool(),
    new CommandTool(),
    new CommTool(),
    new CpioTool(),
    new CpTool(),
    new CurlTool(),
    new CutTool(),
    new DateTool(),
    new DdTool(),
    new DfTool(),
    new DiffTool(),
    new DuTool(),
    new FileTool(),
    new FindmntTool(),
    new FindTool(),
    new FoldTool(),
    new GrepTool(),
    new GunzipTool(),
    new GzipTool(),
    new HashTool(),
    new HeadTool(),
    new IdTool(),
    new JobTool(),
    new KillTool(),
    new LnTool(),
    new LsTool(),
    new MkdirTool(),
    new MktempTool(),
    new MountpointTool(),
    new MvTool(),
    new NlTool(),
    new OdTool(),
    new PasteTool(),
    new PgrepTool(),
    new PipeTool(),
    new PsTool(),
    new ReadlinkTool(),
    new RevTool(),
    new RmdirTool(),
    new RmTool(),
    new SedTool(),
    new ShufTool(),
    new SortTool(),
    new SplitTool(),
    new StatTool(),
    new StringsTool(),
    new SyncTool(),
    new TacTool(),
    new TailTool(),
    new TarTool(),
    new TeeTool(),
    new TouchTool(),
    new TrashTool(),
    new TrTool(),
    new TruncateTool(),
    new UnameTool(),
    new UniqTool(),
    new UnzipTool(),
    new UptimeTool(),
    new WcTool(),
    new ZipTool(),
  ];

  /**
   * Handles the all operation.
   *
   * @returns The resulting value.
   */
  public all(): readonly AnyTool[] {
    return [...this.tools];
  }
}
