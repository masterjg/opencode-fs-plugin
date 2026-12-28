/** Minimal input shared by ZIP archive creation components. */
export interface ZipCreationInput {
  readonly archive: string;
  readonly input?: string;
  readonly level?: number;
  readonly member?: string;
}
