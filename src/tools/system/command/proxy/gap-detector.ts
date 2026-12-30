/**
 * Extracts a proxy capability-gap reason from a procage policy failure.
 */
export interface GapDetector {
  readonly reason: (error: unknown, api: unknown) => string | undefined;
}
