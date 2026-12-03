import { dateManifest, dfManifest, duManifest, fileManifest, hashManifest, idManifest, lsManifest, readlinkManifest, statManifest, syncManifest, unameManifest, uptimeManifest } from "./manifests/index.js";
import { defineConformance } from "./runner.js";

for (const manifest of [dateManifest, dfManifest, duManifest, fileManifest, hashManifest, idManifest, lsManifest, readlinkManifest, statManifest, syncManifest, unameManifest, uptimeManifest]) defineConformance(manifest);
