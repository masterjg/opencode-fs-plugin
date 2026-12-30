/**
 * Archive operation mode and archive path request.
 */
export interface InputRequest {
  readonly archive: string;
  readonly mode: 'create' | 'list' | 'extract';
}
