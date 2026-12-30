import type { ProcessCredentials } from '@/tools/system/id/process-credentials.js';

/**
 * Reads the current process numeric credentials.
 */
export interface CredentialReader {
  readonly read: () => ProcessCredentials;
}
