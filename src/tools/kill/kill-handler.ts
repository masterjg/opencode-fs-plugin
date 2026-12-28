import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { KillInput } from '@/tools/kill/kill-input.js';
import { KillSignalResolver } from '@/tools/kill/kill-signal-resolver.js';
import type { KillTargetPolicy } from '@/tools/kill/kill-target-policy.js';
import { KillTargetValidator } from '@/tools/kill/kill-target-validator.js';
import { NodeSignalSender } from '@/core/process/node-signal-sender.js';
import type { ResolvedSignal } from '@/core/process/resolved-signal.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SignalResolving } from '@/core/process/signal-resolving.js';
import type { SignalSending } from '@/core/process/signal-sending.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

const EMPTY_TEXT = '';

/** Validates targets, authorizes pids, and delivers process signals. */
export class KillHandler implements ToolHandler<KillInput> {
  private readonly emptyText: string = EMPTY_TEXT;

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly sender: SignalSending = new NodeSignalSender();

  private readonly signals: SignalResolving = new KillSignalResolver();

  private readonly targets: KillTargetPolicy = new KillTargetValidator();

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

  private dryRunReport(input: Ro<KillInput>, signalled: readonly number[], name: string): string {
    if (!(input.dryRun ?? false)) {
      return this.emptyText;
    }
    const lines: string[] = signalled.map(
      (pid: number): string => `would signal ${String(pid)} (${name})`,
    );
    return `${lines.join('\n')}\n`;
  }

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
