import type { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import type { CollectedTextInput } from '@/core/text/collected-text-input.js';
import type { OpenedTextInput } from '@/core/text/opened-text-input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Collector as TextInputCollector } from '@/core/text/input/collector.js';
import type { Opener as TextInputOpener } from '@/core/text/input/opener.js';

/** Collects complete text-tool input buffers after opening its stream. */
export class CollectingTextInputReader implements TextInputCollector {
  protected readonly opener: TextInputOpener;

  protected readonly reader: BufferedStreamReader;

  public constructor(opener: TextInputOpener, reader: BufferedStreamReader) {
    this.opener = opener;
    this.reader = reader;
  }

  public readonly read: TextInputCollector['read'] = async (
    ctx,
    paths,
    stdin,
  ): Promise<CollectedTextInput> => {
    const opened: OpenedTextInput = await this.openInput(
      ctx,
      paths,
      stdin,
    );
    return {
      data: await this.reader.collect(opened.stream),
      targets: opened.targets,
    };
  };

  protected async openInput(
    ctx: Ro<RunContext>,
    paths: readonly string[],
    stdin?: Ro<AsyncIterable<Buffer>>,
  ): Promise<OpenedTextInput> {
    return await this.opener.open(
      ctx,
      paths,
      stdin,
    );
  }
}
