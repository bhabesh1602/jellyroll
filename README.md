# Jellyroll

Turn photos or a short clip into glossy paper prints you can throw around, then save it as a video.

Made by [@jellyfees](https://www.instagram.com/jellyfees/).

Everything runs in the browser, and photos and clips never leave the device. Fonts load from Google Fonts. Exporting needs a current Chrome, Edge or Safari.

No build step: open `index.html`, or serve the folder.

| File | What it holds |
| --- | --- |
| `index.html` | The page, the front page and the logo |
| `style.css` | Design tokens first, then shared pieces, then each part of the screen |
| `app.js` | Settings, controls, prints and export |
| `proofs.js` | Live pictures for the front page, moves, papers and film looks |
| `gl.js` | WebGL film and prints |
| `motion.js` | Movement and ready-made moves |
| `media.js` | Sample pictures, sounds and the MP4 writer |
| `brand/` | Wordmark, mark, app icons and the social picture |

## Look and feel

- **Logo:** the "o" is a roll of film seen from the end, with its leader running out along the line. The roll on its own is the small version and the app icon.
- **Type:** Dela Gothic One for the name and headings, Instrument Sans for everything else. The other fonts are only for words people put in their videos.
- **Colour:** paper and ink, with tomato for the main action and for marking what is chosen. Each format has its own colour (Pile violet, Fan lime, Clip blue). A new format needs a colour in `style.css` and `FIELDS`, and an entry in `FORMATS`.
