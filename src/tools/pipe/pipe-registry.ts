import type { AnyTool } from '@/core/contracts/any-tool.js';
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
import { MutableSchemaParameterCopier } from '@/core/schema/mutable-schema-parameter-copier.js';
import { NlTool } from '@/tools/nl-tool.js';
import { OdTool } from '@/tools/od-tool.js';
import { PasteTool } from '@/tools/paste-tool.js';
import type { PipeCatalog } from '@/core/execution/pipe-catalog.js';
import { RevTool } from '@/tools/rev-tool.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaParameterCopier } from '@/core/schema/schema-parameter-copier.js';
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

const DEFAULT_PIPE_TOOLS: readonly AnyTool[] = [
  new Base64Tool(),
  new CatTool(),
  new CommandTool(),
  new CpioTool(),
  new CurlTool(),
  new CutTool(),
  new DdTool(),
  new FoldTool(),
  new GrepTool(),
  new GunzipTool(),
  new GzipTool(),
  new HashTool(),
  new HeadTool(),
  new NlTool(),
  new OdTool(),
  new PasteTool(),
  new RevTool(),
  new SedTool(),
  new ShufTool(),
  new SortTool(),
  new StringsTool(),
  new TacTool(),
  new TailTool(),
  new TarTool(),
  new TeeTool(),
  new TrTool(),
  new UniqTool(),
  new WcTool(),
  new ZipTool(),
];

/** Name-indexed catalog of pipeable tool specifications. */
export class PipeToolRegistry implements PipeCatalog {
  private readonly copier: Ro<SchemaParameterCopier> = new MutableSchemaParameterCopier();

  private readonly tools: ReadonlyMap<string, AnyTool>;

  public constructor(tools: readonly Ro<AnyTool>[] = DEFAULT_PIPE_TOOLS) {
    this.tools = new Map<string, AnyTool>(
      tools
        .filter((tool: Ro<AnyTool>): boolean => tool.pipeable !== false)
        .map((tool: Ro<AnyTool>): [string, AnyTool] => {
          const mutable: AnyTool = this.mutableTool(tool);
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

  private mutableTool(tool: Ro<AnyTool>): AnyTool {
    return {
      description: tool.description,
      mutates: tool.mutates,
      name: tool.name,
      pipeable: tool.pipeable,
      run: tool.run,
      schema: this.copier.copy(tool.schema),
    };
  }
}
