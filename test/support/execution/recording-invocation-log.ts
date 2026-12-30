interface DemoInput {
  readonly value?: string;
}

interface InvocationRecord {
  readonly input: DemoInput;
  readonly tmpdir: string;
}

/**
 * Records invocations made by demo tools in execution tests.
 */
export class RecordingInvocationLog {
  public readonly items: InvocationRecord[] = [];

  /**
   * Adds the configured value.
   *
   * @param record The record input.
   */
  public add(record: InvocationRecord): void {
    this.items.push(record);
  }
}
