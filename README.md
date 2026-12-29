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
| `darkroom/`, `film-roll/` | The two separate pages. Each is only a head and a list of scripts |
| `rooms/kit.js` | Shared by those two pages: page shell, controls, uploads, preview clock, MP4 and see-through WebM export |
| `rooms/darkroom.js` | Darkroom: a close-up of the print under the developer, how it comes up, its controls |
| `rooms/film-roll.js` | Film Roll: the strip, the metal gate, how the film advances, its controls |
| `rooms/home.js`, `rooms/home/` | The two moving cards for those pages on the front page |
| `rooms/samples/` | Sample photographs for those two pages, with credits and licences in `CREDITS.md` |
| `rooms/rooms.css`, `rooms/links.css` | Styles for the two pages, and for the links to them |
| `brand/` | Wordmark, mark, app icons and the social picture |

## Look and feel

- **Logo:** the "o" is a roll of film seen from the end, with its leader running out along the line. The roll on its own is the small version and the app icon.
- **Type:** Dela Gothic One for the name and headings, Instrument Sans for everything else. The other fonts are only for words people put in their videos.
- **Colour:** paper and ink, with tomato for the main action and for marking what is chosen. Each format has its own colour (Pile violet, Fan lime, Clip blue). A new format needs a colour in `style.css` and `FIELDS`, and an entry in `FORMATS`.


## Darkroom and Film Roll

These are separate pages with their own state and drawing code. They read `style.css`, `motion.js` and `media.js` but the main editor never loads them, so a fault there can't reach Pile, Fan or Clip.

Each page draws any moment of its animation from the time alone (`sceneAt(t)` in Darkroom, `along(t)` in Film Roll). The preview and the video call the same function, so a video comes out the same on a slow or fast device. Film Roll measures everything in millimetres of real 35mm film. The gate and the camera's inside are traced as solid objects once, then kept as pictures, because they never move.

See-through video is a WebM with two streams, colour and transparency, because MP4 can't hold transparency. Chrome and Edge can make it. MOV with transparency isn't offered: browsers can't encode it.
