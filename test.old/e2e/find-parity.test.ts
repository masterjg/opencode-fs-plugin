import { CASES_A } from './find-parity-cases-a.js';
import { CASES_B } from './find-parity-cases-b.js';
import { defineToolCases } from '../cases.js';
import { setup } from './find-parity-support.js';

defineToolCases(
  'find parity predicates',
  setup,
  [...CASES_A, ...CASES_B],
);
