# FontMaker

Draw letters on a grid of squares and export them as a real TrueType font.

**Try it in your browser, no account needed:** [mytekdev.com/tools/fontmaker](https://mytekdev.com/tools/fontmaker). The page has a live demo and explains what students learn from it.

## What it does

- Grids from 5 by 5 to 32 by 32, all 94 printable keys, undo across the whole font
- Four shapes (squares, rounded, smooth, dots) with bold, slanted and hollow, all from the same squares
- Eight starter fonts, or just the letters of one word
- Suggests how to start a letter from one already drawn: an h from an n, a d from a b
- Spacing you can drag, kerning pairs, and a same-width option
- Reads handwriting from a printed sheet with the camera. The picture stays on the computer.
  Off until it has been tried on real paper: set `window.fontMakerHandwriting = true` before the app starts
- Posters, name tags and game titles as pictures

## How it is put together

Plain scripts, no build step. Open `index.html` from any web server.

`js/FontGenerator.js` turns squares into outlines and writes the TrueType file. The preview, the editor and the
poster draw those same outlines, so the file matches the screen. `js/SheetReader.js` holds the handwriting sheet
and the code that reads it back.

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| P | Pencil tool |
| E | Eraser tool |
| F | Fill tool |
| L | Line tool |
| M | Move tool |
| S | Spacing tool |
| Ctrl+Z | Undo |
| Ctrl+Y or Ctrl+Shift+Z | Redo |
| Ctrl+C | Copy character |
| Ctrl+V | Paste character |
| +/- | Zoom in/out |
| Arrow keys | Switch characters |

## License

This project is licensed under the GNU General Public License v3.0. See the [LICENSE](LICENSE) file for details.
