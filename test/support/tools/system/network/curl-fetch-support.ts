import { curlRequestSupport } from '@support/tools/system/network/curl-request-support.js';
import { curlResponseSupport } from '@support/tools/system/network/curl-response-support.js';

/**
 * Shared fake HTTP response and fetch script fixtures for curl tests.
 */
export const curlFetchSupport = {
  cancelFailingRedirect: curlResponseSupport.cancelFailingRedirect,
  failing: curlRequestSupport.failing,
  failingStream: curlResponseSupport.failingStream,
  headers: curlResponseSupport.headers,
  redirect: curlResponseSupport.redirect,
  rejectingOnAbort: curlRequestSupport.rejectingOnAbort,
  scripted: curlRequestSupport.scripted,
  stream: curlResponseSupport.stream,
  text: curlResponseSupport.text,
};
