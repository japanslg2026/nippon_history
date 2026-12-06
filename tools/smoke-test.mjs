#!/usr/bin/env node
// 実ブラウザ(Chrome)でのスモークテスト。jsdom では拾えない「実際にページが開いて動くか」を確かめる。
// 使い方: npm i -D playwright-core sweetalert2@11 lucide@1.66.0 && node tools/smoke-test.mjs [--chrome=<chrome.exe のパス>] [--seasons=10] [--keep]
//   Chrome/Edge が入っていれば playwright-core だけで動く（ブラウザの追加ダウンロード不要）。
//   外部CDN(SweetAlert2/lucide)は node_modules の同等ファイルで代替するので、オフラインでも実行できる。
// 確認内容: ①ゲーム起動(開始モーダル) ②シナリオ切替 ③季節を進める ④保存→読込 ⑤保存JSONのインポート ⑥旧セーブの移行 ⑦index.html(日本通史)の起動 ⑧コンソールエラー無し
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').slice(k.length + 3) || d;
const SEASONS = +arg('seasons', 10);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
const srv = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = path.join(root, u === '/' ? 'index.html' : u);
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${srv.address().port}`;

const candidates = [arg('chrome', ''), process.env.CHROME_PATH, '/usr/bin/google-chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const exe = candidates.find(c => fs.existsSync(c));
if (!exe) { console.error('Chrome/Edge が見つかりません。--chrome=<パス> で指定してください'); process.exit(2); }
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });

const results = []; let failed = 0;
const step = async (name, fn) => {
  const t0 = Date.now();
  try { const info = await fn(); results.push(`✅ ${name}${info ? ' — ' + info : ''} (${Date.now() - t0}ms)`); }
  catch (e) { failed++; results.push(`❌ ${name} — ${String(e.message || e).split('\n')[0].slice(0, 300)}`); }
};
const newPage = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.errors = [];
  page.officerRequests = [];
  page.on('request', r => { if (r.url().startsWith(base) && /officers/.test(r.url())) page.officerRequests.push(r.url().replace(base, '')); });
  page.on('pageerror', e => page.errors.push('pageerror: ' + String(e.stack || e).split('\n').slice(0, 2).join(' | ')));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon|net::ERR/.test(m.text())) page.errors.push('console: ' + m.text().slice(0, 200)); });
  page.on('requestfailed', r => { if (r.url().startsWith(base) && !/\/assets\/(fonts|images)\//.test(r.url())) page.errors.push('requestfailed: ' + r.url().replace(base, '')); });
  page.on('response', r => { const rel = r.url().replace(base, ''); const missingBinary = /^\/(css\/)?assets\/(fonts|images)\//.test(rel) && !fs.existsSync(path.join(root, 'assets', 'fonts')); // 画像・フォルダごと無い作業コピーでは無視
    if (r.url().startsWith(base) && r.status() >= 400 && !/favicon/.test(r.url()) && !missingBinary) page.errors.push(`HTTP ${r.status()}: ${r.url().replace(base, '')}`); });
  const nm = (f) => path.join(root, 'node_modules', f);
  await ctx.route(/cdn\.jsdelivr\.net\/npm\/sweetalert2/, r => r.fulfill({ path: nm('sweetalert2/dist/sweetalert2.all.min.js'), contentType: 'text/javascript' }));
  await ctx.route(/unpkg\.com\/lucide/, r => r.fulfill({ path: nm('lucide/dist/umd/lucide.min.js'), contentType: 'text/javascript' }));
  await ctx.route(/googletagmanager|google-analytics|fonts\.(googleapis|gstatic)/, r => r.abort());
  return page;
};

const page = await newPage();
await step('① japan_slg.html が起動し、開始モーダルが出る', async () => {
  await page.goto(`${base}/japan_slg.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.game && document.getElementById('startModal') && !document.getElementById('startModal').classList.contains('hidden'), null, { timeout: 60000 });
  const n = await page.evaluate(() => (window.SCENARIOS_DATA || []).length);
  if (n < 50) throw new Error(`シナリオ一覧が少なすぎます(${n})`);
  return `シナリオ${n}件`;
});
await step('② シナリオを切り替える(1560→1582→1560)', async () => {
  const r = await page.evaluate(async () => {
    const out = [];
    for (const id of ['1582', '1560']) { await window.game.switchScenario(id); out.push(`${id}: ${window.game.provinces.length}国/${window.game.activeOfficers.length}将/${window.game.year}年`); }
    return out;
  });
  return r.join(' , ');
});
await step(`③ 観戦で${SEASONS}季ぶん進める`, async () => {
  const r = await page.evaluate(async (n) => {
    const g = window.game; g.playOpeningMovie = () => {}; g.startAutoPlay = () => { g.isAutoPlay = true; }; g.scheduleNextAutoSeason = () => {};
    g.startSpectatorMode(); g.stopAutoPlay?.('smoke'); g.isAutoPlay = true;
    const y0 = g.year, s0 = g.seasonIdx; let guard = 0;
    const pump = setInterval(() => { // 歴史イベント等のモーダルを自動で閉じる
      document.getElementById('openingMovieModal')?.classList.add('hidden');
      const m = [...document.querySelectorAll('.modal-overlay')].find(e => !e.classList.contains('hidden') && e.id !== 'startModal');
      if (m) { const b = m.querySelector('#eventModalAcceptBtn') || m.querySelector('button'); b ? b.click() : m.classList.add('hidden'); }
    }, 20);
    for (let i = 0; i < n && guard < n * 80; guard++) {
      const before = g.year * 10 + g.seasonIdx;
      g.tryAutoAcknowledgeDialogs?.(); g.executeAutoDaimyoGovernance?.(); await g.nextSeason();
      if (g.year * 10 + g.seasonIdx !== before) i++; else await new Promise(r => setTimeout(r, 60)); // 歴史イベント/仕官願いの返答待ち→モーダル自動処理を待つ
    }
    clearInterval(pump);
    return { from: `${y0}/${s0}`, to: `${g.year}/${g.seasonIdx}`, advanced: (g.year - y0) * 5 + g.seasonIdx - s0 };
  }, SEASONS);
  if (r.advanced < Math.min(SEASONS, 3)) throw new Error(`季節が進みません(${r.advanced}/${SEASONS}) ${r.from}→${r.to}`);
  return `${r.from} → ${r.to}`;
});
let saved;
await step('④ 保存データを作り、スロットへ保存→読込で盤面が一致する', async () => {
  const r = await page.evaluate(async () => {
    const g = window.game; const sig = () => JSON.stringify([g.year, g.seasonIdx, g.provinces.map(p => [p.id, p.ownerId, p.troops])]);
    const before = sig(); g.saveToSlot('slot1');
    const raw = localStorage.getItem('sengoku_save_slot_1');
    await g.switchScenario('1582'); // 別の状態へ
    const loaded = await g.loadFromSlot('slot1');
    if (!loaded.success) throw new Error(loaded.message);
    return { same: sig() === before, version: JSON.parse(raw).version, raw };
  });
  saved = r.raw;
  if (!r.same) throw new Error('読込後の盤面が保存時と一致しません');
  return `saveVersion=${r.version}`;
});
await step('⑤ 保存JSONをファイル読込(インポート)できる', async () => {
  fs.writeFileSync(path.join(root, '.smoke-save.json'), saved);
  try {
    await page.evaluate(() => { const g = window.game; g.openLoadDialog?.(); document.getElementById('openLoadDialogBtn')?.click(); });
    await page.setInputFiles('#importJsonFileInput', path.join(root, '.smoke-save.json'));
    await page.waitForTimeout(2500);
    const ok = await page.evaluate(() => window.game.provinces.length > 0 && window.game.activeOfficers.length > 0);
    if (!ok) throw new Error('インポート後に盤面が空です');
  } finally { fs.rmSync(path.join(root, '.smoke-save.json'), { force: true }); }
});
await step('⑥ 旧形式セーブ(統合前の武将ID・消えた家)を読み込んでも壊れない', async () => {
  const r = await page.evaluate(async (raw) => {
    const d = JSON.parse(raw); const al = window.OFFICER_ID_ALIASES || {}; const from = Object.keys(al)[0];
    d.version = 4; delete d.dataVersion;
    if (from && d.officersDelta?.length) d.officersDelta.push({ id: from, clanId: 'ronin' });
    d.officersDelta.push({ id: 'off_does_not_exist', clanId: 'no_such_clan' });
    d.provincesDelta[0].ownerId = 'no_such_clan';
    delete d._fullScenariosReady;
    await window.game.loadGameData(d);
    return { provs: window.game.provinces.length, bad: window.game.provinces.filter(p => p.ownerId === 'no_such_clan').length, ghost: window.game.activeOfficers.some(o => o.id === 'off_does_not_exist') };
  }, saved);
  if (r.bad || r.ghost) throw new Error(`不正な参照が残りました ${JSON.stringify(r)}`);
});
await step('1560年選択後にオールスターの記録を読み込んでも登場武将が一致する', async () => {
  return page.evaluate(async () => {
    const g = window.game;
    await g.switchScenario('allstar_feudal');
    const officerIds = () => g.activeOfficers.map(o => o.id).sort();
    const expected = officerIds();
    if (!expected.length) throw new Error('オールスターの武将がいません');
    const result = g.saveToSlot('slot2');
    if (!result.success) throw new Error('オールスターの保存に失敗しました');
    await g.switchScenario('1560');
    const loaded = await g.loadFromSlot('slot2');
    if (!loaded.success) throw new Error(loaded.message);
    const restored = officerIds();
    if (g.currentScenario?.id !== 'allstar_feudal' || JSON.stringify(restored) !== JSON.stringify(expected)) {
      throw new Error(`オールスター名簿が保存時と一致しません（保存前${expected.length}名、復元後${restored.length}名）`);
    }
    return `${restored.length}名のIDが一致`;
  });
});
await step('⑦ 武将名鑑・大名名鑑を開ける（officers_lite→遅延officers_lore読込→検索・詳細表示）', async () => {
  const hadLiteBefore = page.officerRequests.some(u => u.includes('officers_lite.json'));
  if (!hadLiteBefore) throw new Error(`起動時に officers_lite.json が読まれていません: ${JSON.stringify(page.officerRequests)}`);

  await page.evaluate(() => {
    window.Swal?.close?.();
    document.getElementById('openOfficerMeikanBtn').click();
  });
  await page.waitForSelector('.mk-overlay .mk-q');
  await page.waitForFunction(() => document.querySelectorAll('.mk-row').length > 0, null, { timeout: 20000 });
  const initialOfficerRows = await page.locator('.mk-row').count();

  await page.fill('.mk-q', '織田信長');
  await page.waitForFunction(() => /該当\s*1\s*名/.test(document.querySelector('.mk-count')?.textContent || ''), null, { timeout: 10000 });
  await page.locator('.mk-row').first().click();
  await page.waitForSelector('.mk-detail .mk-dcard');
  const loreLen = await page.evaluate(() => (document.querySelector('.mk-detail .mk-lore')?.textContent || '').trim().length);
  if (loreLen < 10) throw new Error(`武将列伝が空です (len=${loreLen})`);
  const hadLoreLazy = page.officerRequests.some(u => u.includes('officers_lore.json'));
  if (!hadLoreLazy) throw new Error(`名鑑オープン時に officers_lore.json が遅延取得されていません: ${JSON.stringify(page.officerRequests)}`);
  await page.evaluate(() => window.SengokuEncyclopedia.close());
  await page.waitForTimeout(200);

  await page.evaluate(() => document.getElementById('openClanMeikanBtn').click());
  await page.waitForFunction(() => document.querySelectorAll('.mk-row').length > 0, null, { timeout: 20000 });
  const clanRows = await page.locator('.mk-row').count();
  await page.evaluate(() => window.SengokuEncyclopedia.close());
  await page.waitForTimeout(200);

  return `武将一覧${initialOfficerRows}行→絞込1名(列伝${loreLen}字) / 大名一覧${clanRows}行 / lite+lore遅延読込確認`;
});
await step('⑧ japan_slg.html でコンソールエラー無し', async () => { if (page.errors.length) throw new Error(`${page.errors.length}件: ${[...new Set(page.errors)].slice(0, 4).join(' // ')}`); });

