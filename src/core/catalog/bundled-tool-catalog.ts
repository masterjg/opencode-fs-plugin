import type { AnyTool } from '@/core/contracts/any-tool.js';
import { ArTool } from '@/tools/ar-tool.js';
import { Base64Tool } from '@/tools/base64-tool.js';
import { CatTool } from '@/tools/cat-tool.js';
import { ChmodTool } from '@/tools/chmod-tool.js';
import { ChownTool } from '@/tools/chown-tool.js';
import { CommandTool } from '@/tools/command-tool.js';
import { CommTool } from '@/tools/comm-tool.js';
import { CpioTool } from '@/tools/cpio-tool.js';
import { CpTool } from '@/tools/cp-tool.js';
import { CurlTool } from '@/tools/curl-tool.js';
import { CutTool } from '@/tools/cut-tool.js';
import { DateTool } from '@/tools/date-tool.js';
import { DdTool } from '@/tools/dd-tool.js';
import { DfTool } from '@/tools/df-tool.js';
import { DiffTool } from '@/tools/diff-tool.js';
import { DuTool } from '@/tools/du-tool.js';
import { FileTool } from '@/tools/file-tool.js';
import { FindmntTool } from '@/tools/findmnt-tool.js';
import { FindTool } from '@/tools/find-tool.js';
import { FoldTool } from '@/tools/fold-tool.js';
import { GrepTool } from '@/tools/grep-tool.js';
import { GunzipTool } from '@/tools/gunzip-tool.js';
import { GzipTool } from '@/tools/gzip-tool.js';
import { HashTool } from '@/tools/hash-tool.js';
import { HeadTool } from '@/tools/head-tool.js';
import { IdTool } from '@/tools/id-tool.js';
import { JobTool } from '@/tools/job-tool.js';
import { KillTool } from '@/tools/kill-tool.js';
import { LnTool } from '@/tools/ln-tool.js';
import { LsTool } from '@/tools/ls-tool.js';
import { MkdirTool } from '@/tools/mkdir-tool.js';
import { MktempTool } from '@/tools/mktemp-tool.js';
import { MountpointTool } from '@/tools/mountpoint-tool.js';
import { MvTool } from '@/tools/mv-tool.js';
import { NlTool } from '@/tools/nl-tool.js';
import { OdTool } from '@/tools/od-tool.js';
import { PasteTool } from '@/tools/paste-tool.js';
import { PgrepTool } from '@/tools/pgrep-tool.js';
import { PipeTool } from '@/tools/pipe-tool.js';
import { PsTool } from '@/tools/ps-tool.js';
import { ReadlinkTool } from '@/tools/readlink-tool.js';
import { RevTool } from '@/tools/rev-tool.js';
import { RmdirTool } from '@/tools/rmdir-tool.js';
import { RmTool } from '@/tools/rm-tool.js';
import { SedTool } from '@/tools/sed-tool.js';
import { ShufTool } from '@/tools/shuf-tool.js';
import { SortTool } from '@/tools/sort-tool.js';
import { SplitTool } from '@/tools/split-tool.js';
import { StatTool } from '@/tools/stat-tool.js';
import { StringsTool } from '@/tools/strings-tool.js';
import { SyncTool } from '@/tools/sync-tool.js';
import { TacTool } from '@/tools/tac-tool.js';
import { TailTool } from '@/tools/tail-tool.js';
import { TarTool } from '@/tools/tar-tool.js';
import { TeeTool } from '@/tools/tee-tool.js';
import type { ToolCatalog } from '@/core/contracts/tool-catalog.js';
import { TouchTool } from '@/tools/touch-tool.js';
import { TrashTool } from '@/tools/trash-tool.js';
import { TrTool } from '@/tools/tr-tool.js';
import { TruncateTool } from '@/tools/truncate-tool.js';
import { UnameTool } from '@/tools/uname-tool.js';
import { UniqTool } from '@/tools/uniq-tool.js';
import { UnzipTool } from '@/tools/unzip-tool.js';
import { UptimeTool } from '@/tools/uptime-tool.js';
import { WcTool } from '@/tools/wc-tool.js';
import { ZipTool } from '@/tools/zip-tool.js';

/** Immutable catalog containing every bundled filesystem tool specification. */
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

  public all(): readonly AnyTool[] {
    return [...this.tools];
  }
}
