import * as support from './archive-security-support-api.js';

support.defineEncodedArchiveTests(`
[{"group":"final semantic hardening","name":"rejects a tar symlink ancestor after strip-components \
canonicalization","steps":[["encoded","tar",["strip.tar",[{"name":"prefix/link","mode":41471,\
"target":"sub"},{"name":"prefix/link/file","mode":33188,"data":"pwned"}]]],["trap","sub",{"$outside":""}],\
["refuse","tar",[{"archive":"strip.tar","directory":"out","mode":"extract","stripComponents":1},\
"archive"]],["expectMissing","out/link"],["expectMissing",{"$outside":"pwn"}]]},{"group":"final semantic \
hardening","name":"rejects canonical and duplicate archive symlink collisions","steps":[["cpio",\
"canonical.cpio",[{"name":"a/./link","mode":41471,"target":"sub"},{"name":"a/link/file","mode":33188,\
"data":"pwned"}]],["cpio","duplicate.cpio",[{"name":"link","mode":41471,"target":"sub"},{"name":"link",\
"mode":33188,"data":"pwned"}]],["trap","sub",{"$outside":""}],["refuse","cpio",\
[{"archive":"canonical.cpio","directory":"out","mode":"extract"},"archive"]],["expectMissing","out/link"],\
["refuse","cpio",[{"archive":"duplicate.cpio","directory":"out","mode":"extract"},"archive"]],\
["expectMissing","out/link"],["expectMissing",{"$outside":"pwn"}]]},{"group":"final semantic hardening",\
"name":"applies safe ZIP defaults when Unix mode bits are absent","steps":[["encoded","zip",["dos.zip",\
[{"name":"dos.txt","mode":0,"data":"dos"},{"name":"dosdir/","mode":0,"directory":true}]]],["run","unzip",\
{"archive":"dos.zip","directory":"out"}],["expectMode","out/dos.txt",420],["expectMode","out/dosdir",493],\
["expectFile","out/dos.txt","dos"]]},{"group":"final semantic hardening","name":"applies only the last \
duplicate directory mode","steps":[["cpio","duplicate-dir.cpio",[{"name":"d","mode":16576,\
"directory":true},{"name":"d","mode":16877,"directory":true}]],["run","cpio",\
{"archive":"duplicate-dir.cpio","directory":"out","mode":"extract"}],["expectMode","out/d",493],["cpio",\
"alias-dir.cpio",[{"name":"d","mode":16576,"directory":true},{"name":"./d","mode":16877,\
"directory":true}]],["run","cpio",{"archive":"alias-dir.cpio","directory":"alias-out","mode":"extract"}],\
["expectMode","alias-out/d",493]]},{"group":"final semantic hardening","name":"updates an existing \
unreadable directory mode","steps":[["cpio","unreadable.cpio",[{"name":"d","mode":16877,\
"directory":true}]],["mkdir","out/d"],["chmod","out/d",201],["run","cpio",{"archive":"unreadable.cpio",\
"directory":"out","mode":"extract"}],["expectMode","out/d",493]]},{"group":"final semantic hardening",\
"name":"never chmods a symlink target through the directory helper","steps":[["mkdir",\
{"$outside":"mode-target"}],["chmod",{"$outside":"mode-target"},448],["dirLink","dir-link",\
{"$outside":"mode-target"}],["expectChmodReject","dir-link",493],["expectMode",{"$outside":"mode-target"},\
448]]}]
`);
