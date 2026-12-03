import type { ConformanceManifest } from "../types.js";
import base64Data from "./base64.json";
import catData from "./cat.json";
import commandData from "./command.json";
import commData from "./comm.json";
import cpData from "./cp.json";
import cutData from "./cut.json";
import foldData from "./fold.json";
import grepData from "./grep.json";
import nlData from "./nl.json";
import pasteData from "./paste.json";
import revData from "./rev.json";
import sedData from "./sed.json";
import shufData from "./shuf.json";
import sortData from "./sort.json";
import stringsData from "./strings.json";
import tacData from "./tac.json";
import tailData from "./tail.json";
import trData from "./tr.json";
import uniqData from "./uniq.json";
import wcData from "./wc.json";

const DATA: Record<string, ConformanceManifest> = { base64: base64Data, cat: catData, comm: commData, command: commandData, cp: cpData, cut: cutData, fold: foldData, grep: grepData, nl: nlData, paste: pasteData, rev: revData, sed: sedData, shuf: shufData, sort: sortData, strings: stringsData, tac: tacData, tail: tailData, tr: trData, uniq: uniqData, wc: wcData };
export const { base64: base64Manifest, cat: catManifest, comm: commManifest, command: commandManifest, cp: cpManifest, cut: cutManifest, fold: foldManifest, grep: grepManifest, nl: nlManifest, paste: pasteManifest, rev: revManifest, sed: sedManifest, shuf: shufManifest, sort: sortManifest, strings: stringsManifest, tac: tacManifest, tail: tailManifest, tr: trManifest, uniq: uniqManifest, wc: wcManifest } = DATA;
/** Every tool with a conformance manifest. */
export const MANIFESTS: readonly ConformanceManifest[] = Object.values(DATA);
