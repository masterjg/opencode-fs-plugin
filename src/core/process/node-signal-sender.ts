import { NormalizingService as ErrorNormalizingService } from '@/core/support/errors/normalizing-service.js';

/** Signal sender backed by Node process.kill with errno normalization. */
export class NodeSignalSender extends ErrorNormalizingService {
  public send(pid: number, signal: NodeJS.Signals): void {
    try {
      process.kill(pid, signal);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
