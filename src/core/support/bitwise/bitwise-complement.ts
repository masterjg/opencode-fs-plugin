import { bitwiseAnd } from './bitwise-and.js';

/** Computes the masked bitwise complement for non-negative integers. */
export const bitwiseComplement = (value: number, mask: number): number => mask - bitwiseAnd(value, mask);
