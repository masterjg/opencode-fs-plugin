import type { Ro } from '../support/readonly/ro.js';
import type { Utf8Truncator } from './utf8-truncator.js';

/** Collaborators and limits required by the bounded job result bounder. */
export interface BoundedJobResultBounderDependencies {
  readonly maxResultBytes: number;
  readonly truncator: Ro<Utf8Truncator>;
}
