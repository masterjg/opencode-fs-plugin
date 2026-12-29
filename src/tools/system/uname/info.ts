/** One system identification snapshot reported by uname. */
export interface UnameInfo {
  readonly kernel: string;
  readonly machine: string;
  readonly nodename: string;
  readonly release: string;
  readonly version: string;
}