const p2 = await newPage();
try {
  await step('⑨ index.html(日本通史)が起動し、外部化したCSS/JSが読める', async () => {
    await p2.goto(`${base}/index.html`, { waitUntil: 'load' });
    await p2.waitForFunction(() => document.getElementById('loadingScreen')?.classList.contains('hidden'), null, { timeout: 30000 });
    await p2.waitForTimeout(1000);
    const info = await p2.evaluate(() => ({ sheets: [...document.styleSheets].length, h: document.body.scrollHeight, title: document.title }));
    if (p2.errors.length) throw new Error(`${p2.errors.length}件: ${[...new Set(p2.errors)].slice(0, 4).join(' // ')}`);
    if (info.h < 200) throw new Error('画面が空です');
    return `${info.title} / CSS${info.sheets}本`;
  });

  await step('⑩ index.html 名鑑検索・絞込・武将詳細モーダルが開け、エラー無し', async () => {
    await p2.click('#openOfficerMeikanBtn');
    await p2.waitForSelector('.mk-overlay .mk-q');
    await p2.waitForFunction(() => document.querySelectorAll('.mk-row').length > 0, null, { timeout: 30000 });
    const countBefore = await p2.locator('.mk-count').innerText();
    await p2.fill('.mk-q', '織田信長');
    await p2.waitForFunction(() => /該当\s*1\s*名/.test(document.querySelector('.mk-count')?.textContent || ''), null, { timeout: 10000 });
    const countAfter = await p2.locator('.mk-count').innerText();
    await p2.locator('.mk-row').first().click();
    await p2.waitForSelector('.mk-detail .mk-dcard');
    const detail = await p2.evaluate(() => ({
      name: (document.querySelector('.mk-detail .mk-dname')?.textContent || '').trim(),
      lore: (document.querySelector('.mk-detail .mk-lore')?.textContent || '').trim()
    }));
    if (!detail.name.includes('織田信長') || detail.lore.length < 10) {
      throw new Error(`名鑑詳細の描画が不完全です: ${JSON.stringify(detail)}`);
    }
    await p2.locator('.mk-overlay .mk-close').click();
    await p2.waitForFunction(() => !document.querySelector('.mk-overlay'));

    await p2.click('#officerListModalBtn');
    await p2.waitForSelector('#officerListModal:not(.hidden) [data-row-off]');
    await p2.locator('#officerListModal [data-row-off]').first().click();
    await p2.waitForSelector('#officerBioModal:not(.hidden) #officerBioBody');
    const bioLen = await p2.evaluate(() => (document.getElementById('officerBioBody')?.textContent || '').trim().length);
    if (bioLen < 10) throw new Error(`武将列伝モーダルが空です (len=${bioLen})`);
    await p2.locator('#officerBioModal .modal-close-btn').click();
    if (p2.errors.length) throw new Error(`${p2.errors.length}件: ${[...new Set(p2.errors)].slice(0, 4).join(' // ')}`);
    return `${countBefore} → ${countAfter} / 列伝モーダル${bioLen}字`;
  });
} finally {
  await p2.context().close();
}

