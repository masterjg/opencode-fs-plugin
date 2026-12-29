
import type { ResolvedTarget } from '../../sandbox/targets/resolved-target.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Sandbox } from '../../sandbox/lifecycle/sandbox.js';

/** Output target resolver delegating to a bound sandbox write resolver. */
export class SandboxOutputTargetResolver {
  private readonly sandbox: Ro<Sandbox>;

  public constructor(sandbox: Ro<Sandbox>) {
    this.sandbox = sandbox;
  }

  public async resolve(target: string): Promise<ResolvedTarget> {
    return await this.sandbox.resolveForWrite(target);
  }
}
