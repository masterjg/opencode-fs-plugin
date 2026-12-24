import * as support from './archive-security-support-api.js';

support.defineEncodedArchiveTests(`
[{"group":"final semantic hardening","name":"applies umask to archive file modes and preserves explicit \
0000","steps":[["expectSafeModes",[["file",438,18,420],["file",511,18,493],["file",0,18,0],["dir",1023,18,\
1005]]],["cpio","umask.cpio",[{"name":"file666","mode":33206,"data":"x"},{"name":"file777","mode":33279,\
"data":"x"},{"name":"file000","mode":32768,"data":"x"}]],["run","cpio",{"archive":"umask.cpio",\
"directory":"cpio-out","mode":"extract"}],["expectMode","cpio-out/file666",420],["expectMode",\
"cpio-out/file777",493],["expectMode","cpio-out/file000",0],["tarModes","umask.tar",[438,511,0]],["run",\
"tar",{"archive":"umask.tar","directory":"tar-out","mode":"extract"}],["expectMode","tar-out/file0",420],\
["expectMode","tar-out/file1",493],["expectMode","tar-out/file2",0]]},{"group":"final semantic hardening",\
"name":"applies archive modes through the open handle and keeps contents","steps":[["write","file","new"],\
["chmod","file",438],["run","tar",{"archive":"handle.tar","mode":"create","paths":["file"]}],["mkdir",\
"out"],["write","out/file","old"],["chmod","out/file",384],["run","tar",{"archive":"handle.tar",\
"directory":"out","mode":"extract"}],["expectFile","out/file","new"],["expectMode","out/file",420],\
["write","zfile","zip-new"],["chmod","zfile",438],["run","zip",{"archive":"handle.zip",\
"paths":["zfile"]}],["write","out/zfile","zip-old"],["chmod","out/zfile",384],["run","unzip",\
{"archive":"handle.zip","directory":"out","overwrite":true}],["expectFile","out/zfile","zip-new"],\
["expectMode","out/zfile",420]]},{"group":"final semantic hardening","name":"reports directory handle \
chmod errors","steps":[["expectChmodCode",{"$root":"missing"},[493,"not-found"]]]},{"group":"final \
semantic hardening","name":"skips duplicate ZIP members with noOverwrite","steps":[["encoded","zip",\
["duplicate.zip",[{"name":"dup.txt","mode":33188,"data":"first"},{"name":"dup.txt","mode":33188,\
"data":"second"}]]],["run","unzip",{"archive":"duplicate.zip","directory":"out","noOverwrite":true}],\
["expectFile","out/dup.txt","first"],["expectMembers",["dup.txt"]]]}]
`);
