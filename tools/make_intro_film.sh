#!/bin/bash
# Films the light book ahead of time (see IntroFilmTest) and writes res/raw/intro.mp4 (dark themes), intro_light.mp4 (light themes) and reward.mp4.
# Needs: a running emulator or phone with the debug app and its test APK installed, adb and ffmpeg.
#   tools/make_intro_film.sh [intro|intro_light|reward]...
set -e
A=${ADB:-adb}; RAW=$(cd "$(dirname "$0")/.." && pwd)/android/app/src/main/res/raw; T=$(mktemp -d)
for which in ${@:-intro intro_light reward}; do
  $A shell am instrument -w -e class com.ahmetefe.lumen.IntroFilmTest -e film 1 -e which $which com.ahmetefe.pagae.test/androidx.test.runner.AndroidJUnitRunner | tail -2
  mkdir -p "$T/$which"; for f in $($A shell run-as com.ahmetefe.pagae ls files/film | tr -d '\r'); do $A exec-out run-as com.ahmetefe.pagae cat files/film/$f > "$T/$which/$f"; done
  # H.264 High 4.0 at 60 fps, 720x1560: every Android decoder takes it (Android 7's software decoder refuses anything over
  # 2048 px, and 1080x2340 is past level 4.2 anyway); the soft light loses nothing visible when the phone scales it up.
  # A little grain keeps the dark gradients from banding; faststart so it plays at once.
  ffmpeg -loglevel error -y -framerate 60 -i "$T/$which/f_%03d.jpg" -vf "scale=720:1560:flags=lanczos,noise=alls=2:allf=t" -c:v libx264 -preset veryslow -crf 20 -tune film \
    -profile:v high -level 4.0 -pix_fmt yuv420p -movflags +faststart -an "$RAW/$which.mp4"
  ls -la "$RAW/$which.mp4"
done
rm -rf "$T"
