<img src="starling.svg" width="72" alt="">

# Starling

A minimalist infinite sketchbook for thinking visually. Draw, write, and arrange ideas on one canvas that saves locally.

## Download for Windows

[Download Starling for Windows x64](https://github.com/leoisa-4/Starling/releases/latest/download/Starling-Windows-x64.zip) · [All releases](https://github.com/leoisa-4/Starling/releases)

1. Download **Starling-Windows-x64.zip** from the release assets. GitHub’s “Source code” archives contain the developer files.
2. Right-click the ZIP and choose **Extract All**.
3. Open the extracted **Starling** folder and double-click **Starling.exe**. Keep the whole folder together.

No installer, Node.js or terminal is required. The Windows build is unsigned, so Windows may display an unknown publisher warning.

## Run from source

Install [Node.js 24](https://nodejs.org/) and [Git](https://git-scm.com/), then run

```bash
git clone https://github.com/leoisa-4/Starling.git
cd Starling
npm ci
npm start
```

The first launch or build needs internet access to download Electron.

## Using Starling

### Sketchbooks

Press **Ctrl+O** or right-click and choose **More → Sketchbooks**. The gallery shows a preview and the last modified date for each sketch. Click a preview to open it. **Ctrl+N** creates a blank sketch.

Open a card’s **…** menu to rename, duplicate, delete or export an editable `.starling` file. **Import** adds a separate copy to the library. It preserves drawing objects, tables, embedded screenshots and the saved view. SVG export is still available under **More**.

Starling saves before switching and reopens the last active sketch at startup. Undo history resets when you switch. Deleting a sketch requires confirmation and cannot be undone.

Windows stores the library in `%APPDATA%\Starling\sketchbooks`. On the first upgrade from 1.0, Starling copies your previous canvas into the library and keeps the original `sketch.json` as a backup.

### Canvas controls

- The canvas opens with controls hidden. Right-click for tools, colors, brush settings, undo, redo and fit. Use **More** in the center for zoom, selection actions, export, the toolbar and shortcuts.
- Draw with B. Brush settings let you keep new stroke widths and new text sizes consistent on screen independently. Turn either off for consistent sizing in canvas units. Existing objects always zoom with the drawing.
- F11 toggles full screen.
- Ctrl+C copies selected objects. Paste them into Starling to keep them editable, including groups. Other apps can paste drawings as PNG images and notes or tables as text. While editing, Ctrl+C copies highlighted text.
- Ctrl+V pastes an image, an editable note or a table at the center of the view. Copy a spreadsheet range, an HTML table or tab-separated rows (up to 5,000 cells). Pasting a range while editing a table fills cells from the current cell. Ctrl+Shift+V on the canvas forces plain text. Pasted images are embedded in the sketch and SVG export at their original pixel resolution.
- Select an object or group with V. Drag a corner to resize proportionally or drag the handle above it to rotate. Hold Shift while rotating to snap in 15° increments.
- Select a note and use the + on the right to add columns or the + below to add rows. The − controls remove the last column or row, including its contents. Ctrl+Z reverses removal. Double-click a cell to edit it and use Tab or Shift+Tab to move between cells.
- The star field pans in three depth layers and zooms subtly around the pointer.
- Double-click to write or edit. Enter adds a line. Click away or press Ctrl+Enter to finish. Escape cancels.
- Press V and drag an object to move it. Drag a selection box or Shift-click for multiple objects. Ctrl+G groups them and Ctrl+Shift+G ungroups. Change the ink or brush settings with a selection to restyle it.
- E erases whole strokes. Delete removes selected items, including text.
- Hold Space and drag to pan. Scroll or hold Ctrl and drag with a pen or mouse to zoom from 0.1% to 102,400%. Drag up to zoom in and down to zoom out around the starting point. F fits the drawing. Ctrl+0 resets zoom.
- Ctrl+Z undoes and Ctrl+Shift+Z redoes. Tab hides or restores controls.
- Open the sketch title menu to export an SVG with embedded handwriting font and a plain dark background. The sky is a viewport decoration.

### Working without extra toolbars

- Hover over a stroke and press **S** to clean it up. Starling estimates a straight line, arc, arrow, triangle, rectangle or ellipse from one stroke. Undo with Ctrl+Z. Pausing while drawing leaves the stroke alone.
- With **V** selected, **Alt-drag** a cell onto empty canvas to pull it out as a note. Alt-drag a note or cell onto a cell to swap contents. Drop near a horizontal or vertical boundary to insert a row or column at the purple line. An existing source cell becomes empty when its contents move out.
- **Alt-drag** from the left edge of the first column to move a whole row, or from the top edge of the first row to move a column. Aim for the middle of the edge. Regular dragging still moves the entire table.
- Right-click → Brush settings → **Table borders** changes the grid across all sketchbooks on this computer, including SVG output.
- While editing, select characters and press **Ctrl+B**, **Ctrl+I**, **Ctrl+Shift+X** or **Ctrl+Shift+H** for bold, italic, strike or highlight. With controls visible (Tab before editing), selected text also shows a small formatting strip. Finish editing to commit changes or Escape to cancel.
- **Ctrl-click** an HTTP(S) URL or a local Windows path in a note or cell. Put each path on its own line. Local documents prompt before opening. Unrecognized or executable file types are revealed in Explorer.
- **Ctrl+F** finds notes and cells in the current sketch. Enter and Shift+Enter move between results. Escape closes search.
- Frame a view, then right-click → More → **Presentation** → Save view. Repeat for each stop. Rename, reorder or remove stops there. **F5** starts the sequence. Use left and right arrows to travel, draw or play media as usual, and Escape to finish.

### Files and recordings

Right-click → **Import files** to browse the computer, or drop files directly onto the canvas. Auto embeds supported files up to 16 MB and links larger or unknown files. Choose Link original or Embed copy in the explorer to override it. The limit for explicit embedding is 128 MB per file. Embedded media increases autosave size. Linked files rely on the same local Starling profile and original paths. Embed files for use on another computer. Only editable sketchbooks preserve interactive previews. SVG exports use static labels for players and document viewers.

- **Playback** — Hover over a video to reveal controls. Click or drag the timeline to seek. Shift-drag a section to loop, click again to clear. Audio shows a waveform for decodable files up to 64 MB and a seek bar otherwise. Codec support depends on the bundled Electron runtime.
- **Capture** — Drag the camera icon from a video to the canvas for a still. The bookmark button creates an editable timestamped note. Click that note in Select mode to seek back.
- **Voice** — Hold **R** over the canvas to record, then release to place a voice note. Allow microphone access if prompted.
- **PDF** — Use the arrows to change pages. Drag Page out for a whole page. Choose Crop, draw a rectangle, then drag the selected region onto the canvas.
- **Documents** — Text, Markdown source and common code formats show up to 80,000 characters. Choose Read to scroll and select. Choose Done to resume canvas interaction.
- **Models** — Use Orbit to rotate and zoom an OBJ, STL or self-contained glTF/GLB. External textures and compressed geometry requiring additional decoders are unsupported.
- **Other files** — Click the filename to open or reveal a linked original, or save an embedded copy. Ctrl-click a linked preview to access its original.

Run `node features.test.js` or `node features.test.js --built` for the extra interaction tests. They use a temporary profile, generated fixtures and a simulated microphone.


## Build and test

Packaging targets Windows x64 and requires Git, curl.exe, tar.exe and internet access on the first build. The build downloads and checks the pinned source files in dist/source-inputs. Run these commands after `npm ci`. You can build before starting the app.

| Command | Result |
| --- | --- |
| `npm run build` | Creates the unpacked app in `dist/Starling`. |
| `npm run zip` | Packages a fresh copy for Windows x64 in `dist`. |
| `npm test` | Runs the interaction tests against the source in an isolated profile. |
| `npm test -- --built` | Tests the unpacked build. |
| `npm run test:zip` | Extracts the ZIP into a temporary test profile and tests that copy. |

## License

Starling is licensed under the [MIT License](LICENSE). See the [third-party notices](THIRD_PARTY_NOTICES.md) for Electron, Chromium, fonts, icons and other components.

Starling uses libraries from [FFmpeg](https://ffmpeg.org/) under the GNU LGPL version 2.1 or later. The Windows ZIP includes the license, corresponding source and [build instructions](FFMPEG-BUILD.md) in the extracted Starling folder. Open **About and licenses** from the sketch menu for details.
