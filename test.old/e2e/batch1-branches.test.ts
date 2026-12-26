import { CASES_A } from './batch1-branches-cases-a.js';
import { CASES_B } from './batch1-branches-cases-b.js';
import { defineToolCases } from '../cases.js';
import { setup } from './batch1-branches-support.js';

defineToolCases(
  'batch1 branches',
  setup,
  [...CASES_A, ...CASES_B],
);
