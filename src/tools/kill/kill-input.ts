
/** Validated input for the kill tool. */
export interface KillInput {
  readonly dryRun?: boolean;
  readonly pids: readonly number[];
  readonly signal?:
    | 'CHLD'
    | 'CONT'
    | 'HUP'
    | 'INT'
    | 'KILL'
    | 'QUIT'
    | 'STOP'
    | 'TERM'
    | 'USR1'
    | 'USR2';
}
