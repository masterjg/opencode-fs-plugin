import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SignalSender } from '@/tools/kill/signal-sender.js';

/** Signal sender backed by Node process.kill with errno normalization. */
export class NodeKillSignalSender implements SignalSender {
  private readonly errors: Ro<ErrorNormalizer>;

  public constructor(errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer()) {
    this.errors = errors;
  }

  public send(pid: number, signal: NodeJS.Signals): void {
    try {
      process.kill(pid, signal);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
