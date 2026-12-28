import { ErrorNormalizingService } from '@/core/support/errors/error-normalizing-service.js';
import type { SignalSender } from '@/tools/kill/signal-sender.js';

/** Signal sender backed by Node process.kill with errno normalization. */
export class NodeKillSignalSender extends ErrorNormalizingService implements SignalSender {
  public send(pid: number, signal: NodeJS.Signals): void {
    try {
      process.kill(pid, signal);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
