import type { ModeStatView } from './mode-stat-view.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Formats filesystem stat modes as symbolic POSIX mode strings. */
export interface ModeStringFormatter {
  readonly format: (stats: Ro<ModeStatView>) => string;
}
