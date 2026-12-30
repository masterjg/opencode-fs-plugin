
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';

/**
 * Output target resolver delegating to a bound sandbox write resolver.
 */
export class SandboxOutputTargetResolver {
  private readonly sandbox: Ro<Sandbox>;

  /**
   * Creates the sandbox output target resolver instance.
   *
   * @param sandbox The sandbox input.
   */
  public constructor(sandbox: Ro<Sandbox>) {
    this.sandbox = sandbox;
  }

  /**
   * Resolves the configured value.
   *
   * @param target The target input.
   * @returns The resulting value.
   */
  public async resolve(target: string): Promise<ResolvedTarget> {
    return await this.sandbox.resolveForWrite(target);
  }
}
