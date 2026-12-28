#!/bin/sh
# Compila o whisper-cli (whisper.cpp) no build do Railpack para a Obra Digital transcrever a fala dos reels.
# O binário fica em .whisper/whisper-cli dentro do app; o modelo é baixado na primeira transcrição.
set -e
V=v1.9.5
D="$PWD/.whisper"
S=/tmp/whisper-src
[ -x "$D/whisper-cli" ] && exit 0
rm -rf "$S" && mkdir -p "$S" "$D"
curl -fsSL "https://github.com/ggml-org/whisper.cpp/archive/refs/tags/$V.tar.gz" | tar xz -C "$S" --strip-components=1
cmake -S "$S" -B "$S/build" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DGGML_OPENMP=OFF -DGGML_NATIVE=ON \
  -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF -DWHISPER_SDL2=OFF -DWHISPER_CURL=OFF
cmake --build "$S/build" --target whisper-cli -j"$(nproc)"
cp "$S/build/bin/whisper-cli" "$D/whisper-cli"
rm -rf "$S"
"$D/whisper-cli" --help >/dev/null 2>&1 || true
echo "whisper: pronto em $D/whisper-cli"
