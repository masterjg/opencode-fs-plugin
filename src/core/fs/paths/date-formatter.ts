import type { Ro } from '../../support/readonly/ro.js';

/** Formats dates for human-readable long listings. */
export interface DateFormatter {
  readonly format: (date: Ro<Date>, now?: Ro<Date>) => string;
}
