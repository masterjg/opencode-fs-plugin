import { NormalizingService as ErrorNormalizingService } from '@/core/errors/normalizing-service.js';

/**
 * Signal sender backed by Node process.kill with errno normalization.
 */
export class NodeSignalSender extends ErrorNormalizingService {
  /**
   * Handles the send operation.
   *
   * @param pid The pid input.
   * @param signal The signal input.
   */
  public send(pid: number, signal: NodeJS.Signals): void {
    try {
      process.kill(pid, signal);
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
