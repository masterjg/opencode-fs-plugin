/** One named tool invocation within a pipe definition. */
export interface PipeStage {
  readonly args?: Readonly<Record<string, unknown>>;
  readonly tool: string;
}
