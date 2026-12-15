# Starling

Launch `dist\Starling\Starling.exe` on Windows. Keep the folder together. Starling saves one local canvas in the Electron user data directory under `sketch.json`. Renaming the sketch changes its title in place. Undo history lasts for the current session.

- The canvas opens with controls hidden. Right-click for tools, colors, brush settings, undo, redo and fit. Use **More** in the center for zoom, selection actions, export, the toolbar and shortcuts.
- Draw with B. Brush settings let you keep new stroke widths and new text sizes consistent on screen independently. Turn either off for consistent sizing in canvas units. Existing objects always zoom with the drawing.
- F11 toggles full screen. Ctrl+V pastes a screenshot at the center of the view. Pasted images are embedded in the sketch and SVG export at their original pixel resolution.
- Select an object or group with V. Drag a corner to resize proportionally or drag the handle above it to rotate. Hold Shift while rotating to snap in 15° increments.
- Select a note and use the + on the right to add columns or the + below to add rows. The − controls remove the last column or row, including its contents. Ctrl+Z reverses removal. Double-click a cell to edit it and use Tab or Shift+Tab to move between cells.
- The star field pans in three depth layers and zooms subtly around the pointer.
- Double-click to write or edit. Enter adds a line. Click away or press Ctrl+Enter to finish. Escape cancels.
- Press V and drag an object to move it. Drag a selection box or Shift-click for multiple objects. Ctrl+G groups them and Ctrl+Shift+G ungroups. Change the ink or brush settings with a selection to restyle it.
- E erases whole strokes. Delete removes selected items, including text.
- Hold Space and drag to pan. Scroll to zoom from 0.1% to 102,400%. F fits the drawing. Ctrl+0 resets zoom.
- Ctrl+Z undoes and Ctrl+Shift+Z redoes. Tab hides or restores controls.
- Open the sketch title menu to export an SVG with embedded handwriting font and a plain dark background. The sky is a viewport decoration.

## Development

Use Node.js 24 and run `npm ci`, then `npm start`. Run `npm test` for the Electron interaction test in an isolated profile. On Windows, `npm run build` creates the unpacked app. Run `npm test -- --built` to test that copy.
