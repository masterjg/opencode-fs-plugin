import type { DateOptions } from './date-options.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Formats a parsed date value for display. */
export interface DateValueFormatter {
  readonly format: (date: Ro<Date>, options: Ro<DateOptions>) => string;
}
