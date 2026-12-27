/** Optional configuration values for the `tar` tool. */
export interface TarOptions {
  readonly directory?: string;
  readonly exclude?: readonly string[];
  readonly gzip?: boolean;
  readonly input?: string;
  readonly member?: string;
  readonly paths?: readonly string[];
  readonly stripComponents?: number;
  readonly verbose?: boolean;
}
