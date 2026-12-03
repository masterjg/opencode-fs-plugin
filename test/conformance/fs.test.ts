import { dateManifest, dfManifest, duManifest, fileManifest, hashManifest, idManifest, lnManifest, lsManifest, mkdirManifest, mvManifest, readlinkManifest, rmManifest, rmdirManifest, statManifest, syncManifest, teeManifest, unameManifest, uptimeManifest } from "./manifests/index.js";
import { defineConformance } from "./runner.js";

for (const manifest of [dateManifest, dfManifest, duManifest, fileManifest, hashManifest, idManifest, lnManifest, lsManifest, mkdirManifest, mvManifest, readlinkManifest, rmManifest, rmdirManifest, statManifest, syncManifest, teeManifest, unameManifest, uptimeManifest]) defineConformance(manifest);
