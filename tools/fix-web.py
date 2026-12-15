# Chrome does not write a file from memory that can grow (TypeError), so saved games came out empty: copy first. After every build-web.sh.
import sys
p = sys.argv[1]; s = open(p).read()
def put(fn, a, b):
    global s
    i = s.index("function " + fn + "("); j = s.index("\n}", i); f = s[i:j]
    if b in f: return
    assert f.count(a) == 1, (fn, a); s = s[:i] + f.replace(a, b) + s[j:]
put("__wasmfs_opfs_write_access", ".subarray(bufPtr, bufPtr + len)", ".slice(bufPtr, bufPtr + len)")
put("__wasmfs_opfs_read_access", ".subarray(bufPtr, bufPtr + len)", "; data = new Uint8Array(len)")
put("__wasmfs_opfs_read_access", "return accessHandle.read(data, {\n      at: pos\n    });", "const got = accessHandle.read(data, {\n      at: pos\n    });\n    (growMemViews(), HEAPU8).set(data.subarray(0, got), bufPtr);\n    return got;")
open(p, "w").write(s)
