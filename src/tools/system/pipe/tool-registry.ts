import type { AnyTool } from '@/core/contracts/any-tool.js';
import { Base64Tool } from '@/tools/text/transform/base64-tool.js';
import { CatTool } from '@/tools/text/read/cat-tool.js';
import { CommandTool } from '@/tools/system/command-tool.js';
import { CpioTool } from '@/tools/archive/cpio-tool.js';
import { CurlTool } from '@/tools/system/curl-tool.js';
import { CutTool } from '@/tools/text/transform/cut-tool.js';
import { DdTool } from '@/tools/filesystem/create/dd-tool.js';
import { FoldTool } from '@/tools/text/transform/fold-tool.js';
import { GrepTool } from '@/tools/search/grep-tool.js';
import { GunzipTool } from '@/tools/archive/gunzip-tool.js';
import { GzipTool } from '@/tools/archive/gzip-tool.js';
import { HashTool } from '@/tools/filesystem/inspect/hash-tool.js';
import { HeadTool } from '@/tools/text/read/head-tool.js';
import { NlTool } from '@/tools/text/read/nl-tool.js';
import { OdTool } from '@/tools/text/read/od-tool.js';
import { PasteTool } from '@/tools/text/transform/paste-tool.js';
import { RevTool } from '@/tools/text/transform/rev-tool.js';
import type { Ro } from '@/core/readonly/ro.js';
import { SchemaRefreshingToolCopier } from '@/core/schema/schema-refreshing-tool-copier.js';
import { SedTool } from '@/tools/text/transform/sed-tool.js';
import { ShufTool } from '@/tools/text/transform/shuf-tool.js';
import { SortTool } from '@/tools/text/transform/sort-tool.js';
import { StringsTool } from '@/tools/text/read/strings-tool.js';
import { TacTool } from '@/tools/text/read/tac-tool.js';
import { TailTool } from '@/tools/text/read/tail-tool.js';
import { TarTool } from '@/tools/archive/tar-tool.js';
import { TeeTool } from '@/tools/text/transform/tee-tool.js';
import { TrTool } from '@/tools/text/transform/tr-tool.js';
import { UniqTool } from '@/tools/text/transform/uniq-tool.js';
import { WcTool } from '@/tools/text/read/wc-tool.js';
import { ZipTool } from '@/tools/archive/zip-tool.js';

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

/**
 * Name-indexed catalog of pipeable tool specifications.
 */
export class ToolRegistry {
  private readonly copies: SchemaRefreshingToolCopier = new SchemaRefreshingToolCopier();

  private readonly tools: ReadonlyMap<string, AnyTool>;

  /**
   * Creates the tool registry instance.
   *
   * @param tools The tools input.
   */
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

  /**
   * Handles the all operation.
   *
   * @returns The resulting value.
   */
  public all(): readonly AnyTool[] {
    return [...this.tools.values()];
  }

  /**
   * Resolves the configured value.
   *
   * @param name The name input.
   * @returns The resulting value.
   */
  public resolve(name: string): AnyTool | undefined {
    return this.tools.get(name);
  }
}
