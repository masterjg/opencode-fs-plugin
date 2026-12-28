import { ErrorNormalizingService } from '@/core/support/errors/error-normalizing-service.js';
import type { SignalSending } from '@/core/process/signal-sending.js';

/** Signal sender backed by Node process.kill with errno normalization. */
export class NodeSignalSender extends ErrorNormalizingService implements SignalSending {
  public send(pid: number, signal: NodeJS.Signals): void {
    try {
      process.kill(pid, signal);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
