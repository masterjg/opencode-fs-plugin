import type { CurlBodyDigester } from './curl-body-digester.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Byte counter and digester shared across response body chunks. */
export interface CurlBodyState {
  readonly add: (bytes: number) => void;
  readonly bytes: () => number;
  readonly digester: Ro<CurlBodyDigester>;
}
