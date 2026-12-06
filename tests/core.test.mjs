import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

import {
  escapeHtml as htmlEscapeHtml,
  sanitizeHtmlString,
  sanitizeImportedSave
} from '../js/core/Html.js';
import {
  ERAS_ATLAS,
  PROV_JP_MAP,
  applyFirstAffiliationRule,
  cleanLoreText,
  escapeHtml,
  formatHistoricalYear,
  getEraKeyByYear,
  getEraLabel,
  mapWithConcurrency
} from '../js/core/shared/HistoricalUtils.js';
import {
  ATLAS_DATA_VERSION,
  DATA_VERSION,
  fetchJsonSmart,
  fetchTextWithFallback,
  loadAffiliationRulesSafe,
  loadExternalScript,
  loadScenariosList,
  xhrGetText
} from '../js/atlas/AtlasLoader.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_BASE = 'https://japanslg2026.github.io/nippon_history/';
const readRepoFile = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

async function withMockBrowserGlobals(setupFn, fn) {
  const hadWindow = 'window' in globalThis;
  const hadDocument = 'document' in globalThis;
  const hadXhr = 'XMLHttpRequest' in globalThis;
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevXhr = globalThis.XMLHttpRequest;
  try {
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>');
    globalThis.window = dom.window;
    globalThis.document = dom.window.document;
    if (setupFn) await setupFn(dom);
    return await fn(dom);
  } finally {
    if (hadWindow) globalThis.window = prevWindow; else delete globalThis.window;
    if (hadDocument) globalThis.document = prevDocument; else delete globalThis.document;
    if (hadXhr) globalThis.XMLHttpRequest = prevXhr; else delete globalThis.XMLHttpRequest;
  }
}

/* ==================== js/core/Html.js ==================== */

test('Html.js: escapeHtml escapes all dangerous characters and handles nullish/numbers', () => {
  assert.equal(typeof htmlEscapeHtml, 'function');
  for (const fn of [htmlEscapeHtml, escapeHtml]) {
    assert.equal(fn(null), '');
    assert.equal(fn(undefined), '');
    assert.equal(fn(0), '0');
    assert.equal(fn(1560), '1560');
    assert.equal(
      fn(`& < > " '`),
      '&amp; &lt; &gt; &quot; &#39;'
    );
    assert.equal(
      fn('"><img src=x onerror=alert(1)>'),
      '&quot;&gt;&lt;img src=x onerror=alert(1)&gt;'
    );
  }
});

