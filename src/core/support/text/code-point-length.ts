import { codePoints } from './code-points.js';

/** Counts Unicode code points rather than UTF-16 code units. */
export const codePointLength = (text: string): number => codePoints(text).length;
