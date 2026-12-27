/** Detects validated tool inputs requesting background execution. */
export interface BackgroundRequestDetector {
  readonly isBackground: (value: unknown) => boolean;
}
