import type { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { OpenedTextInput } from '@/core/text/opened-text-input.js';
import type { ReadTargetResolver } from '@/core/sandbox/targets/read-target-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Opener as TextInputOpener } from '@/core/text/input/opener.js';

/**
 * Opens text-tool inputs with permission-checked target resolution and streaming.
 */
export class SandboxTextInputOpener implements TextInputOpener {
  private readonly reader: BufferedStreamReader;

  private readonly targets: ReadTargetResolver;

  /**
   * Creates the sandbox text input opener instance.
   *
   * @param targets The targets argument.
   * @param reader The reader argument.
   */
  public constructor(targets: ReadTargetResolver, reader: BufferedStreamReader) {
    this.reader = reader;
    this.targets = targets;
  }

  /**
   * Opens the configured value.
   *
   * @param ctx The ctx input. Supplied by the caller.
   * @param paths The paths input. Supplied by the caller.
   * @param stdin The stdin input. Supplied by the caller.
   * @returns The resulting value.
   */
  public readonly open: TextInputOpener['open'] = async (
    ctx,
    paths,
    stdin,
  ): Promise<OpenedTextInput> => {
    const targets: InputTarget[] = await this.targets.resolve(ctx, paths);
    const fullPaths: string[] = targets.map((target: Ro<InputTarget>): string => target.full);
    return {
      stream: this.reader.inputStream(fullPaths, stdin),
      targets,
    };
  };
}
