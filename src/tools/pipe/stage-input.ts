/** One named tool invocation within a pipe input definition. */
export interface StageInput {
  readonly args?: Readonly<Record<string, unknown>>;
  readonly tool: string;
}
