# Building the Android APK

A sideloadable, self-contained release APK for a Galaxy S24 (or any arm64 Android
phone). No Expo account, no cloud build, no Metro server — the JS bundle is
compiled into the APK, so it runs with the laptop switched off.

## 3.0.1 — a standalone Expenses app

At 3.0.0 Momentum was split into three apps built from one tree by a build-time
variant switch. This repository is the Expenses one on its own: no variant, no
`app.config.js`, no training or tasks code, no Health Connect. `app.json` is the
whole config.

| APK | Package |
| --- | --- |
| `momentum-expenses-<version>.apk` | `com.semyonsw.momentum.expenses` |

The package and the signing key are unchanged from 3.0.0, so 3.0.1 installs over
the 3.0.0 Expenses app in place and keeps its data. The persisted keys (`money`,
`settings`, `ai`, the keystore's `ai.google.apiKey`) and the automatic-backup
prefix `momentum-expenses-backup-` are byte-identical to 3.0.0's. A fresh install
gets its data from **Settings → Replace everything from a file**: a combined
`momentum-backup-*.json` from Momentum 2.x is accepted, and only its money,
settings and Expenses chats are taken.

From WSL, `tools/release-apk.sh` builds it and checks the APK's key, package,
version, permissions and bundle.

## Install it on the phone

The current release's APK is committed at the repo root —
`momentum-expenses-<version>.apk` — next to the previous ones as rollbacks.

1. Copy the APK to the phone (USB, Drive, Telegram — anything), or plug the
   phone in and let `./install.sh` / `Install.bat` push it over adb.
2. Open it in **Files** and tap install. The first time, Android asks to allow
   installs from that app; allow it and tap install again.
3. Play Protect will warn that the developer is unknown, because the APK is
   signed with a personal key rather than one Google has seen. **More details →
   Install anyway.**
4. On first launch, **allow notifications** — budget alerts and backup reminders
   use them. On Samsung, also set **Battery → Unrestricted** for the app and make
   sure it is not in **Sleeping apps**.

Minimum Android 8.0.

## Rebuild after a code change

On Linux/WSL (the full command, with every trap handled, is
`tools/release-apk.sh --no-push`):

```bash
npm ci                                                       # NOT --legacy-peer-deps, see below
node node_modules/expo/bin/cli prebuild -p android --clean
cd android
export JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
export ANDROID_HOME=/root/android-sdk ANDROID_SDK_ROOT=/root/android-sdk
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a \
  -PWT_STORE_FILE="$PWD/app/debug.keystore" -PWT_STORE_PASSWORD=android \
  -PWT_KEY_ALIAS=androiddebugkey -PWT_KEY_PASSWORD=android
```

On Windows, the same with `gradlew.bat` and `JAVA_HOME` / `ANDROID_HOME` set per
command (paths in CLAUDE.md).

The APK lands at `android/app/build/outputs/apk/release/app-release.apk`. Copy it
to `momentum-expenses-<version>.apk` at the repo root before the next prebuild
deletes it.

`arm64-v8a` is the only ABI built — every phone from roughly 2017 on is arm64,
and a single-ABI APK is ~40 MB smaller than a universal one. Drop the
`-PreactNativeArchitectures` flag to build all four ABIs.

### Install dependencies with `npm ci`

`npm install --legacy-peer-deps` **silently breaks this project**:
`react-native-reanimated@4` declares `react-native-worklets` as a peer dependency
rather than a dependency, and `--legacy-peer-deps` means "do not install peers".
The result installs and typechecks fine, then produces an APK whose animation
runtime has no native part. `npm ci` installs exactly the tree in
`package-lock.json`, worklets included, which is what a reproducible APK needs.

If npm ever refuses the tree outright, the command that actually fixes it is
`npx expo install --fix` (it aligns native versions with the Expo SDK), not
`--legacy-peer-deps`.

### Windows: the 260-character path limit, and the one fix that works

A build can fail after half an hour with:

```
ninja: error: Stat(safeareacontext_autolinked_build/CMakeFiles/…/
  safeareacontextJSI-generated.cpp.o): Filename longer than 260 characters
```

That object path is ~300 characters, and no amount of moving the project up the
tree fixes it: most of the length is the New Architecture codegen path *inside*
`node_modules/react-native-safe-area-context/android/build/generated/…`. Two
settings matter:

1. **`LongPathsEnabled = 1`** in
   `HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem`. Without it nothing below
   helps.
2. **A long-path-aware `ninja`.** The Android SDK's `cmake;3.22.1` bundles ninja
   **1.10.2**, which refuses any path over `MAX_PATH` in its own `Stat()`
   regardless of what the OS allows. Ninja gained the `longPathAware` manifest in
   1.11, so swap the binary:

```powershell
$cmakeBin = "$env:ANDROID_HOME\cmake\3.22.1\bin"
Copy-Item "$cmakeBin\ninja.exe" "$cmakeBin\ninja-1.10.2-bundled.exe"   # keep the original
# from https://github.com/ninja-build/ninja/releases (v1.12.1, ninja-win.zip)
Copy-Item "C:\Users\user\dev-tools\ninja\ninja.exe" "$cmakeBin\ninja.exe" -Force
```

Nothing in the repo changes: CMake invokes whatever `ninja.exe` sits beside it,
so this is a property of the machine's toolchain rather than of the project. It
also survives `expo prebuild`, which a patched `android/app/build.gradle` would
not.

### Verify the APK, never the source

```bash
export PATH="/root/android-sdk/build-tools/36.0.0:$PATH"
apksigner verify --print-certs <apk> | grep "certificate DN"   # CN=Android Debug
aapt2 dump badging <apk> | head -1                             # com.semyonsw.momentum.expenses
aapt2 dump badging <apk> | grep -E "permission|microphone"     # no RECORD_AUDIO, no health.*
```

## Shipping an update to a phone that already has it

Bump `android.versionCode` in `app.json` (an integer that must increase), rebuild,
and install over the top. The install keeps existing data.

`versionName` (`"version"` in `app.json`) is the human string and can be
anything; `versionCode` is what Android compares.

## Signing

The install on the phone is signed with the stock React Native debug keystore
(`CN=Android Debug`, SHA-256 `FA:C6:17:45…`), which `expo prebuild` regenerates
identically on any machine — so a fresh clone can build an APK that updates the
phone. `plugins/withReleaseSigning.js` signs with whatever `WT_STORE_FILE` and
friends name; pass the debug keystore, as above. An APK signed with any other key
cannot update the install, and the uninstall that would let it through deletes
the data — so check the certificate on every built APK.

## Why `android/` is not in git

`npx expo prebuild` **generates** `android/`. Anything edited by hand inside it is
destroyed by the next prebuild. `app.json` and `plugins/*` are the source of
truth; the signing config is a config plugin precisely so it is reapplied on every
regeneration rather than being a manual step someone forgets.

## Toolchain this was built with

| | |
| --- | --- |
| JDK | 17 or 21 (Temurin/OpenJDK) — RN 0.81 requires 17+ |
| Android SDK | platform 36, build-tools 36.0.0 |
| NDK | 27.1.12297006 |
| CMake | 3.22.1, with its bundled ninja replaced by **1.12.1** on Windows (see the path-limit section) |
| Expo | SDK 54 · React Native 0.81.5 |
