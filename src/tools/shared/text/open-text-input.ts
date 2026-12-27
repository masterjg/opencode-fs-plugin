import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { OpenedTextInput } from './opened-text-input.js';
import type { ReadTargetResolver } from '@/core/sandbox/read-target-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { TextInputOpener } from './text-input-opener.js';

/** Opens text-tool inputs with permission-checked target resolution and streaming. */
export class SandboxTextInputOpener implements TextInputOpener {
  private readonly reader: StreamReader;

  private readonly targets: ReadTargetResolver;

  public constructor(targets: ReadTargetResolver, reader: StreamReader) {
    this.reader = reader;
    this.targets = targets;
  }

  public async open(
    ctx: Ro<RunContext>,
    paths: readonly string[],
    stdin?: Ro<AsyncIterable<Buffer>>,
  ): Promise<OpenedTextInput> {
    const targets: InputTarget[] = await this.targets.resolve(ctx, paths);
    const fullPaths: string[] = targets.map((target: Ro<InputTarget>): string => target.full);
    return {
      stream: this.reader.inputStream(fullPaths, stdin),
      targets,
    };
  }
}
