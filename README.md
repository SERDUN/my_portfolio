# my_portfolio

Personal portfolio of Dmytro Serdun: https://serdun.online/

A plain static site in English and Ukrainian. Everything in `site/` is served as it is: no framework,
no build, no server. The rules for changing it are in [AGENTS.md](AGENTS.md).

## Run and check

```sh
npm ci
npm test         # links, both languages, meta tags, markup
npm run dev      # http://localhost:8787
```

## Publish

Cloudflare Workers serves `site/` as static assets (`wrangler.jsonc`). The repository is connected in
the Cloudflare dashboard (Workers & Pages, Create, Import a repository) with these settings:

| Setting | Value |
|---|---|
| Production branch | `master` |
| Build command | empty |
| Deploy command | `npm run deploy` |

Every merge to `master` runs the tests and then publishes. The domain is attached in the Worker's
settings, under Domains & Routes; its DNS has to be on Cloudflare.

The site used to be a Flutter app, with a Jaspr version and a content API. That code is in the history
up to commit `e748c4d`.
