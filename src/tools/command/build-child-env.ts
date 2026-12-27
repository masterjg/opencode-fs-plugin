import * as path from 'node:path';
import type { CagedPlan } from './caged-plan.js';
import type { ChildEnvProvider } from './child-env-provider.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Builds the minimal explicit child environment without inheriting host variables. */
export class BuildChildEnv implements ChildEnvProvider {
  private readonly delimiter: string = path.delimiter;

  public build(plan: Ro<CagedPlan>): Record<string, string> {
    const { ctx, input } = plan;
    const envEntries: [string, string][] = [['TMPDIR', input.tempDir]];
    if (input.commandPaths.length > ZERO) {
      const pathEntry: string = [
        ...input.commandPaths,
        ctx.runtime.env.PATH ?? '',
      ].filter((entry: string): boolean => entry.length > ZERO).join(this.delimiter);
      envEntries.push(['PATH', pathEntry]);
    }
    const merged: [string, string][] = Object.entries({
      ...ctx.commandEnvVars,
      ...input.fileEnvVars,
      ...input.envVars,
    });
    for (const [name, value] of merged) {
      envEntries.push([name, value]);
    }
    return Object.fromEntries(envEntries);
  }
}
