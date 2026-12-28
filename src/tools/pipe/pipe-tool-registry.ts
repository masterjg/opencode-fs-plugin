import type { AnyTool } from '@/core/contracts/any-tool.js';
import type { AnyToolCopying } from '@/core/schema/any-tool-copying.js';
import { Base64Tool } from '@/tools/base64-tool.js';
import { CatTool } from '@/tools/cat-tool.js';
import { CommandTool } from '@/tools/command-tool.js';
import { CpioTool } from '@/tools/cpio-tool.js';
import { CurlTool } from '@/tools/curl-tool.js';
import { CutTool } from '@/tools/cut-tool.js';
import { DdTool } from '@/tools/dd-tool.js';
import { FoldTool } from '@/tools/fold-tool.js';
import { GrepTool } from '@/tools/grep-tool.js';
import { GunzipTool } from '@/tools/gunzip-tool.js';
import { GzipTool } from '@/tools/gzip-tool.js';
import { HashTool } from '@/tools/hash-tool.js';
import { HeadTool } from '@/tools/head-tool.js';
import { NlTool } from '@/tools/nl-tool.js';
import { OdTool } from '@/tools/od-tool.js';
import { PasteTool } from '@/tools/paste-tool.js';
import type { PipeCatalog } from '@/core/execution/pipe-catalog.js';
import { RevTool } from '@/tools/rev-tool.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SchemaRefreshingToolCopier } from '@/core/schema/schema-refreshing-tool-copier.js';
import { SedTool } from '@/tools/sed-tool.js';
import { ShufTool } from '@/tools/shuf-tool.js';
import { SortTool } from '@/tools/sort-tool.js';
import { StringsTool } from '@/tools/strings-tool.js';
import { TacTool } from '@/tools/tac-tool.js';
import { TailTool } from '@/tools/tail-tool.js';
import { TarTool } from '@/tools/tar-tool.js';
import { TeeTool } from '@/tools/tee-tool.js';
import { TrTool } from '@/tools/tr-tool.js';
import { UniqTool } from '@/tools/uniq-tool.js';
import { WcTool } from '@/tools/wc-tool.js';
import { ZipTool } from '@/tools/zip-tool.js';

const DEFAULT_PIPE_TOOL_FACTORIES: readonly (() => AnyTool)[] = [
  (): AnyTool => new Base64Tool(),
  (): AnyTool => new CatTool(),
  (): AnyTool => new CommandTool(),
  (): AnyTool => new CpioTool(),
  (): AnyTool => new CurlTool(),
  (): AnyTool => new CutTool(),
  (): AnyTool => new DdTool(),
  (): AnyTool => new FoldTool(),
  (): AnyTool => new GrepTool(),
  (): AnyTool => new GunzipTool(),
  (): AnyTool => new GzipTool(),
  (): AnyTool => new HashTool(),
  (): AnyTool => new HeadTool(),
  (): AnyTool => new NlTool(),
  (): AnyTool => new OdTool(),
  (): AnyTool => new PasteTool(),
  (): AnyTool => new RevTool(),
  (): AnyTool => new SedTool(),
  (): AnyTool => new ShufTool(),
  (): AnyTool => new SortTool(),
  (): AnyTool => new StringsTool(),
  (): AnyTool => new TacTool(),
  (): AnyTool => new TailTool(),
  (): AnyTool => new TarTool(),
  (): AnyTool => new TeeTool(),
  (): AnyTool => new TrTool(),
  (): AnyTool => new UniqTool(),
  (): AnyTool => new WcTool(),
  (): AnyTool => new ZipTool(),
];

/** Name-indexed catalog of pipeable tool specifications. */
export class PipeToolRegistry implements PipeCatalog {
  private readonly copies: Ro<AnyToolCopying> = new SchemaRefreshingToolCopier();

  private readonly tools: ReadonlyMap<string, AnyTool>;

  public constructor(
    tools: readonly Ro<AnyTool>[] = DEFAULT_PIPE_TOOL_FACTORIES.map(
      (create: () => AnyTool): AnyTool => create(),
    ),
  ) {
    this.tools = new Map<string, AnyTool>(
      tools
        .filter((tool: Ro<AnyTool>): boolean => tool.pipeable !== false)
        .map((tool: Ro<AnyTool>): [string, AnyTool] => {
          const mutable: AnyTool = this.copies.copy(tool);
          return [mutable.name, mutable];
        }),
    );
  }

  public all(): readonly AnyTool[] {
    return [...this.tools.values()];
  }

  public resolve(name: string): AnyTool | undefined {
    return this.tools.get(name);
  }
}
