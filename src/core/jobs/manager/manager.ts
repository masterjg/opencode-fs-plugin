import type { Status as JobStatus } from '../persistence/status.js';
import type { Wait as JobWait } from '../waiting/wait.js';
import type { RenderedResult } from '../../contracts/rendered-result.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Owns background job lifecycle, status persistence, and result retention. */
export interface Manager {
  cancel: (id: string, owner?: string) => JobStatus;
  dispose: () => Promise<void>;
  list: (owner?: string) => JobStatus[];
  start: (
    tool: string,
    run: (signal: Ro<AbortSignal>) => Promise<RenderedResult>,
    owner?: string,
  ) => Promise<JobStatus>;
  status: (id: string, owner?: string) => JobStatus;
  wait: (
    id: string,
    timeoutMs: number,
    owner?: string,
  ) => Promise<JobWait>;
}
