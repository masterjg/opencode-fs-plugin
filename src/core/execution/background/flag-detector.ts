
const BACKGROUND_KEY = 'background';

/**
 * Detects a true background flag on an object payload.
 */
export class FlagDetector {
  private readonly backgroundKey: string = BACKGROUND_KEY;

  /**
   * Checks the background condition.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public isBackground(value: unknown): boolean {
    if (typeof value !== 'object' || value === null) {
      return false;
    }
    return this.backgroundKey in value && Reflect.get(value, this.backgroundKey) === true;
  }
}
