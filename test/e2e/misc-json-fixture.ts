import type { CaseContext } from '../cases.js';
import { fixtureEntriesOf } from './misc-option-decode.js';
import { makeEntries } from './misc-fixtures.js';

export const fixtureFromJson = async (prefix: string, text: string): Promise<CaseContext> => {
  const parsed: unknown = JSON.parse(text);
  return await makeEntries(prefix, fixtureEntriesOf(parsed));
};
