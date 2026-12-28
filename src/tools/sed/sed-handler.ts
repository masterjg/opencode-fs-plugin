import { AliasInputResolver } from '@/core/input/alias-input-resolver.js';
import { ApplySedCommand } from './apply-sed-command.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import { ParseSedScript } from './parse-sed-script.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import { RewriteSedFiles } from './rewrite-sed-files.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SedApplying } from './sed-applying.js';
import type { SedFileRewriter } from './sed-file-rewriter.js';
import type { SedInput } from './sed-input.js';
import type { SedScriptParsing } from './sed-script-parsing.js';
import type { SedSubstitution } from './sed-substitution.js';
import { TextToolHandler } from '@/tools/shared/text/text-tool-handler.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NEWLINE = '\n';

/** Executes sed substitution requests over files or stdin. */
export class SedHandler extends TextToolHandler<SedInput> implements ToolHandler<SedInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly fileRewriter: SedFileRewriter = new RewriteSedFiles();

  private readonly parser: SedScriptParsing = new ParseSedScript();

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly transformer: SedApplying = new ApplySedCommand();

  private readonly zero: number = ZERO;

  private static assertInPlacePaths(input: Ro<SedInput>, paths: readonly string[]): void {
    if ((input.inPlace ?? false) && paths.length === ZERO) {
      throw new FsError('in-place editing requires paths.', 'invalid');
    }
  }

  /** Executes one sed request and returns transformed output or file metadata. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<SedInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const substitutions: SedSubstitution[] = this.parseScripts(input);
    const paths: string[] = this.aliases.pathsFrom(input) ?? [];
    SedHandler.assertInPlacePaths(input, paths);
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

  private collectScripts(input: Ro<SedInput>): string[] {
    const values: (string | undefined)[] = [input.script, ...this.aliases.expressionsFrom(input)];
    return values.filter((value: string | undefined): value is string => typeof value !== 'undefined');
  }

  private parseScripts(input: Ro<SedInput>): SedSubstitution[] {
    const scripts: string[] = this.collectScripts(input);
    if (scripts.length === this.zero) {
      throw new FsError('sed needs script, expression, or expressions', 'invalid');
    }
    const extended: boolean = input.extendedRegexp ?? false;
    return scripts.map(
      (script: string): SedSubstitution => this.parser.parse(script, extended),
    );
  }
}