test('Html.js: sanitizeHtmlString neutralizes disallowed tags, event handlers, styles, and unsafe URLs', () => {
  assert.equal(sanitizeHtmlString(null), null);
  assert.equal(sanitizeHtmlString(42), 42);
  assert.equal(sanitizeHtmlString('織田信長'), '織田信長');
  assert.equal(sanitizeHtmlString('兵数 1 < 2'), '兵数 1 &lt; 2');

  const safeDecorated = sanitizeHtmlString('<span class="log"><b>信長</b>が<br>出陣</span>');
  assert.equal(safeDecorated, '<span class="log"><b>信長</b>が<br>出陣</span>');

  const disallowed = sanitizeHtmlString(
    '<script>alert(1)</script><img src=x onerror=alert(1)><svg onload=alert(1)><iframe src="https://evil.example"></iframe><a href="javascript:alert(1)">click</a>'
  );
  assert.ok(!disallowed.includes('<script'));
  assert.ok(!disallowed.includes('<img'));
  assert.ok(!disallowed.includes('<svg'));
  assert.ok(!disallowed.includes('<iframe'));
  assert.ok(!disallowed.includes('<a '));

  const dom = new JSDOM('<!doctype html><body><div id="host"></div></body>');
  const host = dom.window.document.getElementById('host');

  const strippedAttrs = sanitizeHtmlString(
    '<div onclick="alert(1)" onmouseover=alert(2) style="position:fixed;background:url(javascript:alert(3))" href="javascript:alert(4)" src="data:text/html,evil" srcdoc="evil" formaction="vbscript:msgbox(1)" xlink:href="javascript:alert(5)">本文</div>'
  );
  host.innerHTML = strippedAttrs + disallowed;
  assert.equal(host.querySelectorAll('script, img, svg, iframe, a').length, 0);
  const div = host.querySelector('div');
  assert.ok(div);
  assert.equal(div.textContent, '本文');
  for (const attr of ['onclick', 'onmouseover', 'style', 'href', 'src', 'srcdoc', 'formaction', 'xlink:href']) {
    assert.equal(div.hasAttribute(attr), false, `attribute ${attr} must be stripped`);
  }

  // Nested angle brackets inside an attribute also fail to inject scripts or srcdoc
  host.innerHTML = sanitizeHtmlString('<div srcdoc="<script>alert(1)</script>">安全</div>');
  assert.equal(host.querySelectorAll('script, [srcdoc]').length, 0);

  const slashAttr = sanitizeHtmlString('<span/onclick=alert(1)>警告</span>');
  host.innerHTML = slashAttr;
  const span = host.querySelector('span');
  assert.ok(span);
  assert.equal(span.hasAttribute('onclick'), false);

  const cssExpr = sanitizeHtmlString('<span title="expression(alert(1)) javascript:x vbscript:y data:text/html">ok</span>');
  assert.ok(!/javascript\s*:/i.test(cssExpr));
  assert.ok(!/vbscript\s*:/i.test(cssExpr));
  assert.ok(!/data\s*:/i.test(cssExpr));
  assert.ok(!/expression\s*\(/i.test(cssExpr));
});

test('Html.js: sanitizeImportedSave recursively sanitizes strings, keys, arrays and blocks prototype pollution', () => {
  const payload = JSON.parse(
    '{"__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"bad":2},"<script>x</script>":"<img src=x onerror=alert(1)>","list":["<b>ok</b>","<svg onload=alert(1)>"],"num":10}'
  );
  const clean = sanitizeImportedSave(payload);

  assert.equal(({}).polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(clean, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(clean, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(clean, 'prototype'), false);
  assert.equal(clean['&lt;script&gt;x&lt;/script&gt;'], '&lt;img src=x onerror=alert(1)&gt;');
  assert.deepEqual(clean.list, ['<b>ok</b>', '&lt;svg onload=alert(1)&gt;']);
  assert.equal(clean.num, 10);

  // Respects recursion depth guard (> 40) without throwing
  let deep = { leaf: '<script>x</script>' };
  for (let i = 0; i < 45; i++) deep = { child: deep };
  const deepRes = sanitizeImportedSave(deep);
  assert.ok(deepRes && typeof deepRes === 'object');
});

/* ==================== js/core/shared/HistoricalUtils.js ==================== */

test('HistoricalUtils.js: ERAS_ATLAS, getEraKeyByYear, and getEraLabel map historical years accurately', () => {
  assert.ok(Array.isArray(ERAS_ATLAS) && ERAS_ATLAS.length >= 10);
  assert.equal(getEraKeyByYear(-663), 'ancient');
  assert.equal(getEraKeyByYear(793), 'ancient');
  assert.equal(getEraKeyByYear(794), 'heian');
  assert.equal(getEraKeyByYear(1185), 'gempei');
  assert.equal(getEraKeyByYear(1221), 'kamakura');
  assert.equal(getEraKeyByYear(1336), 'muromachi');
  assert.equal(getEraKeyByYear(1560), 'sengoku');
  assert.equal(getEraKeyByYear(1600), 'azuchi');
  assert.equal(getEraKeyByYear(1702), 'edo');
  assert.equal(getEraKeyByYear(1868), 'bakumatsu');
  assert.equal(getEraKeyByYear(99999), 'sengoku'); // gendai is officerOnly
  assert.equal(getEraKeyByYear('invalid'), 'sengoku');

  assert.equal(getEraLabel('sengoku'), '戦国');
  assert.equal(getEraLabel('azuchi'), '安土桃山');
  assert.equal(getEraLabel('gendai'), '現代');
  assert.equal(getEraLabel('unknown_era'), '不詳');
});

test('HistoricalUtils.js: cleanLoreText replaces internal province IDs (longer keys first) and handles empty input', () => {
  assert.equal(cleanLoreText(''), '伝わる記録は少ない。');
  assert.equal(cleanLoreText(null), '伝わる記録は少ない。');
  assert.equal(PROV_JP_MAP.owari, '尾張北');
  assert.equal(
    cleanLoreText('owariからowari_southを経てshinano_kawanakajimaへ進軍'),
    '尾張北から尾張南を経て高井・水内へ進軍'
  );
  assert.equal(cleanLoreText('KAIとSURUGAを治めた'), '甲斐と駿河を治めた');
});

test('HistoricalUtils.js: formatHistoricalYear formats BCE, CE, zero, nullish, and non-numeric values', () => {
  assert.equal(formatHistoricalYear(null), '?');
  assert.equal(formatHistoricalYear(undefined), '?');
  assert.equal(formatHistoricalYear(''), '?');
  assert.equal(formatHistoricalYear(-663), '前663');
  assert.equal(formatHistoricalYear('-240'), '前240');
  assert.equal(formatHistoricalYear(0), '0');
  assert.equal(formatHistoricalYear(1560), '1560');
  assert.equal(formatHistoricalYear('不明'), '不明');
});

test('HistoricalUtils.js: applyFirstAffiliationRule handles playables head, year/scenario filters, placeInOwnedProv, and ronin', () => {
  const ownersSet = new Set(['oda', 'tokugawa']);

  // 1. Start playable head gets promoted to daimyo immediately
  const head = { id: 'o_nobunaga', clanId: 'oda', isDaimyo: false };
  const headApplied = applyFirstAffiliationRule(
    head,
    [],
    { id: '1560', playables: [{ id: 'oda', officerId: 'o_nobunaga' }] },
    1560,
    ownersSet
  );
  assert.equal(headApplied, true);
  assert.equal(head.isDaimyo, true);

  // 2. First matching rule applies with placeInOwnedProv & keepDaimyoIfSameClan
  const ret = { id: 'o_ieyasu', clanId: 'tokugawa', isDaimyo: true, assignedProvId: 'old_prov' };
  const rules = [
    { officerIds: ['o_ieyasu'], unlessOwner: 'tokugawa', setClanId: 'imagawa' }, // skipped via unlessOwner
    { officerIds: ['o_ieyasu'], fromYear: 1580, toYear: 1590, setClanId: 'toyotomi' }, // skipped via year
    {
      officerIds: ['o_ieyasu'],
      fromYear: 1560,
      toYear: 1575,
      requireOwners: ['tokugawa'],
      setClanId: 'tokugawa',
      setDaimyo: false,
      keepDaimyoIfSameClan: true,
      clearAssignment: true
    }
  ];
  const applied = applyFirstAffiliationRule(ret, rules, { id: '1570', playables: [] }, 1570, ownersSet);
  assert.equal(applied, true);
  assert.equal(ret.isDaimyo, true);
  assert.equal(ret.assignedProvId, null);

  // 3. placeInOwnedProv picks capital/owned province for non-daimyo
  const vassal = { id: 'o_sakakibara', clanId: 'imagawa', isDaimyo: true, defaultProv: 'suruga', assignedProvId: 'suruga' };
  const appliedVassal = applyFirstAffiliationRule(
    vassal,
    [{
      officerIds: ['o_sakakibara'],
      scenarioIds: ['1570'],
      setClanId: 'tokugawa',
      setDaimyo: false,
      placeInOwnedProv: 'totomi_hamamatsu'
    }],
    {
      id: '1570',
      playables: [],
      owners: { mikawa_okazaki: 'tokugawa', totomi_hamamatsu: 'tokugawa' },
      capitals: { tokugawa: 'mikawa_okazaki' }
    },
    1570,
    ownersSet
  );
  assert.equal(appliedVassal, true);
  assert.equal(vassal.isDaimyo, false);
  assert.equal(vassal.defaultProv, 'totomi_hamamatsu');
  assert.equal(vassal.assignedProvId, null);

  // 4. Setting clanId to ronin clears daimyo and assignedProvId
  const ronin = { id: 'o_ronin', clanId: 'oda', isDaimyo: true, assignedProvId: 'owari' };
  assert.equal(
    applyFirstAffiliationRule(ronin, [{ officerIds: ['o_ronin'], setClanId: 'ronin' }], { id: '1560' }, 1560, ownersSet),
    true
  );
  assert.equal(ronin.isDaimyo, false);
  assert.equal(ronin.assignedProvId, null);

  // 5. No match returns false
  assert.equal(
    applyFirstAffiliationRule({ id: 'o_other', clanId: 'oda' }, rules, { id: '1570' }, 1570, ownersSet),
    false
  );
});

test('HistoricalUtils.js: mapWithConcurrency preserves order and caps concurrent workers', async () => {
  assert.deepEqual(await mapWithConcurrency([], async (x) => x, 4), []);
  assert.deepEqual(await mapWithConcurrency(null, async (x) => x, 4), []);

  const items = [40, 10, 30, 5, 25, 15];
  let active = 0;
  let maxActive = 0;
  const out = await mapWithConcurrency(items, async (delay, idx) => {
    active++;
    maxActive = Math.max(maxActive, active);
    await new Promise((r) => setTimeout(r, delay));
    active--;
    return `${idx}:${delay}`;
  }, 2);

  assert.equal(maxActive, 2);
  assert.deepEqual(out, ['0:40', '1:10', '2:30', '3:5', '4:25', '5:15']);
});

/* ==================== js/atlas/AtlasLoader.js ==================== */

test('AtlasLoader.js: version constants and loadExternalScript fallback chain', async () => {
  assert.equal(typeof DATA_VERSION, 'string');
  assert.ok(DATA_VERSION.length > 0);
  assert.equal(ATLAS_DATA_VERSION, DATA_VERSION);

  await withMockBrowserGlobals(null, async (dom) => {
    const doc = dom.window.document;
    const origAppend = doc.head.appendChild.bind(doc.head);
    const attempted = [];
    doc.head.appendChild = (el) => {
      attempted.push(el.getAttribute('src'));
      queueMicrotask(() => {
        if (el.getAttribute('src') === 'good.js') el.onload();
        else el.onerror();
      });
      return origAppend(el);
    };

    assert.equal(await loadExternalScript(['missing.js', 'good.js', 'never.js']), true);
    assert.deepEqual(attempted, ['missing.js', 'good.js']);

    attempted.length = 0;
    assert.equal(await loadExternalScript(['bad1.js', 'bad2.js']), false);
    assert.deepEqual(attempted, ['bad1.js', 'bad2.js']);
  });
});

test('AtlasLoader.js: xhrGetText, fetchTextWithFallback, fetchJsonSmart, loadScenariosList, and loadAffiliationRulesSafe', async () => {
  await withMockBrowserGlobals((dom) => {
    const routes = new Map([
      ['data/ok.json', { status: 200, body: '{"hello":"world"}' }],
      ['fallback.json', { status: 0, body: '{"via":"fallback"}' }],
      [`data/scenarios/1560.json?v=${ATLAS_DATA_VERSION}`, { status: 200, body: '{"id":"1560"}' }],
      [`data/scenarios/a%2Fb.json?v=${ATLAS_DATA_VERSION}`, { status: 200, body: '{"id":"a/b"}' }],
      [`data/rules.json?v=${ATLAS_DATA_VERSION}`, { status: 200, body: '{"officerAffiliationRules":[{"id":"r1"}]}' }]
    ]);

    class MockXHR {
      open(method, url) { this.url = url; }
      send() {
        queueMicrotask(() => {
          const hit = routes.get(this.url);
          if (!hit) { this.status = 404; this.responseText = ''; this.onload?.(); return; }
          if (hit.networkError) { this.onerror?.(); return; }
          this.status = hit.status;
          this.responseText = hit.body;
          this.onload?.();
        });
      }
    }
    globalThis.XMLHttpRequest = MockXHR;

    dom.window.fetch = async (url) => {
      if (url === 'fetch-ok') return { ok: true, status: 200, text: async () => 'from-fetch' };
      if (url === 'data/ok.json') return { ok: false, status: 500, text: async () => '' };
      throw new Error('network error');
    };
  }, async (dom) => {
    const xhrText = await new Promise((resolve, reject) => xhrGetText('data/ok.json', resolve, reject));
    assert.equal(xhrText, '{"hello":"world"}');

    await assert.rejects(
      new Promise((resolve, reject) => xhrGetText('does-not-exist', resolve, reject)),
      /XHR status 404/
    );

    assert.equal(await fetchTextWithFallback('fetch-ok'), 'from-fetch');
    // Fetch fails with HTTP 500 -> falls back to XHR which returns 200
    assert.equal(await fetchTextWithFallback('data/ok.json'), '{"hello":"world"}');

    assert.deepEqual(await fetchJsonSmart('ok.json'), { hello: 'world' });
    assert.deepEqual(await fetchJsonSmart('fallback.json'), { via: 'fallback' });
    await assert.rejects(fetchJsonSmart('missing.json'), /missing\.json を読み込めませんでした/);

    const scenarios = await loadScenariosList([{ id: '1560' }, { id: 'a/b' }]);
    assert.deepEqual(scenarios, [{ id: '1560' }, { id: 'a/b' }]);
    assert.deepEqual(await loadScenariosList(null), []);

    const rules = await loadAffiliationRulesSafe();
    assert.deepEqual(rules, [{ id: 'r1' }]);
    assert.deepEqual(dom.window.RULES_DATA, { officerAffiliationRules: [{ id: 'r1' }] });

    // Missing rules file degrades gracefully to []
    const emptyRules = await loadAffiliationRulesSafe('nonexistent-version');
    assert.deepEqual(emptyRules, []);
  });
});

/* ==================== Sitemaps & robots.txt ==================== */

test('SEO files: robots.txt and sitemap.xml form a valid sitemapindex with zero missing local files', () => {
  const robots = readRepoFile('robots.txt');
  assert.match(robots, /^User-agent:\s*\*/m);
  assert.match(robots, /^Allow:\s*\//m);
  assert.match(robots, new RegExp(`^Sitemap:\\s*${SITE_BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}sitemap\\.xml`, 'm'));

  const indexXml = readRepoFile('sitemap.xml');
  assert.match(indexXml, /<sitemapindex\b[^>]*xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);
  assert.match(indexXml, /<\/sitemapindex>/);

  const indexLocs = [...indexXml.matchAll(/<sitemap>\s*<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(
    indexLocs.map((u) => u.replace(SITE_BASE, '')),
    ['sitemap-core.xml', 'sitemap-clan.xml', 'sitemap-province.xml', 'sitemap-person.xml']
  );

  for (const childRel of ['sitemap-core.xml', 'sitemap-clan.xml', 'sitemap-province.xml', 'sitemap-person.xml']) {
    assert.equal(existsSync(path.join(ROOT, childRel)), true, `${childRel} must exist`);
    const xml = readRepoFile(childRel);
    assert.match(xml, /<urlset\b/);
    assert.match(xml, /<\/urlset>/);

    const urlLocs = [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    assert.ok(urlLocs.length > 0, `${childRel} must contain URLs`);
    assert.equal(new Set(urlLocs).size, urlLocs.length, `${childRel} must not contain duplicate <loc> entries`);

    const allLocs = [...xml.matchAll(/<(?:image:)?loc>([^<]+)<\/(?:image:)?loc>/g)].map((m) => m[1]);
    const missing = [];
    for (const url of allLocs) {
      assert.equal(url.startsWith(SITE_BASE), true, `Unexpected base URL in ${childRel}: ${url}`);
      const rel = url.slice(SITE_BASE.length) || 'index.html';
      if (!existsSync(path.join(ROOT, rel))) missing.push(rel);
    }
    assert.deepEqual(missing, [], `Missing local files referenced in ${childRel}`);
  }
});

test('SEO files: sitemap-clan.xml and clan/ include ikoma.html, kuwayama.html, and yamamura.html', () => {
  const clanXml = readRepoFile('sitemap-clan.xml');
  for (const clanSlug of ['ikoma', 'kuwayama', 'yamamura']) {
    const rel = `clan/${clanSlug}.html`;
    assert.ok(clanXml.includes(`<loc>${SITE_BASE}${rel}</loc>`), `sitemap-clan.xml must include ${rel}`);
    assert.equal(existsSync(path.join(ROOT, rel)), true, `${rel} must exist locally`);
    const html = readRepoFile(rel);
    assert.match(html, /<!DOCTYPE html|<html\b/i);
  }
});
