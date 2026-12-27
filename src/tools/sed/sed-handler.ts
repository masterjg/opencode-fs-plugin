import { AliasInputResolver } from '@/core/input/alias-list.js';
import { ApplySedCommand } from './apply-sed-command.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import { ParseSedScript } from './parse-sed-script.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/resolve-read-targets.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import { RewriteSedFiles } from './substitute-sed.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SedApplying } from './sed-applying.js';
import type { SedFileRewriter } from './sed-file-rewriting.js';
import type { SedInput } from './sed-input.js';
import type { SedScriptParsing } from './sed-script-parsing.js';
import type { SedSubstitution } from './sed-command.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const NEWLINE = '\n';

/** Executes sed substitution requests over files or stdin. */
export class SedHandler implements ToolHandler<SedInput> {
  private readonly aliases: AliasInputResolver = new AliasInputResolver();

  private readonly fileRewriter: SedFileRewriter = new RewriteSedFiles();

  private readonly parser: SedScriptParsing = new ParseSedScript();

  private readonly reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly resolver: PermissionCheckingReadTargetResolver = new PermissionCheckingReadTargetResolver();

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
    const targets: InputTarget[] = await this.resolver.resolve(ctx, paths);
    const quiet: boolean = input.quiet ?? false;
    if (input.inPlace ?? false) {
      await this.fileRewriter.rewrite(
        ctx,
        targets,
        substitutions,
        quiet,
      );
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
    const stream: AsyncIterable<Buffer> = this.reader.inputStream(paths, io.stdin);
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
    const source: string = (await this.reader.collect(stream)).toString('utf8');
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
