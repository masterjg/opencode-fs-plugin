import * as path from 'node:path';

/** Builds a child script that reads, writes, chmods, and runs files in an external directory. */
export const externalProbeScript = function externalProbeScript(external: string): string {
  const tool: string = path.join(external, 'tool.sh');
  const file: string = path.join(external, 'out.txt');
  return [
    "const cp=require('node:child_process');",
    "const fs=require('node:fs');",
    `fs.writeFileSync(${JSON.stringify(tool)},'#!/bin/sh\\nprintf ok\\n');`,
    `fs.chmodSync(${JSON.stringify(tool)},0o755);`,
    `fs.writeFileSync(${JSON.stringify(file)},'data');`,
    `const read=fs.readFileSync(${JSON.stringify(file)},'utf8');`,
    `const ran=cp.execFileSync(${JSON.stringify(tool)}).toString();`,
    "process.stdout.write(read+':'+ran);",
  ].join('');
};
