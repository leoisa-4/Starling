# Building the FFmpeg library for Starling on Windows x64

Starling ships the dynamically linked ffmpeg.dll from [Electron v45.7.0 for Windows x64](https://github.com/electron/electron/releases/tag/v45.7.0) without further changes. This is the Chrome configuration in the full Electron distribution. The standalone Electron FFmpeg download may use different codecs.

| Input | Revision or SHA-256 |
| --- | --- |
| electron-v45.7.0-win32-x64.zip | 911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82 |
| ffmpeg.dll | 4dd4b5d353bd7e9e52b3f8fb14e5e3b3bf3671f24b5f1481cd2c784e4dc300c9 |
| Electron v45.7.0 | f4c7a2e95cba2370c7d97757f201bc685cee1d43 |
| Chromium 156.0.8078.129 | 1a2e4e6fe632976b81792a677a258fff32de7c05 |
| Chromium FFmpeg before Electron patches | 9db86ce5b5b454dfc96c435f9f0723012980c37f |
| Patched FFmpeg Git tree | 3e26900e9b80e2bd58d37dc8cd36d5e83c4c8416 |

## Included source

The Sources folder contains `ffmpeg.tar.gz` with Electron's five patches already applied. Do not apply `changes.diff` twice. It records the differences from [Chromium FFmpeg](https://chromium.googlesource.com/chromium/third_party/ffmpeg/+/9db86ce5b5b454dfc96c435f9f0723012980c37f/). The Windows x64 configuration in `chromium/config/Chrome/win/x64/config.h` disables GPL, version 3 and nonfree code. See the accompanying LGPL 2.1 license and individual file headers.

The kit includes Electron's build scripts, dependency pins, patches and development documentation in `electron-build.tar.gz`, Chromium's upstream `build.tar.gz` and `opus.tar.gz`, and `nasm.tar.gz` (revision 525a09a813be0f75b646ee93fc2a31c27b87d722). A full Electron checkout supplies the rest of the build environment.

## Rebuild or modify

1. Follow the [Electron Windows prerequisites](https://github.com/electron/electron/blob/v45.7.0/docs/development/build-instructions-windows.md) and [GN instructions](https://github.com/electron/electron/blob/v45.7.0/docs/development/build-instructions-gn.md). Install the matching Visual Studio tools, Windows SDK and depot_tools. Use a short path on a drive with room for Chromium.
2. In an empty directory in PowerShell, sync the pinned checkout. This downloads additional dependencies and runs Electron's patch hooks.

```powershell
$env:DEPOT_TOOLS_WIN_TOOLCHAIN = '0'
gclient config --name src/electron --unmanaged https://github.com/electron/electron
git clone --branch v45.7.0 --depth 1 https://github.com/electron/electron.git src/electron
gclient sync --with_branch_heads --with_tags
Set-Location src
git -C third_party/ffmpeg rev-parse 'HEAD^{tree}'
```

3. Compare the tree with the patched tree above. To use the bundled source directly, extract `ffmpeg.tar.gz` into an empty directory and use those contents as `src/third_party/ffmpeg` after sync. Make any desired edits there.
4. From `src`, run `gn gen out/Release`, then `gn args out/Release`. Save these lines in the editor.

```gn
import("//electron/build/args/release.gn")
target_cpu = "x64"
```

5. Run `autoninja -C out/Release third_party/ffmpeg:ffmpeg`. Electron's release settings use `is_component_ffmpeg = true`, `ffmpeg_branding = "Chrome"` and `proprietary_codecs = true`. This is a GN build using the checked-in codec configuration. Toolchain differences can change the binary hash.
6. Close Starling. In a separate copy of the extracted application, replace `ffmpeg.dll` beside `Starling.exe` with the compatible DLL from `out/Release` and restart the app.
