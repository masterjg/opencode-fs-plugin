import type { ProcessCredentials } from './process-credentials.js';

/** Reads the current process numeric credentials. */
export interface CredentialReader {
  readonly read: () => ProcessCredentials;
}
