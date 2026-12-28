import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const personId = 'https://chrisizworski.com/#person';
const homepage = 'https://chrisizworski.com/';
const profile = 'https://chrisizworski.com/chris-izworski/';
const htmlFiles = [];

function collectHtml(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) collectHtml(path);
    else if (entry.isFile() && entry.name.endsWith('.html')) htmlFiles.push(path);
  }
}
collectHtml('.');
assert.ok(htmlFiles.length > 0, 'expected prerendered HTML pages');

function walk(value, onObject) {
  if (Array.isArray(value)) {
    for (const item of value) walk(item, onObject);
  } else if (value && typeof value === 'object') {
    onObject(value);
    for (const item of Object.values(value)) walk(item, onObject);
  }
}
function normalized(url) {
  return new URL(url).href.replace(/\/$/, '');
}

for (const path of htmlFiles) {
  const html = readFileSync(path, 'utf8');
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
  assert.ok(canonical, `${path} must retain a canonical URL`);
  assert.equal(new URL(canonical).hostname, 'greatlakeslevels.org', `${path} canonical must stay on the production host`);
  assert.ok(html.includes(`<link rel="author" href="${profile}"`), `${path} must link author metadata to the canonical profile`);
  const body = html.split(/<\/head>/i)[1] ?? '';
  assert.match(body, /<a\b[^>]*href="https:\/\/chrisizworski\.com\/chris-izworski\/"[^>]*>[^<]*Chris Izworski<\/a>/i, `${path} must visibly credit the canonical profile in a body link`);

  if (path !== 'chris-izworski/index.html') {
    assert.match(body, /<a\b[^>]*href="\/chris-izworski\/?"/i, `${path} must retain a useful link to its local author biography`);
  }

  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  const schemas = blocks.map(([, contents]) => JSON.parse(contents));
  const definitions = [];
  const pageNodes = [];
  for (const schema of schemas) {
    walk(schema, object => {
      const types = Array.isArray(object['@type']) ? object['@type'] : [object['@type']];
      if (object['@id'] === personId && types.includes('Person')) definitions.push(object);
      if (types.some(type => ['WebPage', 'ProfilePage', 'Article', 'WebApplication'].includes(type))) pageNodes.push(object);
    });
  }
  assert.equal(definitions.length, 1, `${path} must define one canonical Person node`);
  assert.equal(definitions[0].name, 'Chris Izworski', `${path} canonical Person name must be complete`);
  assert.equal(definitions[0].url, homepage, `${path} canonical Person URL must be the homepage`);
  assert.ok(pageNodes.length > 0, `${path} must expose page-level structured data`);
  for (const node of pageNodes) {
    assert.equal(node.author?.['@id'], personId, `${path} page author must reference the canonical Person`);
    assert.equal(node.publisher?.['@id'], personId, `${path} page publisher must reference the canonical Person`);
  }

  const structuredUrls = [];
  for (const schema of schemas) {
    walk(schema, object => {
      const types = Array.isArray(object['@type']) ? object['@type'] : [object['@type']];
      if (types.some(type => ['WebPage', 'ProfilePage'].includes(type)) && typeof object.url === 'string') structuredUrls.push(object.url);
      if (types.includes('WebApplication') && typeof object.url === 'string') structuredUrls.push(object.url);
      if (types.includes('Article') && typeof object.mainEntityOfPage === 'string') structuredUrls.push(object.mainEntityOfPage);
    });
  }
  assert.ok(structuredUrls.length > 0, `${path} must expose a structured page URL`);
  assert.ok(structuredUrls.every(url => normalized(url) === normalized(canonical)), `${path} page-level structured URLs must match its canonical link`);
}
console.log(`Creator authority checks passed for ${htmlFiles.length} HTML pages.`);

// A profile photo must be visible, attributed to the right person and discoverable.
{
  const page = readFileSync('chris-izworski/index.html', 'utf8');
  const photo = 'https://chrisizworski.com/assets/portraits/chris-izworski.webp';
  const nodes = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap(match => JSON.parse(match[1])['@graph'] ?? []);
  assert.equal(nodes.find(n => n['@type'] === 'Person' && n['@id'] === 'https://chrisizworski.com/#person')?.image, photo);
  assert.ok(page.split('<body').at(-1).includes('<img src="' + photo + '" alt="Chris Izworski'));
  const map = readFileSync('sitemap.xml', 'utf8');
  const entry = map.split('<url>').find(s => s.includes('<loc>https://greatlakeslevels.org/chris-izworski</loc>'));
  assert.ok(entry?.split('</url>')[0].includes('<image:loc>' + photo + '</image:loc>'));
}

// Readers should be able to trace the bay photos and check both reference levels.
{
  const map = readFileSync('sitemap.xml', 'utf8');
  const author = readFileSync('chris-izworski/index.html', 'utf8');
  const guide = readFileSync('saginaw-bay/index.html', 'utf8');
  assert.ok(author.includes('https://www.saveourshoreline.org/board-of-directors'));
  assert.ok(author.includes('href="/saginaw-bay#photo-record"') && guide.includes('id="photo-record"'));
  assert.ok(guide.includes('href="/chris-izworski#same-gauge"') && author.includes('id="same-gauge"'));
  assert.match(guide, /Low water datum · 577\.5 ft/);
  assert.match(guide, /Ordinary high water mark · 580\.5 ft/);
  assert.ok(guide.includes('ordinary-high-water-mark-ohwm'));
  assert.ok(guide.includes('stationhome.html?id=9075035'));
  const photos = new Set();
  for (const [slug, html] of [['chris-izworski', author], ['saginaw-bay', guide]]) {
    const url = 'https://greatlakeslevels.org/' + slug;
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
    const lead = graph.find(node => node.url === url).primaryImageOfPage;
    const image = lead.contentUrl ? lead : graph.find(node => node['@id'] === lead['@id']);
    assert.equal(image.creator['@id'], personId);
    assert.ok(html.includes('href="' + image.url + '"'));
    const entry = map.split('<url>').find(s => s.includes('<loc>' + url + '</loc>'))?.split('</url>')[0];
    assert.ok(entry?.includes('<image:loc>' + image.contentUrl + '</image:loc>'), slug);
    assert.ok(entry.includes('<lastmod>' + graph.find(node => node.url === url).dateModified + '</lastmod>'), slug);
    for (const prefix of ['<img src="', 'property="og:image" content="', 'name="twitter:image" content="']) {
      assert.ok(html.includes(prefix + image.contentUrl + '"'), slug);
    }
    photos.add(image.contentUrl);
  }
  assert.equal(photos.size, 2);
}
