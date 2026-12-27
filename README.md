# narphaaa.github.io

My website: https://narphaaa.github.io

![The word nathan built out of blue dots, surrounded by small radio posts](src/static/og.png)

The thing at the top is a small working radio tomography simulation. The page never draws my name directly. It works it out from how much 1,744 simulated radio links get blocked, and draws the answer as a city of dots. [How that works](docs/how-the-room-works.md).

The site is plain HTML, CSS and JavaScript with no framework and no tracking. The whole page is about 11 KB compressed, plus one font.

## Changing things

| To change | Edit |
|---|---|
| The projects | [`content/made.json`](content/made.json) |
| The electronics log | [`content/log.json`](content/log.json) |
| Which fixes show first, or not at all | [`content/fixes.json`](content/fixes.json) |
| The intro | [`src/index.html`](src/index.html) |
| Colours and spacing | [`src/style.css`](src/style.css) |

You can edit any of these on github.com. The site updates a few minutes after you commit, unless a test fails, in which case the old version stays up.

### The log

The log is hidden until it has something in it. Add entries like this, in any order:

```json
[
  { "date": "2027-01-31", "text": "Got an LED to blink", "photo": "led.jpg", "alt": "A red LED on a breadboard" },
  { "date": "2027-01-20", "text": "Read this about op-amps", "url": "https://example.com" }
]
```

`photo` and `url` are optional. Photos go in `src/static/photos/`, and need an `alt` that says what's in them.

### The fixes

These come from GitHub, so newly merged pull requests to other people's public repos appear by themselves the next morning. In `content/fixes.json`:

- `show` is how many to list per project before folding the rest away
- `first` picks which ones come first, by pull request number
- `skip` leaves out a whole repo (`"owner/repo"`) or one pull request (`"owner/repo#123"`), with a note on why

### The guestbook

1. Someone draws in the room and presses "Leave it in the guestbook". That opens a GitHub issue here with the drawing in it.
2. If you like it, add the `guestbook` label. It goes on the site, and the issue gets a thank you and is closed.
3. To take one down, remove the label. To turn one away, just close the issue.

Nothing appears without the label, and only you can add it. If someone edits their issue after you approve it, the drawing is taken off at the next update until you remove the label and add it again. The newest 60 are shown.

## Working on it

You need Node 22 or newer, and either `gh auth login` or a `GITHUB_TOKEN`.

```bash
npm install
npm run dev          # http://localhost:4173, rebuilds when you save
npm test             # the maths, drawing codes and page building, about a second
npm run test:browser # the real page in Chromium, desktop and phone
npm run og           # redraw the link preview image and icon
```

The first time you run the browser tests, get a browser with `npx playwright install chromium`, or point `CHROME` at one you have. To build without the network, use `npm run build -- --data test/fixtures/github.json`.

```
content/    what the page says
src/js/     solver.js (the maths), view.js (the dots), codec.js (drawings as text), main.js (the page)
scripts/    render.mjs (data to HTML), github.mjs (fixes and guestbook), build.mjs, serve.mjs, og.mjs
test/       unit and browser tests
```

## Publishing

[`site.yml`](.github/workflows/site.yml) tests and publishes every push to `main`, and rebuilds every morning. If GitHub can't be reached, the build fails and the current site stays up.

GitHub pauses the morning rebuild if the repo has had no activity for 60 days, and emails you about it. Pressing "Enable workflow" on the Actions tab turns it back on. The site itself stays up either way.

**Using your own domain:** set it under Settings → Pages, add the DNS records GitHub shows you, then add `SITE_URL: https://your.domain` under `env` next to `GITHUB_TOKEN` in `site.yml`, so link previews use the new address.

## Licence

MIT. The font is [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next), under the [SIL Open Font License](src/static/fonts/OFL.txt).
