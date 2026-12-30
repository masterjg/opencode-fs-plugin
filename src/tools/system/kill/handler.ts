import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Input as KillInput } from '@/tools/system/kill/input.js';
import { SignalResolver as KillSignalResolver } from '@/tools/system/kill/signal-resolver.js';
import { TargetValidator as KillTargetValidator } from '@/tools/system/kill/target-validator.js';
import { NodeSignalSender } from '@/core/process/node-signal-sender.js';
import type { ResolvedSignal } from '@/core/process/resolved-signal.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const EMPTY_TEXT = '';

/**
 * Validates targets, authorizes pids, and delivers process signals.
 */
export class Handler implements ToolHandler<KillInput> {
  private readonly emptyText: string = EMPTY_TEXT;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly sender: NodeSignalSender = new NodeSignalSender();

  private readonly signals: KillSignalResolver = new KillSignalResolver();

  private readonly targets: KillTargetValidator = new KillTargetValidator();

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<KillInput>): Promise<ToolResult> {
    this.targets.validate(input.pids);
    await ctx.permission.assertTrusted(input.pids.map((pid: number): string => String(pid)));
    const resolved: ResolvedSignal = this.signals.resolve(input.signal);
    const signalled: number[] = this.signalPids(input, resolved.signal);
    return this.results.text(
      this.dryRunReport(
        input,
        signalled,
        resolved.name,
      ),
      {
        dryRun: input.dryRun ?? false,
        signal: resolved.name,
        signalled,
      },
    );
  }

  /**
   * Handles the dry run report operation.
   *
   * @param input The input argument.
   * @param signalled The signalled input.
   * @param name The name input.
   * @returns The resulting value.
   */
  private dryRunReport(input: Ro<KillInput>, signalled: readonly number[], name: string): string {
    if (!(input.dryRun ?? false)) {
      return this.emptyText;
    }
    const lines: string[] = signalled.map(
      (pid: number): string => `would signal ${String(pid)} (${name})`,
    );
    return `${lines.join('\n')}\n`;
  }

  /**
   * Handles the signal pids operation.
   *
   * @param input The input argument.
   * @param signal The signal input.
   * @returns The resulting value.
   */
  private signalPids(input: Ro<KillInput>, signal: NodeJS.Signals): number[] {
    const signalled: number[] = [];
    for (const pid of input.pids) {
      if (!(input.dryRun ?? false)) {
        this.sender.send(pid, signal);
      }
      signalled.push(pid);
    }
    return signalled;
  }
}
