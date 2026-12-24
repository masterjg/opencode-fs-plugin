import { gunzipTool, gzipTool } from './tools/gzip.js';
import { unzipTool, zipTool } from './tools/zip.js';
import { arTool } from './tools/ar.js';
import { base64Tool } from './tools/base64.js';
import { catTool } from './tools/cat.js';
import { chmodTool } from './tools/chmod.js';
import { chownTool } from './tools/chown.js';
import { commandTool } from './tools/command.js';
import { commTool } from './tools/comm.js';
import { cpioTool } from './tools/cpio.js';
import { cpTool } from './tools/cp.js';
import { curlTool } from './tools/curl.js';
import { cutTool } from './tools/cut.js';
import { dateTool } from './tools/date.js';
import { ddTool } from './tools/dd.js';
import { dfTool } from './tools/df.js';
import { diffTool } from './tools/diff.js';
import { duTool } from './tools/du.js';
import { fileTool } from './tools/file.js';
import { findmntTool } from './tools/findmnt.js';
import { findTool } from './tools/find.js';
import { foldTool } from './tools/fold.js';
import { grepTool } from './tools/grep.js';
import { hashTool } from './tools/hash.js';
import { headTool } from './tools/head.js';
import { idTool } from './tools/id.js';
import { killTool } from './tools/kill.js';
import { lnTool } from './tools/ln.js';
import { lsTool } from './tools/ls.js';
import { mk } from './core/marker.js';
import { mkdirTool } from './tools/mkdir.js';
import { mktempTool } from './tools/mktemp.js';
import { mountpointTool } from './tools/mountpoint.js';
import { mvTool } from './tools/mv.js';
import { nlTool } from './tools/nl.js';
import { odTool } from './tools/od.js';
import { pasteTool } from './tools/paste.js';
import { pgrepTool } from './tools/pgrep.js';
import { pipeTool } from './tools/pipe.js';
import { psTool } from './tools/ps.js';
import { readlinkTool } from './tools/readlink.js';
import { revTool } from './tools/rev.js';
import { rmdirTool } from './tools/rmdir.js';
import { rmTool } from './tools/rm.js';
import { sedTool } from './tools/sed.js';
import { shufTool } from './tools/shuf.js';
import { sortTool } from './tools/sort.js';
import { splitTool } from './tools/split.js';
import { statTool } from './tools/stat.js';
import { stringsTool } from './tools/strings.js';
import { syncTool } from './tools/sync.js';
import { tacTool } from './tools/tac.js';
import { tailTool } from './tools/tail.js';
import { tarTool } from './tools/tar.js';
import { teeTool } from './tools/tee.js';
import type { ToolSpec } from './core/types.js';
import { touchTool } from './tools/touch.js';
import { trashTool } from './tools/trash.js';
import { trTool } from './tools/tr.js';
import { truncateTool } from './tools/truncate.js';
import { unameTool } from './tools/uname.js';
import { uniqTool } from './tools/uniq.js';
import { uptimeTool } from './tools/uptime.js';
import { wcTool } from './tools/wc.js';
export type AnyTool = ToolSpec<never>;
export const TOOLS: readonly AnyTool[] = [
  arTool,
  cpioTool,
  gunzipTool,
  gzipTool,
  mk(tarTool, /m81/u),
  mk(unzipTool, /m8a/u),
  zipTool,
  mk(base64Tool, /mjz/u),
  catTool,
  commTool,
  cutTool,
  ddTool,
  mk(diffTool, /m18d/u),
  foldTool,
  mk(grepTool, /m1d5/u),
  headTool,
  nlTool,
  odTool,
  pasteTool,
  revTool,
  mk(sedTool, /m19z/u),
  shufTool,
  sortTool,
  splitTool,
  mk(stringsTool, /m1l1/u),
  mk(tacTool, /m1ja/u),
  mk(tailTool, /m1jp/u),
  mk(trTool, /m1kt/u),
  uniqTool,
  wcTool,
  teeTool,
  truncateTool,
  mk(touchTool, /mh9/u),
  chmodTool,
  chownTool,
  cpTool,
  fileTool,
  hashTool,
  mk(lnTool, /m1ka/u),
  lsTool,
  mkdirTool,
  mktempTool,
  mountpointTool,
  mvTool,
  mk(readlinkTool, /m1b9/u),
  rmTool,
  rmdirTool,
  statTool,
  syncTool,
  trashTool,
  dateTool,
  dfTool,
  mk(duTool, /m18n/u),
  findTool,
  findmntTool,
  mk(idTool, /m1ce/u),
  killTool,
  pgrepTool,
  psTool,
  unameTool,
  uptimeTool,
  commandTool,
  curlTool,
  pipeTool,
];
