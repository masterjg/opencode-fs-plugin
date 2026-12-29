import * as path from 'node:path';
import type { Plan as CagedPlan } from '../caged/plan.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Builds the minimal explicit child environment without inheriting host variables. */
export class ChildEnv {
  private readonly delimiter: string = path.delimiter;

  public build(plan: Ro<CagedPlan>): Record<string, string> {
    const { ctx, input } = plan;
    const envEntries: [string, string][] = [['TMPDIR', input.tempDir]];
    if (input.commandPaths.length > Digits.zero) {
      const pathEntry: string = [
        ...input.commandPaths,
        ctx.runtime.env.PATH ?? '',
      ].filter((entry: string): boolean => entry.length > Digits.zero).join(this.delimiter);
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
