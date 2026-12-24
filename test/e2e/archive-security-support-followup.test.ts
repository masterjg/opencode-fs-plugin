import * as support from './archive-security-support-api.js';

support.defineEncodedArchiveTests(`
[{"group":"follow-up hardening","name":"gates a cpio file source by its containing external directory",\
"steps":[["untouched","cpio",{"archive":"source.cpio","directory":{"$outside":""},"mode":"create",\
"paths":[{"$outsideFile":true}]}],["expectMissing","source.cpio"]]},{"group":"follow-up hardening",\
"name":"preserves stable not-file codes for ar and dd directory outputs","steps":[["ar","member.a",\
["file","x"]],["mkdir","archive-out/file"],["refuse","ar",[{"archive":"member.a",\
"directory":"archive-out","mode":"extract"},"not-file"]],["write","data","x"],["mkdir","dd-out"],\
["refuse","dd",[{"input":"data","output":"dd-out"},"not-file"]]]},{"group":"follow-up hardening",\
"name":"retries partial writes and rejects zero progress","steps":[["partialWrites"]]},\
{"group":"follow-up hardening","name":"surfaces an aborted signal as interrupted before writing",\
"steps":[["abort"],["interrupted","tee",{"content":"x","paths":["aborted"]}],["expectMissing","aborted"],\
["write","input","x"],["interrupted","cpio",{"archive":"aborted.cpio","mode":"create","paths":["input"]}],\
["expectMissing","aborted.cpio"]]},{"group":"follow-up hardening","name":"honors tar create directory and \
nested source member names","steps":[["mkdir","base/dir/sub"],["write","base/dir/sub/file","base"],\
["mkdir","dir/sub"],["write","dir/sub/file","nested"],["tarMembers","base.tar",[["dir/sub"],["base",\
["dir/sub","dir/sub/file"]]]],["tarMembers","nested.tar",[["dir/sub"],[null,["dir/sub","dir/sub/file"]]]],\
["tarMembers","absolute.tar",[[{"$root":"base/dir/sub"}],["base",["dir/sub","dir/sub/file"]]]],\
["tarMembers","absolute-root.tar",[[{"$root":"dir/sub"}],["base",["dir/sub","dir/sub/file"]]]],["run",\
"tar",{"archive":"base.tar","directory":"out","mode":"extract"}],["expectFile","out/dir/sub/file",\
"base"]]},{"group":"follow-up hardening","name":"falls back to safe tar member names for traversing and \
external sources","steps":[["mkdir","base"],["mkdir","outside"],["write","outside/file","x"],\
["tarMembers","escape.tar",[["../outside/file"],["base",["file"]]]],["tarMembers","external.tar",\
[[{"$outsideFile":true}],[null,["target.txt"]]]],["tarSelf","self.tar",[[{"$root":""}],"."]]]},\
{"group":"follow-up hardening","name":"keeps tar exclusion and bounded traversal order","steps":[["mkdir",\
"dir/skip"],["write","dir/a.txt","a"],["write","dir/skip/b.txt","b"],["write","dir/z.txt","z"],["run",\
"tar",{"archive":"tree.tar","exclude":["skip"],"mode":"create","paths":["dir"]}],["run","tar",\
{"archive":"tree.tar","mode":"list"}],["expectStdout","dir/a.txt"],["expectStdout","dir/z.txt"],\
["expectStdoutMissing","skip"]]},{"group":"follow-up hardening","name":"refuses a directory member final \
symlink even when external is allowed","steps":[["cpio","dir.cpio",[{"name":"dir","mode":16877,\
"directory":true}]],["trap","dir",{"$outside":""}],["refuse","cpio",[{"archive":"dir.cpio",\
"directory":"out","mode":"extract"},"archive"]],["expectNoRequest","out/dir"],["expectOutsideOriginal"],\
["expectLink","out/dir"]]}]
`);
