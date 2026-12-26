import type { OutputTargetResolver } from './output-target-resolver.js';
import type { ResolvedTarget } from '../../sandbox/resolved-target.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Sandbox } from '../../sandbox/sandbox.js';

/** Output target resolver delegating to a bound sandbox write resolver. */
export class SandboxOutputTargetResolver implements OutputTargetResolver {
  private readonly sandbox: Ro<Sandbox>;

  public constructor(sandbox: Ro<Sandbox>) {
    this.sandbox = sandbox;
  }

  public async resolve(target: string): Promise<ResolvedTarget> {
    return await this.sandbox.resolveForWrite(target);
  }
}
