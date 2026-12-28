/** One named tool invocation within a pipe input definition. */
export interface PipeStageInput {

  /** Raw nested tool arguments validated against the stage tool schema. */
  readonly args?: Readonly<Record<string, unknown>>;
  readonly tool: string;
}
