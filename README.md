# narphaaa.github.io

my website: https://narphaaa.github.io

![the word nathan made of blue dots, with small radio posts around it](src/static/og.png)

the name at the top isn't drawn by the page, it's worked out from which of 1,744 simulated radio links get blocked. [how it works](docs/how-the-room-works.md).

no framework, no cookies. about 20 KB compressed plus one font and the photos.

## changing stuff

- projects: [`content/made.json`](content/made.json)
  (`why` is optional. `shape` is what the room turns into when you point at it (or a small copy next to it, if you've scrolled past the room), they're drawn in [`shapes.js`](src/js/shapes.js))
- writing: a line in [`content/writing.json`](content/writing.json) and the text in `content/writing/<slug>.html`, which ends up at `/<slug>/`
- mountains: [`content/climbed.json`](content/climbed.json), photos go in `src/static/photos/`. more than one photo turns into a slideshow. `size` is the photo's width and height, so the page doesn't jump while it loads. strip the location first: `magick in.jpg -auto-orient -resize 1000x -strip out.webp`. to make one you can [go in](#go-in), there's one more step
- electronics log: [`content/log.json`](content/log.json)
- which fixes show first or get left out: [`content/fixes.json`](content/fixes.json)
- intro: [`src/index.html`](src/index.html)
- github and twitter links, top and bottom: [`src/socials.html`](src/socials.html)
- colours and spacing: [`src/style.css`](src/style.css)

editing on github is fine, it's live a couple of minutes after you commit. if a test fails the old version stays up.

### links

`https://narphaaa.github.io/#say=sam` opens with sam in the room instead of nathan. 12 characters max.

### log

hidden until there's something in it:

```json
[
  { "date": "2027-01-31", "text": "got an LED to blink", "photo": "led.jpg", "alt": "a red LED on a breadboard" },
  { "date": "2027-01-20", "text": "read this about op-amps", "url": "https://example.com" }
]
```

`photo` and `url` are optional. photos go in `src/static/photos/` and need an `alt` (what's in the photo).

### fixes

merged PRs to other people's public repos show up by themselves the next morning. projects with only one fix share a line at the end. in `content/fixes.json`:

- `why`: goes after the count at the top, optional
- `about`: what the project is, in a few words
- `first`: PR numbers to put at the top when it's opened
- `skip`: a repo (`"owner/repo"`) or one PR (`"owner/repo#123"`) to leave out, and why

### guestbook

- someone draws something and presses "add to guestbook", which opens an issue here with the drawing in it
- add the `guestbook` label and it goes on the site. the issue gets a thanks and closes itself
- remove the label to take it down

nothing shows without the label and only i can add it. if someone edits the issue after that, the drawing comes off at the next update until it's labelled again. shows the newest 60.

### go in

press "go in" on a mountain photo and it fills the screen, then the camera walks into it with a dolly zoom: it moves forward while the lens gets wider, so close things rush past and the background falls away. move, drag or use the arrow keys to look around. scroll, pinch or press + and - to walk.

a photo needs to know how close everything is, and what's behind the close things for when they move out of the way. this works both out on your own computer (needs [uv](https://docs.astral.sh/uv/), and downloads 310 MB the first time):

```bash
uv run scripts/depth.py src/static/photos/helvellyn.webp
```

then in `climbed.json`:

- `in`: where to walk to, across and down the photo from 0 to 1, like `[0.33, 0.42]`. a third number stops it going too far, for when it looks weird up close
- `big`: optional, `true` if there's a sharper version in `photos/big/` (same crop, 1600 wide)

leave `in` out for photos where something's right in your face, there's nowhere to walk.

### visits

the number in the footer is a tiny cloudflare worker in [`counter/`](counter). the page stays connected to it, so it goes up while you're looking at it.

- one person counts once a day, refreshing doesn't do anything. bots don't count, and one address can't add more than 20 a day
- no cookies, and it never stores your address. it keeps a scrambled version so it knows it's seen you, and deletes that when the next day starts
- if it's down the number just doesn't show

## running it

needs node 22+ and `gh auth login` (or a `GITHUB_TOKEN`).

```bash
npm install
npm run dev           # localhost:4173, rebuilds on save
npm test              # maths, drawing codes, page building
npm run test:browser  # the real page in chromium, desktop and phone
npm run og            # redraws the preview image and icon
```

for the browser tests run `npx playwright install chromium` once, or set `CHROME` to one you have. to build offline: `npm run build -- --data test/fixtures/github.json`.

```
content/    what the page says
src/js/     solver.js (maths), view.js (dots), codec.js (drawings as text), shapes.js (project shapes), slides.js (photo arrows), goin.js and walk.js (walking into photos), main.js (the page)
scripts/    building it
counter/    the visit counter, separate from the site
test/       unit and browser tests
```

## deploying

[`site.yml`](.github/workflows/site.yml) tests and publishes every push to `main`, and rebuilds every morning.

github pauses the morning rebuild after 60 days with no activity in the repo and sends an email. "enable workflow" in the actions tab turns it back on, the site stays up either way.

the counter doesn't deploy by itself, it hardly ever changes:

```bash
cd counter
npm install
npm test
npx wrangler login    # once
npm run deploy
```

it prints an address, which goes in `VISITS` in [`build.mjs`](scripts/build.mjs) with `wss://` at the front. deploying again keeps the count, deleting the worker loses it.

own domain: set it in settings > pages, add the dns records it gives you, then add `SITE_URL: https://your.domain` next to `GITHUB_TOKEN` in `site.yml` so link previews use it. add it to `SITES` in [`counter/wrangler.jsonc`](counter/wrangler.jsonc) too and deploy the counter, or the visits stop.

## licence

MIT. the font is [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next) ([OFL](src/static/fonts/OFL.txt)).
