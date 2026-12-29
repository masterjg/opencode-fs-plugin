/** Permission request sent to the OpenCode host. */
export interface PermissionAssertInput {
  readonly action: string;
  readonly agent: string;
  readonly resources: readonly string[];
  readonly save: readonly string[];
  readonly sessionID: string;
  readonly source: {
    readonly id: string;
    readonly messageID: string;
    readonly type: 'tool';
  };
}
