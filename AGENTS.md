# Rules for agents

Personal portfolio of Dmytro Serdun, https://serdun.online. It is a plain static site: what is in
`site/` is exactly what visitors get. Most edits are made by an AI model, so these rules matter more
than usual.

## Pure static, no exceptions

- Only HTML, CSS, small vanilla JS, images and fonts, all in `site/`.
- No framework, bundler, template engine, generator, CSS preprocessor, server, API, database or
  Worker script. Do not add a build step. If a task seems to need one, stop and ask.
- No npm dependencies in the site. `wrangler` is the only dev dependency; it previews and publishes.
- A page must be readable with JavaScript off. JS only adds the theme switch and the copy buttons.
- Scripts and images are served from `site/`, never from another host. Google Fonts is the one
  external stylesheet.
- No secrets and no tracking in the repository.

## Layout

| Path | What it is |
|---|---|
| `site/index.html` | home page: name and contacts, experience, projects, skills |
| `site/portfolio/` | the projects list, and one folder per project |
| `site/contacts/`, `site/useful/` | contacts, command cheat sheet |
| `site/uk/` | the same pages in Ukrainian |
| `site/404.html`, `site/uk/404.html` | the not-found pages |
| `site/styles.css` | all styles; the design tokens (colours, fonts, type scale) are at the top |
| `site/theme.js`, `site/copy.js` | theme switch, copy buttons |
| `site/images/` | screenshots and the avatar |
| `site/_headers` | response headers on Cloudflare |
| `tests/site.test.js` | the checks that must pass before publishing |
| `wrangler.jsonc` | Cloudflare config |

## Editing

- **Two languages.** Every page exists in English (`/…`) and Ukrainian (`/uk/…`). Change both in the
  same commit, with a real translation.
- **Shared parts are copied.** The header, footer and phone menu are repeated in every page, the 404
  pages included. Change them everywhere at once with a script you do not commit, never in one file.
- **A fact can be on several pages.** A project appears on its own page, in the list and possibly on
  the home page, and the previous project links to it as "Next project". Search `site/` for the old
  text before you finish. Counts ("13 projects", "9+ years", "6 screens") are plain text too.
- **URLs** are absolute paths without a trailing slash or `index.html`: `/uk/portfolio/portaphone`. Do not
  change a published URL without a `301` line in `site/_redirects`.
- **New page:** copy the closest existing one in both languages, then update the title, description,
  canonical, `hreflang`, Open Graph tags, the language links and `sitemap.xml`.
- **New project:** a new page, plus its card in both lists, the filter counts, the totals and the
  "Next project" chain.
- **Search data:** titles up to 70 characters, descriptions 40 to 170. The home and project pages carry JSON-LD
  in `<head>`; keep it equal to the visible text.
- **Images:** WebP in `site/images/<project>/`, at most 300 KB, with an `alt` that says what the screen
  shows, or an empty one when the text beside it already names it. Screenshots have `-300` and `-480`
  copies for `srcset`. Images are cached
  for a week and fonts for a year, so give a changed file a new name.
- **Styles:** use the tokens (`var(--accent)`, `t-*` classes). Both themes must keep working. Mobile
  first; breakpoints are 451 px and 801 px, plus 601 px and 1001 px on the home page and for the CV button.
- Do not invent facts about Dmytro's experience, projects or numbers. Ask.

## Check locally before every pull request

```sh
npm ci
npm test         # must be green
npm run dev      # http://localhost:8787, served the way Cloudflare does
```

Then open every page you changed and look at it:

1. at 390 px and 1280 px wide: nothing overlaps or scrolls sideways;
2. in the light and the dark theme;
3. in English and Ukrainian, using the language switch;
4. with the browser console open: no errors, no 404s;
5. an address that does not exist shows the 404 page.

Say in the pull request what you checked. For a visual change, attach before and after screenshots.

## Tests

`npm test` needs only Node 22 and has no dependencies. It checks balanced markup, broken links and
missing files, both languages, `hreflang`, canonical and Open Graph tags, the same header and footer
everywhere, image size, and `sitemap.xml`.

Never delete, skip or loosen a test to get green: fix the page. When you add a new kind of rule or fix
a bug a test could have caught, add the test.

## Publishing

- Work in a branch and open a pull request. Never push to `master`.
- A merge to `master` publishes the site through Cloudflare, which runs `npm run deploy`: the tests
  first, then `wrangler deploy`. Red tests stop the publish.
- Do not run `npm run deploy` or `wrangler deploy` yourself unless Dmytro asks for it.
