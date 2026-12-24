import type { CaseContext } from '../cases.js';
import { fixtureEntriesOf } from './misc-option-decode.js';
import { makeEntries } from './misc-fixtures.js';

export const fixtureFromData = async (
  prefix: string,
  data: unknown,
): Promise<CaseContext> => await makeEntries(prefix, fixtureEntriesOf(data));
