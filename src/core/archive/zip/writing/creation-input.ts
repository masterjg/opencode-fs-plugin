/**
 * Minimal input shared by ZIP archive creation components.
 */
export interface CreationInput {
  readonly archive: string;
  readonly input?: string;
  readonly level?: number;
  readonly member?: string;
}
