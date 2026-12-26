import { DefaultFileTypeDetector } from '@/core/fs/default-file-type-detector.js';

/** Shared file type detector instance for tests. */
export const detector = new DefaultFileTypeDetector();

/** Expected generic binary file type. */
export const DATA_TYPE = { description: 'data', mime: 'application/octet-stream' };

/** Expected ASCII text file type. */
export const ASCII_TYPE = { description: 'ASCII text', mime: 'text/plain' };
