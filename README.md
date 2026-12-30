# Machine learning on a light table

![Animation cels stacked on a lit table. On top is a pencil drawing of a bouncing ball.](public/og.jpg)

I’m [Prashansa Tuladhar](https://prashansa.com.np). I participated in [WIA Nepal](https://www.wianepal.org/) in 2026. This is my own page. It’s not an official page for WIA Nepal.

I’ve laid out my machine learning projects as a deck of cels on an animator’s light table at **[wia.prashansa.com.np](https://wia.prashansa.com.np)**. I put one project on each cel. Lift the front cel and the next one gets its ink and paint. The previous cel stays beside the table in red pencil. The rest sit underneath in blue pencil.

## What is in it

- I gave each project a slide with a real picture or a short loop, three facts, its limits, and links to the site, the code and the paper.
- I saved the last cel for you. Draw on it, take a new sheet, then flip through your drawings. You can save your film as a GIF. Your drawings stay in your browser.
- Press `O` to see all the projects on one exposure sheet.
- Press `P` to present. The switch “Sponsors” (`S`) puts the credits behind the last slide. It is off at first, and the page remembers the choice. The credits are then also the last printed slide.
- Press Print to get a cover, the exposure sheet and one wide slide for each project. Each slide shows the final scene, four moments of the film, every address in full, and the commit of the project’s repo.
- I drew a bouncing ball. Each slide has one drawing of it. You’ll see it in the opening, in the navigation and on the exposure sheet. Drag along the navigation to flip through the stack.
- I kept the same words and pictures for phones, print, and browsers without scripts or WebGL.

| Key | Action |
|---|---|
| `←` `→` `Space` | move |
| `Home` `End` | first and last slide |
| `O` | exposure sheet |
| `P` | present, without the controls |
| `S` | in a presentation: sponsors at the end on or off |
| `F` | full screen |

Each slide has its own link, like `/#gcn-cora`.

## Run it

You’ll need Node 26.

```sh
npm ci
npx playwright install --with-deps chromium   # only for the audit and the pictures
npm run build                                 # into dist
node scripts/serve.mjs dist 4321              # http://127.0.0.1:4321
```

I use `npm run verify` to run the tests, build the site, and check types and links. `npm run audit` opens the page in a browser. It checks keyboard, wheel and swipe controls, nine screen sizes and print, and runs axe and Lighthouse.

`npm run build:samples` puts a test deck with 13 sample cards in `dist-samples`. I keep those cards out of the published deck.

## Add a project

1. Name a folder after the project’s slug. Put these files in it.
   - `card.json` with `slug`, `title`, `tagline` (90 characters or less), `summary` (60 words or less), `facts` (3 items with `label`, `value`, `source`), `stack`, `links`, `alt` and `limits`
   - `poster.webp`, 1600 x 1000
   - `loop.mp4`, 960 x 600, H.264, 2 MB or less (optional)
   - `loop.webp`, the same film as an animated picture (optional, for the strip of film on the printed slides)
2. Add the slug to `src/data/order.json`. I use this list to order the deck.
3. Run the import with the folder that holds all the card folders.

   ```sh
   npm run import -- path/to/cards
   ```

4. Write down the newest commit of each project for the printed slides. This needs the GitHub command line tool with a login.

   ```sh
   npm run stamps
   ```

The import checks every field, picture and link. If a card is invalid, the import stops before writing anything. It skips projects with dead links. It writes `src/data/projects.json` and `src/data/media/`.

## How it works

- I use pure functions in `src/scene/stack.ts`, `opening.ts` and `bounce.ts` to place each cel, peg and drawing. Tests cover them. `table.ts` draws the scene with three.js.
- I shifted the lens like on a view camera. The front cel fits the page’s picture frame exactly. The stack behind it rises to the right.
- The shader makes the pencil lines from each project’s real picture.
- `src/lib/flipbook.ts` and `gif.ts` keep your drawings and write the GIF without a package or server.
- I load three.js after the first paint. Without a graphics card, the page keeps its own pictures.
- I use a strict content policy. The page has no inline scripts or styles and makes no requests to other hosts.

## Licence

I share the code under the [MIT licence](LICENSE). The pictures and films belong to their projects, and each project lists its own licence. Newsreader and Archivo use the SIL Open Font License.
