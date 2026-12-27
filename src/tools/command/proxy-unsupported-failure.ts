/** Error contract for hosts whose procage policy lacks an egress proxy. */
export interface ProxyUnsupportedFailure {
  readonly message: string;
  readonly name: string;
}
