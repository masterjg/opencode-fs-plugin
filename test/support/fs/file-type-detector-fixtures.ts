import { MagicFileTypeDetector } from '@/core/fs/magic-file-type-detector.js';

const detector = new MagicFileTypeDetector();

const DATA_TYPE = { description: 'data', mime: 'application/octet-stream' };

const ASCII_TYPE = { description: 'ASCII text', mime: 'text/plain' };

/**
 * Shared file type detector fixtures.
 */
export const fileTypeDetectorFixtures = {
  ascii: ASCII_TYPE,
  data: DATA_TYPE,
  detector,
};
