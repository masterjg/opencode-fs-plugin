import type { Source as EnvFileSource } from '@/core/environment/env-file/source.js';
import type { OptionsContext } from '@/plugin/options-context.js';

/**
 * Shared optional command overrides for run context fixtures.
 */
export interface CommandContextOptions
  extends Omit<OptionsContext['options'], 'commandEnvFiles' | 'jobDir'> {
  readonly commandEnvFiles?: readonly EnvFileSource[];
}
