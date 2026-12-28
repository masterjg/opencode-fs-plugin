import type { OutputWriter } from '@/core/fs/output/output-writer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/** Creates safe output writers bound to a runtime. */
export interface OutputWriterFactory {
  readonly create: (runtime: Ro<Runtime>) => OutputWriter;
}
