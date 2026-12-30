import * as path from 'node:path';
import type { Plan as CagedPlan } from '@/tools/system/command/caged/plan.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Builds the minimal explicit child environment without inheriting host variables.
 */
export class ChildEnv {
  private readonly delimiter: string = path.delimiter;

  /**
   * Builds the configured value.
   *
   * @param plan The plan input.
   * @returns The resulting value.
   */
  public build(plan: Ro<CagedPlan>): Record<string, string> {
    const { ctx, input } = plan;
    const envEntries: [string, string][] = [['TMPDIR', input.tempDir]];
    if (input.commandPaths.length > CollectionSizes.empty) {
      const pathEntry: string = [
        ...input.commandPaths,
        ctx.runtime.env.PATH ?? '',
      ].filter((entry: string): boolean => entry.length > CollectionSizes.empty).join(this.delimiter);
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
