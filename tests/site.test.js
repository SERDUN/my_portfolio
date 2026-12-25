// Checks of the static site, run before every publish. No dependencies:
// `npm test` works on a fresh clone.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const SITE = join(dirname(fileURLToPath(import.meta.url)), '..', 'site');
const ORIGIN = 'https://serdun.online';
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const ALLOWED = new Set(['.html', '.css', '.js', '.svg', '.webp', '.jpg', '.png', '.ico', '.woff2', '.txt', '.xml', '.pdf']);
const MAX_IMAGE_BYTES = 300 * 1024;

const files = readdirSync(SITE, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(SITE, join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
const read = (file) => readFileSync(join(SITE, file), 'utf8');

/** Tags of a document in order; comments, scripts and styles are blanked. */
function parse(html) {
  const source = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<(script|style)\b[^>]*>)[\s\S]*?(<\/\2>)/g, '$1$3');
  const tags = [];
  for (const [, close, name, raw, self] of source.matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g)) {
    const attrs = {};
    for (const [, key, double, single] of raw.matchAll(/([^\s=/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)) {
      attrs[key.toLowerCase()] = (double ?? single ?? '').replaceAll('&amp;', '&');
    }
    tags.push({ name: name.toLowerCase(), attrs, close: close === '/', self: self === '/' });
  }
  return tags;
}

const pages = files
  .filter((file) => file.endsWith('.html'))
  .map((file) => {
    const html = read(file);
    const tags = parse(html);
    const open = tags.filter((tag) => !tag.close);
    return {
      file,
      html,
      tags,
      url: '/' + file.replace(/\/?index\.html$/, ''),
      lang: file.startsWith('uk/') ? 'uk' : 'en',
      isError: file.endsWith('404.html'),
      all: (name, match = {}) =>
        open.filter((tag) => tag.name === name && Object.entries(match).every(([key, value]) => tag.attrs[key] === value)),
    };
  });
const content = pages.filter((page) => !page.isError);
const byUrl = new Map(content.map((page) => [page.url, page]));
const twinUrl = (page) => (page.lang === 'en' ? ('/uk' + page.url).replace(/\/$/, '') : page.url.slice(3) || '/');

/** Runs [check] on every page and reports all failures at once. */
function each(list, check) {
  const failures = [];
  for (const page of list) {
    try {
      check(page);
    } catch (error) {
      failures.push(`${page.file}: ${error.message}`);
    }
  }
  assert.equal(failures.length, 0, '\n' + failures.join('\n'));
}

function resolves(path) {
  const clean = decodeURI(path.split(/[?#]/)[0]);
  return byUrl.has(clean) || files.includes(clean.slice(1));
}

test('the site holds only static files', () => {
  const extra = files.filter((file) => file !== '_headers' && file !== '_redirects' && !ALLOWED.has(extname(file)));
  assert.deepEqual(extra, []);
  assert.ok(content.length > 0);
});

test('every page is a folder with index.html', () => {
  each(content, (page) => assert.match(page.file, /(^|\/)index\.html$/));
});

test('markup is balanced and ids are unique', () => {
  each(pages, (page) => {
    assert.match(page.html, /^<!DOCTYPE html>/i);
    const stack = [];
    for (const tag of page.tags) {
      if (tag.close) assert.equal(stack.pop(), tag.name, `unexpected </${tag.name}>`);
      else if (!VOID.has(tag.name) && !tag.self) stack.push(tag.name);
    }
    assert.deepEqual(stack, [], 'unclosed tags');
    const ids = page.tags.map((tag) => tag.attrs.id).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length, 'duplicate id');
  });
});

test('every page has its language, title, description, one h1 and a viewport', () => {
  each(pages, (page) => {
    assert.equal(page.all('html')[0]?.attrs.lang, page.lang, 'html lang');
    assert.ok(page.html.match(/<title>([^<]+)<\/title>/)?.[1].trim(), 'title');
    assert.ok(page.all('meta', { name: 'description' })[0]?.attrs.content.trim(), 'description');
    assert.equal(page.all('meta', { name: 'viewport' }).length, 1, 'viewport');
    assert.equal(page.all('h1').length, 1, 'h1 count');
  });
});

test('titles and descriptions are unique and fit a search result', () => {
  const title = (page) => page.html.match(/<title>([^<]+)/)[1].replaceAll('&amp;', '&');
  const description = (page) => page.all('meta', { name: 'description' })[0].attrs.content;
  for (const read of [title, description]) {
    const texts = content.map(read);
    assert.deepEqual(texts.filter((text, i) => texts.indexOf(text) !== i), []);
  }
  each(content, (page) => {
    assert.ok(title(page).length <= 70, `title has ${title(page).length} characters`);
    const length = description(page).length;
    assert.ok(length >= 40 && length <= 170, `description has ${length} characters`);
  });
});

test('home and project pages carry valid structured data', () => {
  each(content, (page) => {
    const blocks = [...page.html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(([, json]) => JSON.parse(json));
    const isHome = page.url === '/' || page.url === '/uk';
    const isProject = /\/portfolio\/./.test(page.url);
    assert.equal(blocks.length, isHome || isProject ? 1 : 0, 'JSON-LD blocks');
    if (isHome) assert.equal(blocks[0].mainEntity['@type'], 'Person');
    if (isProject) {
      const [work, crumbs] = blocks[0]['@graph'];
      assert.equal(work.url, ORIGIN + page.url);
      assert.equal(work.description, page.all('meta', { name: 'description' })[0].attrs.content);
      assert.equal(crumbs.itemListElement.at(-1).item, ORIGIN + page.url);
    }
  });
});

test('store buttons lead to the store they name', () => {
  each(pages, (page) => {
    for (const [, href, label] of page.html.matchAll(/<a [^>]*href="([^"]+)"[^>]*>\s*<span>(Google Play|App Store)<\/span>/g)) {
      const host = label === 'App Store' ? 'https://apps.apple.com/' : 'https://play.google.com/';
      assert.ok(href.startsWith(host), `${label} button opens ${href}`);
    }
  });
});

test('redirects lead from old addresses to existing pages', () => {
  for (const line of read('_redirects').split('\n').filter((text) => text && !text.startsWith('#'))) {
    const [from, to, status] = line.split(/\s+/);
    assert.equal(status, '301', line);
    assert.ok(byUrl.has(to) && !byUrl.has(from), line);
  }
});

test('every page exists in both languages and names its twin', () => {
  each(content, (page) => {
    const twin = twinUrl(page);
    assert.ok(byUrl.has(twin), `${twin} is missing`);
    const en = ORIGIN + (page.lang === 'en' ? page.url : twin);
    const uk = ORIGIN + (page.lang === 'uk' ? page.url : twin);
    const alternate = (hreflang) => page.all('link', { rel: 'alternate', hreflang })[0]?.attrs.href;
    assert.equal(alternate('en'), en, 'hreflang en');
    assert.equal(alternate('uk'), uk, 'hreflang uk');
    assert.equal(alternate('x-default'), en, 'hreflang x-default');
    assert.ok(page.all('a').some((link) => link.attrs.href === twin), 'no link to the other language');
  });
});

test('canonical and Open Graph tags are present and absolute', () => {
  each(content, (page) => {
    const property = (name) => page.all('meta', { property: name })[0]?.attrs.content;
    assert.equal(page.all('link', { rel: 'canonical' })[0]?.attrs.href, ORIGIN + page.url, 'canonical');
    assert.equal(property('og:url'), ORIGIN + page.url, 'og:url');
    assert.ok(property('og:title'), 'og:title');
    assert.ok(property('og:description'), 'og:description');
    const image = property('og:image') ?? '';
    assert.ok(image.startsWith(ORIGIN + '/') && resolves(image.slice(ORIGIN.length)), 'og:image');
  });
});

test('error pages exist in both languages and are not indexed', () => {
  const errors = pages.filter((page) => page.isError);
  assert.deepEqual(errors.map((page) => page.file).sort(), ['404.html', 'uk/404.html']);
  each(errors, (page) => assert.match(page.all('meta', { name: 'robots' })[0]?.attrs.content ?? '', /noindex/));
});

test('every internal link and file exists', () => {
  each(pages, (page) => {
    const ids = new Set(page.tags.map((tag) => tag.attrs.id).filter(Boolean));
    for (const { name, attrs } of page.tags) {
      const srcset = (attrs.srcset ?? '').split(',').map((part) => part.trim().split(/\s+/)[0]);
      for (const target of [attrs.href, attrs.src, attrs.poster, ...srcset].filter(Boolean)) {
        if (target.startsWith('#')) {
          assert.ok(ids.has(target.slice(1)), `no element for ${target}`);
        } else if (!/^(https:\/\/|mailto:|tel:|data:)/.test(target)) {
          assert.ok(target.startsWith('/') && !target.startsWith('//'), `<${name}> "${target}" must start with / or https://`);
          assert.ok(resolves(target), `<${name}> points to missing ${target}`);
        }
      }
    }
  });
});

test('files named in the stylesheets exist', () => {
  for (const file of files.filter((name) => name.endsWith('.css'))) {
    for (const [, url] of read(file).matchAll(/url\(\s*['"]?([^'")]+)/g)) {
      if (!url.startsWith('data:')) assert.ok(resolves(url), `${file} points to missing ${url}`);
    }
  }
});

test('scripts and images are served from the site itself', () => {
  each(pages, (page) => {
    for (const { attrs } of [...page.all('script'), ...page.all('img'), ...page.all('source')]) {
      for (const target of [attrs.src, attrs.srcset].filter(Boolean)) assert.doesNotMatch(target, /https?:/, 'external ' + target);
    }
  });
});

test('images have an alt attribute and a reasonable size', () => {
  each(pages, (page) => {
    for (const { attrs } of page.all('img')) assert.ok('alt' in attrs, `no alt on ${attrs.src}`);
  });
  const heavy = files.filter((file) => /\.(webp|jpg|png)$/.test(file) && statSync(join(SITE, file)).size > MAX_IMAGE_BYTES);
  assert.deepEqual(heavy, []);
});

test('links to a new tab carry rel=noopener', () => {
  each(pages, (page) => {
    for (const { attrs } of page.all('a', { target: '_blank' })) assert.match(attrs.rel ?? '', /noopener/, attrs.href);
  });
});

test('header, footer and menu link to the same places on every page of a language', () => {
  const shell = (page) => {
    const start = page.tags.findIndex((tag) => tag.name === 'main' && !tag.close);
    const end = page.tags.findIndex((tag) => tag.name === 'main' && tag.close);
    return [...page.tags.slice(0, start), ...page.tags.slice(end)]
      .filter((tag) => tag.name === 'a' && !tag.close && !tag.attrs.hreflang)
      .map((tag) => tag.attrs.href);
  };
  for (const lang of ['en', 'uk']) {
    const list = pages.filter((page) => page.lang === lang);
    each(list, (page) => assert.deepEqual(shell(page), shell(list[0]), `differs from ${list[0].file}`));
  }
});

test('every project page is linked from the projects page of its language', () => {
  each(content, (page) => {
    const parent = page.url.match(/^((?:\/uk)?\/portfolio)\/[^/]+$/)?.[1];
    if (parent) assert.ok(byUrl.get(parent).all('a').some((link) => link.attrs.href === page.url), `not linked from ${parent}`);
  });
});

test('sitemap.xml lists exactly the pages, robots.txt names it', () => {
  const listed = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url).sort();
  assert.deepEqual(listed, content.map((page) => ORIGIN + page.url).sort());
  assert.ok(read('robots.txt').includes(`Sitemap: ${ORIGIN}/sitemap.xml`));
});
