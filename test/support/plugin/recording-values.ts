
/** Recording container for captured callback arguments. */
export class RecordingValues {
  public readonly values: unknown[] = [];

  public add(value: unknown): void {
    this.values.push(value);
  }
}
