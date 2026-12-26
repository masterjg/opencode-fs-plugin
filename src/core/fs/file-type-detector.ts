import type { Buf } from '../support/readonly/buf.js';
import type { FileType } from './file-type.js';

/** Identifies common file types from leading content bytes. */
export interface FileTypeDetector {
  readonly detect: (data: Buf) => FileType;
}
