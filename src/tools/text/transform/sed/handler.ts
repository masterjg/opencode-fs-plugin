import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { ApplySedCommand } from '@/tools/text/transform/sed/apply-sed-command.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import { ParseSedScript } from '@/tools/text/transform/sed/parse-sed-script.js';
import { RewriteSedFiles } from '@/tools/text/transform/sed/rewrite-sed-files.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Input as SedInput } from '@/tools/text/transform/sed/input.js';
import type { Substitution as SedSubstitution } from '@/tools/text/transform/sed/substitution.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const NEWLINE = '\n';

/**
 * Executes sed substitution requests over files or stdin.
 */
export class Handler extends TextToolHandler<SedInput> implements ToolHandler<SedInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly fileRewriter: RewriteSedFiles = new RewriteSedFiles();

  private readonly parser: ParseSedScript = new ParseSedScript();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly transformer: ApplySedCommand = new ApplySedCommand();

  /**
   * Asserts the in place paths.
   *
   * @param input The input argument.
   * @param paths The paths input.
   */
  private static assertInPlacePaths(input: Ro<SedInput>, paths: readonly string[]): void {
    if ((input.inPlace ?? false) && paths.length === CollectionSizes.empty) {
      throw new FsError('in-place editing requires paths.', 'invalid');
    }
  }

  /**
   * Executes one sed request and returns transformed output or file metadata.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<SedInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const substitutions: SedSubstitution[] = this.parseScripts(input);
    const paths: string[] = this.aliases.pathsFrom(input) ?? [];
    Handler.assertInPlacePaths(input, paths);
    const targets: InputTarget[] = await this.inputs.resolver.resolve(ctx, paths);
    const quiet: boolean = input.quiet ?? false;
    if (input.inPlace ?? false) {
      await this.fileRewriter.rewrite({
        ctx,
        quiet,
        substitutions,
        targets,
      });
      return this.results.text('', { files: paths });
    }
    return await this.applyStream(
      io,
      targets,
      substitutions,
      quiet,
    );
  }

  /**
   * Applies the stream.
   *
   * @param io The io input.
   * @param targets The targets input.
   * @param substitutions The substitutions input.
   * @param quiet The quiet input.
   * @returns The resulting value.
   */
  private async applyStream(
    io: Ro<IO>,
    targets: readonly InputTarget[],
    substitutions: Ro<readonly SedSubstitution[]>,
    quiet: boolean,
  ): Promise<ToolResult> {
    const paths: string[] = targets.map((target: InputTarget): string => target.full);
    const stream: AsyncIterable<Buffer> = this.inputs.stream.inputStream(paths, io.stdin);
    return await this.collectAndTransform(
      stream,
      substitutions,
      quiet,
    );
  }

  /**
   * Collects the and transform.
   *
   * @param stream The stream input.
   * @param substitutions The substitutions input.
   * @param quiet The quiet input.
   * @returns The resulting value.
   */
  private async collectAndTransform(
    stream: Ro<AsyncIterable<Buffer>>,
    substitutions: Ro<readonly SedSubstitution[]>,
    quiet: boolean,
  ): Promise<ToolResult> {
    const source: string = (await this.inputs.stream.collect(stream)).toString('utf8');
    const output: string = this.transformer.transform(
      source,
      substitutions,
      quiet,
    );
    return this.results.text(output, { lines: source.split(NEWLINE).length });
  }

  /**
   * Collects the scripts.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private collectScripts(input: Ro<SedInput>): string[] {
    const values: (string | undefined)[] = [input.script, ...this.aliases.expressionsFrom(input)];
    return values.filter((value: string | undefined): value is string => typeof value !== 'undefined');
  }

  /**
   * Parses the scripts.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private parseScripts(input: Ro<SedInput>): SedSubstitution[] {
    const scripts: string[] = this.collectScripts(input);
    if (scripts.length === CollectionSizes.empty) {
      throw new FsError('sed needs script, expression, or expressions', 'invalid');
    }
    const extended: boolean = input.extendedRegexp ?? false;
    return scripts.map(
      (script: string): SedSubstitution => this.parser.parse(script, extended),
    );
  }
}