await step('⑪ モバイル表示(390x844)で japan_slg.html / index.html の主要UIが描画されエラー無し', async () => {
  const summaries = [];
  for (const target of ['japan_slg.html', 'index.html']) {
    const mp = await newPage();
    await mp.setViewportSize({ width: 390, height: 844 });
    try {
      await mp.goto(`${base}/${target}`, { waitUntil: 'load' });
      if (target === 'japan_slg.html') {
        await mp.waitForFunction(() => window.game && document.getElementById('startModal') && !document.getElementById('startModal').classList.contains('hidden'), null, { timeout: 60000 });
        await mp.locator('#openingSkipBtn').click();
        await mp.locator('#startModal.sl-active #gameOverview').waitFor({ state: 'visible' });
        const ui = await mp.evaluate(() => {
          const vis = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
          return {
            innerWidth: window.innerWidth,
            docScrollWidth: document.documentElement.scrollWidth,
            bodyScrollWidth: document.body.scrollWidth,
            hasModal: vis('#startModal'),
            hasMobileShell: vis('.sl-root.sl-m') && vis('[role="tab"].sl-step') && vis('#gameOverview')
          };
        });
        if (!ui.hasModal || !ui.hasMobileShell) throw new Error(`japan_slg.html モバイル主要UIが非表示: ${JSON.stringify(ui)}`);
        if (ui.docScrollWidth > ui.innerWidth) throw new Error(`japan_slg.html 横幅超過: docScrollWidth=${ui.docScrollWidth} > ${ui.innerWidth}`);
        summaries.push(`slg(doc=${ui.docScrollWidth}/body=${ui.bodyScrollWidth})`);
      } else {
        await mp.waitForFunction(() => document.getElementById('loadingScreen')?.classList.contains('hidden'), null, { timeout: 30000 });
        await mp.locator('#atlasMapSvg').waitFor({ state: 'visible' });
        const ui = await mp.evaluate(() => {
          const vis = (sel) => { const el = document.querySelector(sel); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
          return {
            innerWidth: window.innerWidth,
            docScrollWidth: document.documentElement.scrollWidth,
            bodyScrollWidth: document.body.scrollWidth,
            hasHeader: vis('.top-header'),
            hasMap: vis('#atlasMapSvg'),
            hasTimeline: vis('#eraFilterBar'),
            hasMeikanBtn: vis('#openCombinedMeikanBtn') || vis('#openOfficerMeikanBtn')
          };
        });
        if (!ui.hasHeader || !ui.hasMap || !ui.hasTimeline || !ui.hasMeikanBtn) {
          throw new Error(`index.html モバイル主要UIが非表示: ${JSON.stringify(ui)}`);
        }
        if (ui.docScrollWidth > ui.innerWidth) throw new Error(`index.html 横幅超過: docScrollWidth=${ui.docScrollWidth} > ${ui.innerWidth}`);
        summaries.push(`index(doc=${ui.docScrollWidth}/body=${ui.bodyScrollWidth})`);
      }
      if (mp.errors.length) throw new Error(`${target} エラー${mp.errors.length}件: ${[...new Set(mp.errors)].slice(0, 4).join(' // ')}`);
    } finally {
      await mp.context().close();
    }
  }
  return summaries.join(' , ');
});

await step('⑫ 関ヶ原の記事からPC・スマホで同じ年代のプレイを開始できる', async () => {
  await Promise.all([390, 1400].map(async width => {
    const entry = await newPage();
    await entry.setViewportSize({ width, height: 900 });
    try {
      await entry.goto(`${base}/scenario/1600.html`);
      await entry.getByRole('link', { name: /1600年.*で遊ぶ/ }).click();
      await entry.waitForFunction(() => String(window.game?.currentScenarioId) === '1600');
      await entry.locator('#openingSkipBtn').click();
      await entry.locator('#startModal.sl-active #gameOverview').waitFor({ state: 'visible' });
      if (width < 768) {
        await entry.locator('.scenario-btn[data-scen-id="1600"]').click();
        await entry.getByRole('button', { name: '大名選択に進む' }).click();
        const chosen = entry.locator('.sl-root[data-step="2"] .daimyo-card.selected .daimyo-name-text');
        await chosen.waitFor({ state: 'visible' });
        const leader = (await chosen.innerText()).trim();
        await entry.getByRole('tab', { name: '① シナリオ' }).click();
        await entry.getByRole('button', { name: `${leader}で③勢力図へ` }).click();
        await entry.locator('.sl-root[data-step="3"] .sl-map').waitFor({ state: 'visible' });
        await entry.getByRole('button', { name: `${leader}で出陣` }).click();
      } else {
        await entry.locator('#slStartBtn').click();
      }
      await entry.waitForFunction(() => document.getElementById('startModal').classList.contains('hidden') &&
        window.dataLayer.some(e => e[1] === 'scenario_game_start' && e[2]?.entry_scenario_id === '1600' &&
          e[2]?.scenario_id === '1600' && e[2]?.play_mode === 'player'));
    } finally {
      await entry.context().close();
    }
  }));
});

await browser.close(); srv.close();
console.log(results.join('\n'));
console.log(failed ? `\n失敗 ${failed}件` : '\n全て成功');
process.exit(failed ? 1 : 0);
