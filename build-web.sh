#!/bin/bash
# Builds the engine as WebAssembly (dist/web/engine.js, engine.wasm): for phones, and every computer, in a page. Needs Emscripten.
set -e
H="$(cd "$(dirname "$0")" && pwd)"; B="$H/build/wasm"; mkdir -p "$B" "$H/web"; export EM_CACHE="${EM_CACHE:-$H/build/emcache}"
F="-pthread -sUSE_SDL=2 -fexceptions"
emcmake cmake -G Ninja -S "$H/engine" -B "$B" -DCMAKE_BUILD_TYPE=Release -DBUILD_VANILLATD=OFF -DNETWORKING=ON -DCMAKE_C_FLAGS="$F" -DCMAKE_CXX_FLAGS="$F" \
  -DImageMagick_magick_EXECUTABLE= -DImageMagick_convert_EXECUTABLE= \
  -DCMAKE_EXE_LINKER_FLAGS="-sWASMFS -sPROXY_TO_PTHREAD -sPTHREAD_POOL_SIZE=4 -sEXIT_RUNTIME=1 -sINITIAL_MEMORY=96MB -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=2MB -sDEFAULT_PTHREAD_STACK_SIZE=2MB -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=Engine -sENVIRONMENT=web,worker -sEXPORTED_FUNCTIONS=_main,_malloc,_free -sEXPORTED_RUNTIME_METHODS=ccall,ENV,HEAPU8,UTF8ToString,stringToNewUTF8" > "$B.log" 2>&1 || { tail -30 "$B.log"; exit 1; }
cmake --build "$B" >> "$B.log" 2>&1 || { grep -E "error:|undefined" "$B.log" | sort | uniq -c | sort -rn | head -40; tail -5 "$B.log"; exit 1; }
cp "$B"/vanillara.js "$B"/vanillara.wasm "$H/web/"; chmod 644 "$H"/web/vanillara*; python3 -I "$H/tools/fix-web.py" "$H/web/vanillara.js"; ls -la "$H"/web/vanillara*
