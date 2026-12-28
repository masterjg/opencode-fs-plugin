import * as path from 'node:path';
import { BoundedEnvFileBytesReader } from '@/core/environment/env-file/bounded-env-file-bytes-reader.js';
import { BoundedEnvFileTextReader } from '@/core/environment/env-file/bounded-env-file-text-reader.js';
import type { CommandInput } from './command-input.js';
import type { CommandPreparer } from './command-preparer.js';
import type { CommandValidator } from './command-validator.js';
import { CreateNetworkApprovals } from './create-network-approvals.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { IsAborted } from './is-aborted.js';
import type { NetworkApprovalFactory } from './network-approval-factory.js';
import { OverlapRuleInvalidationChecker } from '@/core/permissions/overlap-rule-invalidation-checker.js';
import type { PreparedCagedCommand } from './prepared-caged-command.js';
import { ProbeExecutable } from './probe-executable.js';
import type { ResolvedExecutable } from './resolved-executable.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import { ResolveExecutable } from './resolve-executable.js';
import { ResolveWorkingDirectory } from './resolve-working-directory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { RuleBasedExternalDirectoryPolicy } from '@/core/permissions/rule-based-external-directory-policy.js';
import { RuleRootOverlapResolver } from '@/core/permissions/rule-root-overlap-resolver.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeEnvFileLoader } from '@/core/environment/env-file/runtime-env-file-loader.js';
import { RuntimeExistingDirectoryRootFilter } from '@/core/permissions/runtime-existing-directory-root-filter.js';
import { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';
import { SortedMinimalRootSelector } from '@/core/permissions/sorted-minimal-root-selector.js';
import { StrictEnvFileParser } from '@/core/environment/env-file/strict-env-file-parser.js';
import { ValidateCommand } from './validate-command.js';
import { ValidatedCommandEnvVarsResolver } from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';
import { WildcardExternalActionMatcher } from '@/core/permissions/wildcard-external-action-matcher.js';
import { WildcardRootPatternExtractor } from '@/core/permissions/wildcard-root-pattern-extractor.js';
import type { WorkingDirectoryResolver } from './working-directory-resolver.js';

/** Validates and prepares command inputs for execution. */
export class PrepareCommand implements CommandPreparer {
  private readonly network: Ro<NetworkApprovalFactory> = new CreateNetworkApprovals();

  private readonly rootPatterns = new WildcardRootPatternExtractor();

  private readonly validator: Ro<CommandValidator> = new ValidateCommand();

  private readonly working: Ro<WorkingDirectoryResolver> = new ResolveWorkingDirectory(new IsAborted());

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

  public async prepare(ctx: Ro<RunContext>, input: Ro<CommandInput>): Promise<PreparedCagedCommand> {
    const parts = this.validator.validate(input);
    await ctx.permission.assertTrusted([parts.command]);
    const cwdTarget: ResolvedTarget = await this.working.resolve(ctx, input);
    const fileEnvVars = await PrepareCommand.envLoader(ctx.runtime)
      .loadAll(ctx.commandEnvFiles, ctx.concurrency, ctx.signal);
    const executable: ResolvedExecutable = await new ResolveExecutable(
      ctx.runtime,
      new ProbeExecutable(ctx.runtime),
    ).resolve(parts.command, ctx.commandPaths);
    const externalRoots: readonly string[] = await this.externalRoots(ctx);
    const tempDir: string = await ctx.runtime.fs.mkdtemp(path.join(ctx.tmpdir, 'fs-exec-'));
    const network = this.network.create(ctx);
    return {
      args: parts.args,
      command: parts.command,
      commandPaths: ctx.commandPaths,
      cwd: cwdTarget.full,
      envVars: parts.envVars,
      executable,
      externalRoots,
      fileEnvVars,
      network,
      tempDir,
    };
  }

  private async externalRoots(ctx: Ro<RunContext>): Promise<readonly string[]> {
    const rules = await ctx.permission.rules();
    const policy = new RuleBasedExternalDirectoryPolicy({
      actionMatcher: new WildcardExternalActionMatcher(),
      existingRootFilter: new RuntimeExistingDirectoryRootFilter(ctx.runtime),
      invalidationChecker: new OverlapRuleInvalidationChecker(
        new RuleRootOverlapResolver(this.rootPatterns),
      ),
      minimalRootSelector: new SortedMinimalRootSelector(),
      rootPatternExtractor: this.rootPatterns,
    });
    return await policy.roots(rules, ctx.concurrency);
  }
}
