import type { BackgroundRequestDetector } from './background-request-detector.js';

const BACKGROUND_KEY = 'background';

/** Detects a true background flag on an object payload. */
export class BackgroundFlagDetector implements BackgroundRequestDetector {
  private readonly backgroundKey: string = BACKGROUND_KEY;

  public isBackground(value: unknown): boolean {
    if (typeof value !== 'object' || value === null) {
      return false;
    }
    return this.backgroundKey in value && Reflect.get(value, this.backgroundKey) === true;
  }
}
