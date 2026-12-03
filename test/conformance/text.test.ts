import { base64Manifest, commManifest, cutManifest, foldManifest, grepManifest, nlManifest, pasteManifest, revManifest, sedManifest, shufManifest, sortManifest, stringsManifest, tacManifest, tailManifest, trManifest, uniqManifest, wcManifest } from "./manifests/index.js";
import { defineConformance } from "./runner.js";

for (const manifest of [base64Manifest, commManifest, cutManifest, foldManifest, grepManifest, nlManifest, pasteManifest, revManifest, sedManifest, shufManifest, sortManifest, stringsManifest, tacManifest, tailManifest, trManifest, uniqManifest, wcManifest]) defineConformance(manifest);
