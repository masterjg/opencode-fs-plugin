import { ARCHIVE_TABLES } from './options-files-archive.js';
import { COPY_TABLES } from './options-files-copy.js';
import { FIND_TABLES } from './options-files-find.js';
import { HASH_TABLES } from './options-files-hash.js';
import { LINK_TABLES } from './options-files-links.js';
import { LS_TABLES } from './options-files-ls.js';
import { MISC_TABLES } from './options-files-misc.js';
import type { Table } from './misc-tables.js';
import { TOUCH_TABLES } from './options-files-touch.js';

export const FILES: readonly Table[] = COPY_TABLES
  .concat(LS_TABLES, TOUCH_TABLES)
  .concat(LINK_TABLES, HASH_TABLES)
  .concat(FIND_TABLES, MISC_TABLES)
  .concat(ARCHIVE_TABLES);
