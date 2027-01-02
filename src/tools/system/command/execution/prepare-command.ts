import * as path from 'node:path';
import { BoundedEnvFileBytesReader } from '@/core/environment/env-file/bounded-env-file-bytes-reader.js';
import { BoundedEnvFileTextReader } from '@/core/environment/env-file/bounded-env-file-text-reader.js';
import type { Input as CommandInput } from '@/tools/system/command/surface/input.js';
import type { Preparer as CommandPreparer } from '@/tools/system/command/execution/preparer.js';
import { DecidePath } from '@/tools/system/command/approval/decide-path.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { IsAborted } from '@/tools/system/command/guards/is-aborted.js';
import { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import { OverlapRuleInvalidationChecker } from '@/core/permissions/overlap-rule-invalidation-checker.js';
import type { PathDecider } from '@/tools/system/command/approval/path-decider.js';
import type { PreparedCagedCommand } from '@/tools/system/command/execution/prepared-caged-command.js';
import { ProbeExecutable } from '@/tools/system/command/execution/probe-executable.js';
import type { ResolvedExecutable } from '@/tools/system/command/execution/resolved-executable.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import { Executable as ResolveExecutable } from '@/tools/system/command/resolve/executable.js';
import { WorkingDirectory as ResolveWorkingDirectory } from '@/tools/system/command/resolve/working-directory.js';
import type { Ro } from '@/core/readonly/ro.js';
import {
  BasedExternalDirectoryPolicy as RuleBasedExternalDirectoryPolicy,
} from '@/core/permissions/rule/based-external-directory-policy.js';
import { RootOverlapResolver as RuleRootOverlapResolver } from '@/core/permissions/rule/root-overlap-resolver.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeEnvFileLoader } from '@/core/environment/env-file/runtime-env-file-loader.js';
import { RuntimeExistingDirectoryRootFilter } from '@/core/permissions/runtime-existing-directory-root-filter.js';
import { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';
import { SortedMinimalRootSelector } from '@/core/permissions/sorted-minimal-root-selector.js';
import { StrictEnvFileParser } from '@/core/environment/env-file/strict-env-file-parser.js';
import { ValidateCommand } from '@/tools/system/command/surface/validate-command.js';
import { ValidatedCommandEnvVarsResolver } from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';
import {
  ExternalActionMatcher as WildcardExternalActionMatcher,
} from '@/core/permissions/wildcard/external-action-matcher.js';
import {
  GlobPatternTranslator as WildcardGlobPatternTranslator,
} from '@/core/permissions/wildcard/glob-pattern-translator.js';
import {
  RootPatternExtractor as WildcardRootPatternExtractor,
} from '@/core/permissions/wildcard/root-pattern-extractor.js';

/**
 * Validates and prepares command inputs for execution.
 */
export class PrepareCommand implements CommandPreparer {
  private readonly globTranslator: WildcardGlobPatternTranslator = new WildcardGlobPatternTranslator();

  private readonly rootPatterns = new WildcardRootPatternExtractor();

  private readonly validator: ValidateCommand = new ValidateCommand();

  private readonly working: ResolveWorkingDirectory = new ResolveWorkingDirectory(new IsAborted());

  /**
   * Handles the env loader operation.
   *
   * @param runtime The runtime input.
   * @returns The resulting value.
   */
  private static envLoader(runtime: Ro<Runtime>): RuntimeEnvFileLoader {
    const errors = new ErrnoErrorNormalizer();
    const nameValidator = new ShellEnvNameValidator();
    const commandEnvVars = new ValidatedCommandEnvVarsResolver(nameValidator);
    const parser = new StrictEnvFileParser({ commandEnvVars, nameValidator });
    const textReader = new BoundedEnvFileTextReader(new BoundedEnvFileBytesReader());
    return new RuntimeEnvFileLoader({
      errors,
      parser,
      runtime,
      textReader,
    });
  }

  /**
   * Builds network approvals bound to the call signal so permission waits
   * settle only when the user interrupts the call.
   *
   * @param ctx The ctx input.
   * @returns The resulting value.
   */
  private static networkApprovals(ctx: Ro<RunContext>): NetworkApprovals {
    return new NetworkApprovals(
      ctx.permissionFor('fs_command_network'),
      [],
      {
        messageID: ctx.messageID,
        pendingAsks: ctx.pendingAsks,
        sessionID: ctx.sessionID,
        signal: ctx.signal,
      },
    );
  }

  /**
   * Prepares the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async prepare(ctx: Ro<RunContext>, input: Ro<CommandInput>): Promise<PreparedCagedCommand> {
    const parts = this.validator.validate(input);
    await ctx.permission.assertTrusted([parts.command]);
    const cwdTarget: ResolvedTarget = await this.working.resolve(ctx, input);
    const external = await this.externalRules(ctx);
    const fileEnvVars = await PrepareCommand.envLoader(ctx.runtime)
      .loadAll(ctx.commandEnvFiles, ctx.concurrency, ctx.signal);
    const executable: ResolvedExecutable = await new ResolveExecutable(
      ctx.runtime,
      new ProbeExecutable(ctx.runtime),
    ).resolve(parts.command, ctx.commandPaths);
    const tempDir: string = await ctx.runtime.fs.mkdtemp(path.join(ctx.tmpdir, 'fs-exec-'));
    const network: NetworkApprovals = PrepareCommand.networkApprovals(ctx);
    return {
      args: parts.args,
      command: parts.command,
      commandPaths: ctx.commandPaths,
      cwd: cwdTarget.full,
      envVars: parts.envVars,
      executable,
      externalGlobs: external.globs,
      externalRoots: external.roots,
      fileEnvVars,
      network,
      pathDecider: external.pathDecider,
      tempDir,
    };
  }

  /**
   * Handles the external policy operation.
   *
   * @param ctx The ctx input.
   * @returns The resulting value.
   */
  private externalPolicy(ctx: Ro<RunContext>): RuleBasedExternalDirectoryPolicy {
    return new RuleBasedExternalDirectoryPolicy({
      actionMatcher: new WildcardExternalActionMatcher(),
      existingRootFilter: new RuntimeExistingDirectoryRootFilter(ctx.runtime),
      globTranslator: this.globTranslator,
      invalidationChecker: new OverlapRuleInvalidationChecker(
        new RuleRootOverlapResolver(this.rootPatterns),
      ),
      minimalRootSelector: new SortedMinimalRootSelector(),
      rootPatternExtractor: this.rootPatterns,
    });
  }

  /**
   * Handles the external rules operation.
   *
   * @param ctx The ctx input.
   * @returns The resulting value.
   */
  private async externalRules(ctx: Ro<RunContext>): Promise<ExternalRules> {
    const rules = await ctx.permission.rules();
    const policy: RuleBasedExternalDirectoryPolicy = this.externalPolicy(ctx);
    const roots: readonly string[] = await policy.roots(rules, ctx.concurrency);
    const globs: readonly string[] = policy.globs(rules);
    const pathDecider: PathDecider = new DecidePath().create(ctx);
    return {
      globs,
      pathDecider,
      roots,
    };
  }
}

interface ExternalRules {
  readonly globs: readonly string[];
  readonly pathDecider: PathDecider;
  readonly roots: readonly string[];
}
