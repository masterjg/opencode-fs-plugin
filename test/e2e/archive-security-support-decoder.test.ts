import * as support from './archive-security-support-api.js';

support.defineEncodedArchiveTests(`
[{"group":"archive decoder hardening","name":"rejects an ar member size that would not advance the \
offset","timeout":2000,"steps":[["writeBytes","negative.a",{"$ar":["a","-60"]}],["refuse","ar",\
[{"archive":"negative.a","mode":"list"},"archive"]],["writeBytes","blank-size.a",{"$ar":["a",""]}],\
["refuse","ar",[{"archive":"blank-size.a","mode":"list"},"archive"]],["writeBytes","bad-mode.a",\
{"$ar":["a","0","99999999"]}],["refuse","ar",[{"archive":"bad-mode.a","mode":"list"},"archive"]]]},\
{"group":"archive decoder hardening","name":"reads a GNU-compatible hexadecimal newc fixture and rejects \
invalid fields","steps":[["writeBytes","gnu.cpio",{"$fixture":"gnu"}],["run","cpio",{"archive":"gnu.cpio",\
"mode":"list"}],["expectStdoutEqual","hello.txt\\n"],["run","cpio",{"archive":"gnu.cpio",\
"directory":"out","mode":"extract"}],["expectFile","out/hello.txt","hi\\n"],["writeBytes",\
"bad-field.cpio",{"$patched":[{"$fixture":"gnu"},14,"zzzzzzzz"]}],["refuse","cpio",\
[{"archive":"bad-field.cpio","mode":"list"},"archive"]],["writeBytes","bad-mode.cpio",\
{"$patched":[{"$fixture":"gnu"},14,"00000001"]}],["refuse","cpio",[{"archive":"bad-mode.cpio",\
"mode":"list"},"archive"]],["writeBytes","zero-mode.cpio",{"$patched":[{"$fixture":"gnu"},14,\
"00000000"]}],["refuse","cpio",[{"archive":"zero-mode.cpio","mode":"list"},"archive"]],["writeBytes",\
"bad-size.cpio",{"$patched":[{"$fixture":"gnu"},54,"ffffffff"]}],["refuse","cpio",\
[{"archive":"bad-size.cpio","mode":"list"},"archive"]],["writeBytes","bad-name-size.cpio",\
{"$patched":[{"$fixture":"gnu"},94,"00000000"]}],["refuse","cpio",[{"archive":"bad-name-size.cpio",\
"mode":"list"},"archive"]],["writeBytes","unpadded.cpio",{"$newc":["file","abc"]}],["refuse","cpio",\
[{"archive":"unpadded.cpio","mode":"list"},"archive"]],["writeBytes","trailing-junk.cpio",\
{"$concat":[{"$fixture":"gnu"},"x"]}],["refuse","cpio",[{"archive":"trailing-junk.cpio","mode":"list"},\
"archive"]],["writeBytes","empty-bad-name.cpio",{"$patched":[{"$repeat":[48,110]},0,"070701"]}],["refuse",\
"cpio",[{"archive":"empty-bad-name.cpio","mode":"list"},"archive"]],["writeBytes","empty-hex-name.cpio",\
{"$patched":[{"$patched":[{"$repeat":[48,110]},0,"070701"]},94,"ffffffff"]}],["refuse","cpio",\
[{"archive":"empty-hex-name.cpio","mode":"list"},"archive"]]]},{"group":"archive decoder hardening",\
"name":"reads static legacy-octal old-padding newc archives, including an empty archive",\
"steps":[["writeBytes","legacy.cpio",{"$fixture":"legacy"}],["run","cpio",{"archive":"legacy.cpio",\
"mode":"list"}],["expectStdoutEqual","legacy.txt\\n"],["run","cpio",{"archive":"legacy.cpio",\
"directory":"out","mode":"extract"}],["expectFile","out/legacy.txt","old\\n"],["writeBytes",\
"empty-legacy.cpio",{"$fixture":"legacyEmpty"}],["run","cpio",{"archive":"empty-legacy.cpio",\
"mode":"list"}],["expectStdoutEqual","\\n"],["expectMembersCount",0]]},{"group":"archive decoder \
hardening","name":"maps a directory member creation failure to an archive error","steps":[["cpio",\
"dir.cpio",[{"name":"dir","mode":16877,"directory":true}]],["mkdir","out"],["write","out/dir","blocker"],\
["refuse","cpio",[{"archive":"dir.cpio","directory":"out","mode":"extract"},"exists"]]]},\
{"group":"archive decoder hardening","name":"round-trips a member larger than 16 MiB through hexadecimal \
newc fields","timeout":30000,"steps":[["bigCreate"],["bigRoundTrip"]]},{"group":"archive decoder \
hardening","name":"rejects alphabetic and numeric suffix overflow before writing any chunk",\
"timeout":30000,"steps":[["repeat","data",["x",677]],["refuse","split",[{"bytes":1,"input":"data",\
"prefix":"s","suffixLength":2},"invalid"]],["expectLeftovers","s",[]],["repeat","small",["x",11]],\
["refuse","split",[{"bytes":1,"input":"small","numeric":true,"prefix":"n","suffixLength":1},"invalid"]],\
["expectLeftovers","n",[]],["run","split",{"bytes":2,"input":"small","numeric":true,"prefix":"m",\
"suffixLength":1}],["expectChunks",6],["expectLeftovers","m",["m0","m1","m2","m3","m4","m5"]]]}]
`);
