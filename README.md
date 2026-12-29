# Machine learning on a light table

![A stack of animation cels on a glowing light table, with a bouncing ball in pencil on the first sheet](public/og.jpg)

**[wia.prashansa.com.np](https://wia.prashansa.com.np)** shows my machine learning projects as a deck. Each project is one cel on an animator's light table. Lift the front cel, and the next one gets its ink and paint. The cel before stays beside the table in red pencil, and the cels after it lie below in blue pencil.

I am [Prashansa Tuladhar](https://prashansa.com.np). In 2026 I participated in [WIA Nepal](https://www.wianepal.org/). This is my personal page. It is not an official page of WIA Nepal.

## What is in it

- One slide for each project: a real picture or a short loop, three facts, the limits, and links to the site, the code and the paper.
- The last cel is yours. Draw on it, take a new sheet, flip the sheets, and save your film as a GIF. The drawings stay in your browser.
- An exposure sheet with all projects on one page (key `O`).
- A bouncing ball. Each slide is one drawing of it, in the opening, in the navigation and on the exposure sheet. Pull along the navigation to riffle through the whole stack.
- The same words and pictures without scripts, without WebGL, on a phone and on paper.

| Key | Action |
|---|---|
| `←` `→` `Space` | move |
| `Home` `End` | first and last slide |
| `O` | exposure sheet |
| `P` | present, without the controls |
| `F` | full screen |

Each slide has its own address, for example `/#gcn-cora`.

## Run it

You need Node 26.

```sh
npm ci
npx playwright install --with-deps chromium   # only for the audit and the pictures
npm run build                                 # into dist
node scripts/serve.mjs dist 4321              # http://127.0.0.1:4321
```

`npm run verify` runs the tests, the build, the types and the link check. `npm run audit` opens the page in a browser and checks the keys, the wheel, swipes, axe, nine screen sizes, the print version and Lighthouse.

`npm run build:samples` builds a test deck with 13 sample cards into `dist-samples`. Samples never go into the published deck.

## Add a project

1. Make a folder with the slug of the project. Put these files in it:
   - `card.json` with `slug`, `title`, `tagline` (90 characters or less), `summary` (60 words or less), `facts` (3 items with `label`, `value`, `source`), `stack`, `links`, `alt` and `limits`
   - `poster.webp`, 1600 x 1000
   - `loop.mp4`, 960 x 600, H.264, 2 MB or less (you can leave it out)
2. Add the slug to `src/data/order.json`. This list is the order of the deck.
3. Run the import with the folder that holds all card folders:

   ```sh
   npm run import -- path/to/cards
   ```

The import checks each field, each picture and each link. A wrong card stops it, and then it writes nothing. A project with a dead link is left out. The result is `src/data/projects.json` and `src/data/media/`.

## How it works

- `src/scene/stack.ts`, `opening.ts` and `bounce.ts` say where each cel, peg and drawing is, as pure functions with tests. `table.ts` draws the result with three.js.
- The lens of the scene has a shift, like a view camera. The front cel fills the picture frame of the page exactly, and the stack behind it runs up and to the right.
- The pencil lines are made from the real picture of each project, in the shader.
- `src/lib/flipbook.ts` and `gif.ts` hold the drawings of the visitor and write the GIF, without a package and without a server.
- The page loads three.js after the first paint. Without a graphics card it keeps its own pictures.
- The content policy is strict. There are no inline scripts or styles, and no requests to other hosts.

## Licence

The code is under the [MIT licence](LICENSE). The pictures and films belong to their projects, and each project names its own licence. The fonts Newsreader and Archivo are under the SIL Open Font License.
