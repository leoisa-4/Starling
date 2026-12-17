# Starling third-party notices

Starling's own code is distributed under the MIT license in `resources/app/LICENSE` (the repository's `LICENSE`). Each third-party component retains its own terms. Paths below refer to the extracted Windows x64 package. Keep these notices, license files and the Sources folder with redistributed copies.

## FFmpeg

Starling uses libraries from the [FFmpeg project](https://ffmpeg.org/) under the GNU Lesser General Public License, version 2.1 or later. Copyright belongs to the FFmpeg developers and other contributors identified in the source files. FFmpeg is supplied without warranty.

- License text is in `COPYING.LGPLv2.1`.
- The [Windows ZIP](https://github.com/leoisa-4/Starling/releases) includes the corresponding source in `Sources/ffmpeg.tar.gz`, the Electron changes in `Sources/changes.diff`, and build instructions in `Sources/README.md`. The same instructions are in [FFMPEG-BUILD.md](https://github.com/leoisa-4/Starling/blob/v1.1.3/FFMPEG-BUILD.md).
- Starling distributes Electron's shared `ffmpeg.dll` unchanged. You may modify the library and replace it with an interface-compatible build. Starling permits modification for your own use and reverse engineering for debugging such changes. Close Starling before replacing the DLL next to Starling.exe.

## Runtime

- [Electron 45.7.0](https://github.com/electron/electron/tree/v45.7.0) is MIT licensed. See `LICENSE` at the package root. Starling changes the executable name, Windows version resources and icon.
- [Chromium 156.0.8078.129](https://chromium.googlesource.com/chromium/src/+/1a2e4e6fe632976b81792a677a258fff32de7c05/) and its dependencies, including Node.js and V8 in the Electron distribution, have separate notices in `LICENSES.chromium.html`. See also `Sources/Chromium-LICENSE`. The credits list covers multiple platforms.
- Source for components covered by the Mozilla Public License and other third-party licenses is available through the linked Chromium tree, [pinned dependencies](https://chromium.googlesource.com/chromium/src/+/1a2e4e6fe632976b81792a677a258fff32de7c05/DEPS), [Electron dependencies](https://github.com/electron/electron/blob/v45.7.0/DEPS) and the component homepages in the credits. The Electron build archive includes Electron's patch sets. Use the checkout instructions in `Sources/README.md` to obtain the matching versions.
- Microsoft Direct3D compiler (`d3dcompiler_47.dll`) is a Microsoft Windows SDK redistributable, © Microsoft Corporation. It is included alongside the application under [Microsoft's redistribution terms](https://learn.microsoft.com/en-us/windows/desktop/directx-sdk--august-2009-). DirectX Shader Compiler (`dxcompiler.dll`) has separate terms in the Chromium credits.

## Fonts and icons

| Asset | Copyright and license | Included notice under resources/app/node_modules |
| --- | --- | --- |
| [Inter](https://github.com/rsms/inter) | © 2016 The Inter Project Authors, SIL OFL 1.1 | `@fontsource-variable/inter/LICENSE` |
| [Caveat](https://github.com/googlefonts/caveat) | © 2014 The Caveat Project Authors, SIL OFL 1.1 | `@fontsource/caveat/LICENSE` |
| [Lucide](https://lucide.dev/license) | © 2026 Lucide Icons and Contributors, ISC. Feather-derived icons © 2013–present Cole Bemis, MIT | `lucide-static/LICENSE` |

Caveat is also embedded in exported SVGs containing text. The fonts remain under the OFL. The license does not apply to your drawings.

## Source and build tools

The source archives retain their own copyright and license statements, including Opus (`src/COPYING`) and NASM (`LICENSE`). The Starling build and test tools resvg-js (MPL 2.0), resedit (MIT) and Playwright Core (Apache 2.0) are development dependencies. The Windows application does not ship these npm packages.

## File previews

- PDF.js (Apache-2.0) is distributed with its license in `resources/app/node_modules/pdfjs-dist/LICENSE` and font and character map notices in the accompanying directories.
- Three.js and the model loaders (MIT) are distributed with `resources/app/node_modules/three/LICENSE`.
- Highlight.js (BSD-3-Clause) is distributed with `resources/app/node_modules/highlight.js/LICENSE`.
