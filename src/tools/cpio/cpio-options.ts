/** Optional options for the `cpio` tool. */
export interface CpioOptions {
  readonly directory?: string;
  readonly input?: string;
  readonly member?: string;
  readonly members?: readonly string[];
  readonly paths?: readonly string[];
  readonly verbose?: boolean;
}
