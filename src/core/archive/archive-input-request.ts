/** Archive operation mode and archive path request. */
export interface ArchiveInputRequest {
  readonly archive: string;
  readonly mode: 'create' | 'list' | 'extract';
}
