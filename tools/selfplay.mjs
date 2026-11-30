#!/usr/bin/env node
// AI自己対戦テスト（観戦モードをヘッドレスで回し、バランス崩れ・例外・停止を検出する）
//   node tools/selfplay.mjs                         … 1560年・3本・seed 1〜3・各30年で実行
//   node tools/selfplay.mjs --scenario 1582 --runs 10 --years 80 --seed 100
//   node tools/selfplay.mjs --out report.json       … 結果JSONを保存
// 前提: プロジェクト直下で `npm i -D jsdom`（初回のみ）。同じ seed なら同じ展開になる（乱数: js/core/Rng.js）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (!args.includes('--child')) {
  // ---------- 親: 子プロセスを seed ごとに起動して集計 ----------
  const scenario = opt('scenario', '1560'), runs = +opt('runs', 3), years = +opt('years', 30), seed0 = +opt('seed', 1);
  const timeoutSec = +opt('timeout', 300);
  const results = [];
  for (let i = 0; i < runs; i++) {
    const seed = seed0 + i;
    const t0 = Date.now();
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--child', '--scenario', scenario, '--years', years, '--seed', seed],
      { encoding: 'utf8', timeout: timeoutSec * 1000, maxBuffer: 1 << 28, cwd: root });
    let res;
    try { res = JSON.parse(r.stdout.split('\n').filter(l => l.startsWith('@@RESULT@@')).pop().slice(10)); }
    catch { res = { seed, status: r.error ? 'TIMEOUT/CRASH' : 'NO_RESULT', error: (r.stderr || String(r.error || '')).slice(-600) }; }
    res.seed = seed; res.sec = +((Date.now() - t0) / 1000).toFixed(1);
    results.push(res);
    console.log(`seed ${seed}: ${res.status} ${res.sec}s ` + (res.final ? `${res.final.year}年 残${res.final.clans}家 首位=${res.final.top}(${res.final.topProvs}/${res.final.total}国) 例外${res.errorCount ?? 0} fp=${res.fingerprint}` : res.error || ''));
  }
  const ok = results.filter(r => r.final);
  const winners = {};
  ok.forEach(r => { winners[r.final.top] = (winners[r.final.top] || 0) + 1; });
  const unified = ok.filter(r => r.status === 'UNIFIED');
  const errs = {};
  results.forEach(r => (r.errors || []).forEach(e => { errs[e.msg] = (errs[e.msg] || 0) + e.n; }));
  const summary = {
    scenario, runs, years,
    completed: ok.length, unified: unified.length,
    avgUnifyYear: unified.length ? Math.round(unified.reduce((a, r) => a + r.final.year, 0) / unified.length) : null,
    avgClansLeft: ok.length ? +(ok.reduce((a, r) => a + r.final.clans, 0) / ok.length).toFixed(1) : null,
    topClanCounts: winners,
    stalled: results.filter(r => r.status === 'STALLED').length,
    crashed: results.filter(r => !r.final).length,
    topErrors: Object.entries(errs).sort((a, b) => b[1] - a[1]).slice(0, 10)
  };
  console.log('\n=== 集計 ===\n' + JSON.stringify(summary, null, 2));
  const out = opt('out', null);
  if (out) fs.writeFileSync(out, JSON.stringify({ summary, results }, null, 2));
  process.exit(summary.crashed || summary.stalled ? 1 : 0);
} else {
  // ---------- 子: 1回分の対戦 ----------
  const { JSDOM } = await import('jsdom');
  const scenario = opt('scenario', '1560'), years = +opt('years', 60), seed = +opt('seed', 1);
  const html = fs.readFileSync(path.join(root, 'japan_slg.html'), 'utf8').replace(/^﻿/, '');
  const dom = new JSDOM(html, { url: 'http://localhost/japan_slg.html', pretendToBeVisual: true, runScripts: 'outside-only' });
  const W = dom.window;
  // jsdom の window を globalThis へ写し、window === globalThis にする（コードが window.X と素の X を混在使用しているため）
  for (const k of Object.getOwnPropertyNames(W)) {
    if (k in globalThis || ['window', 'self', 'top', 'parent', 'globalThis', 'frames'].includes(k)) continue;
    try { const v = W[k]; Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: typeof v === 'function' && !/^[A-Z]/.test(k) ? v.bind(W) : v }); } catch {}
  }
  for (const k of ['Event', 'CustomEvent', 'EventTarget', 'KeyboardEvent', 'MouseEvent', 'MessageEvent', 'ErrorEvent']) if (W[k]) globalThis[k] = W[k];
  for (const k of ['CanvasRenderingContext2D', 'Path2D', 'OffscreenCanvas', 'ImageData']) globalThis[k] ||= class {};
  globalThis.window = globalThis; globalThis.self = globalThis; globalThis.top = globalThis; globalThis.parent = globalThis;
  for (const k of ['document', 'localStorage', 'sessionStorage', 'location', 'history']) Object.defineProperty(globalThis, k, { configurable: true, value: W[k] });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: W.navigator });
  globalThis.addEventListener = W.addEventListener.bind(W); globalThis.removeEventListener = W.removeEventListener.bind(W); globalThis.dispatchEvent = W.dispatchEvent.bind(W);
  globalThis.requestAnimationFrame = (f) => setTimeout(() => f(Date.now()), 0); globalThis.cancelAnimationFrame = (i) => clearTimeout(i);
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  globalThis.ResizeObserver = globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  const noop = () => {};
  const deep = () => new Proxy(function () {}, { get: (_, p) => (p === 'then' ? undefined : p === Symbol.toPrimitive ? () => 0 : deep()), apply: () => deep(), construct: () => deep(), set: () => true });
  globalThis.lucide = { createIcons: noop };
  globalThis.Swal = new Proxy({}, { get: (_, p) => (p === 'fire' ? async () => ({ isConfirmed: true }) : noop) });
  globalThis.sengokuMusic = deep(); globalThis.SengokuMusicEngine = class { constructor() { return deep(); } };
  globalThis.Audio = class { play() { return Promise.resolve(); } pause() {} addEventListener() {} };
  globalThis.AudioContext = globalThis.webkitAudioContext = class { constructor() { return deep(); } };
  W.HTMLCanvasElement.prototype.getContext = () => deep();
  for (const proto of [W.SVGElement?.prototype, W.Element.prototype]) if (proto) {
    proto.getBBox ||= () => ({ x: 0, y: 0, width: 10, height: 10 });
    proto.getTotalLength ||= () => 10; proto.getPointAtLength ||= () => ({ x: 0, y: 0 });
    proto.scrollIntoView ||= noop; proto.animate ||= () => ({ finished: Promise.resolve(), cancel: noop, onfinish: null });
  }
  W.HTMLElement.prototype.focus ||= noop;
  globalThis.fetch = async (url) => {
    const p = path.join(root, String(url).split('?')[0]);
    if (!fs.existsSync(p)) return { ok: false, status: 404, json: async () => { throw new Error('404'); }, text: async () => '' };
    const buf = fs.readFileSync(p, 'utf8').replace(/^﻿/, '');
    return { ok: true, status: 200, json: async () => JSON.parse(buf), text: async () => buf };
  };
  // 例外・警告の収集
  const errMap = new Map();
  const rec = (kind, a) => { const m = `${kind}: ${String(a[0] instanceof Error ? a[0].stack?.split('\n').slice(0, 2).join(' | ') : a.map(String).join(' ')).slice(0, 200)}`; errMap.set(m, (errMap.get(m) || 0) + 1); };
  const origErr = console.error, origWarn = console.warn;
  console.error = (...a) => rec('error', a); console.warn = (...a) => rec('warn', a); console.log = noop; console.info = noop; console.debug = noop;
  process.on('unhandledRejection', (e) => rec('unhandledRejection', [e]));
  const out = (obj) => process.stdout.write('@@RESULT@@' + JSON.stringify(obj) + '\n');

  try {
    const { GameRng } = await import(pathToFileURL(path.join(root, 'js/core/Rng.js')).href);
    GameRng.seed(seed);
    await import(pathToFileURL(path.join(root, 'js/app.js')).href);
    // app.js は Rng.js を ?v= 付きで読むため別モジュールとして再評価され、globalThis.GameRng が未シードの物に差し替わる。必ず読込後に globalThis 側をシードする
    globalThis.GameRng.seed(seed);
    for (let i = 0; i < 200 && !globalThis.game; i++) await new Promise(r => setTimeout(r, 50));
    const g = globalThis.game;
    if (!g) throw new Error('game が生成されませんでした');
    g.playOpeningMovie = noop;
    await g.switchScenario(scenario);
    g.startAutoPlay = () => { g.isAutoPlay = true; }; g.scheduleNextAutoSeason = noop; // 実時間タイマーでの自動進行は使わず、こちらで1季ずつ進める
    g.startSpectatorMode();
    // 観戦モードが始める実時間タイマーの自動進行は止め、こちらで1季ずつ進める
    if (g.autoPlayTimer) clearTimeout(g.autoPlayTimer);
    g.stopAutoPlay?.('selfplay'); g.isAutoPlay = true;
    // 歴史イベント等のモーダルは人間の代わりに自動で「承諾」する（待ち続けて季節が進まなくなるのを防ぐ）
    const modalSeen = {};
    const autoClick = setInterval(() => {
      const om = document.getElementById('openingMovieModal'); if (om) om.classList.add('hidden');
      const m = [...document.querySelectorAll('.modal-overlay')].find(e => !e.classList.contains('hidden') && e.id !== 'startModal' && e.id !== 'openingMovieModal');
      if (!m) return;
      modalSeen[m.id] = (modalSeen[m.id] || 0) + 1;
      if (m.id === 'victoryModal' || m.id === 'defeatModal') { m.classList.add('hidden'); return; }
      const b = m.querySelector('#eventModalAcceptBtn') || m.querySelector('button');
      if (b) b.click(); else m.classList.add('hidden');
    }, 5);
    const snap = () => {
      const owners = {};
      for (const p of g.provinces) if (p.ownerId && p.ownerId !== 'independent' && p.ownerId !== 'court') owners[p.ownerId] = (owners[p.ownerId] || 0) + 1;
      const ranked = Object.entries(owners).sort((a, b) => b[1] - a[1]);
      return { year: g.year, clans: ranked.length, top: ranked[0]?.[0], topProvs: ranked[0]?.[1] ?? 0, total: g.provinces.length };
    };
    const startYear = g.year; let steps = 0, stall = 0, lastSig = '', status = 'LIMIT';
    const timeline = [], blockers = {};
    while (g.year - startYear < years && steps < +opt('maxsteps', years * 6)) {
      const blocker = g.inBattle ? 'inBattle' : g._seasonProcessing ? 'seasonProcessing' : (g.hasPendingRoninRequests?.() ? 'pendingRoninRequests' : (g.isHistoricalEventBusy?.() ? 'historicalEventBusy:' + [g._historyQueueRunning && 'queueRunning', g._historyEventDone && 'eventDone', g._historyCheckPending && 'checkPending', g.pendingHistoryQueue?.length && 'queued', g.isEventChoiceOpen?.() && 'choiceOpen'].filter(Boolean).join('+') : null));
      if (blocker) blockers[blocker] = (blockers[blocker] || 0) + 1;
      g.tryAutoAcknowledgeDialogs?.();
      g.executeAutoDaimyoGovernance?.();
      await g.nextSeason();
      await new Promise(r => setTimeout(r, blocker ? 15 : 0)); // タイマー(自動承諾)に処理を渡す
      steps++;
      const s = snap();
      if (steps % 10 === 0) timeline.push(s);
      const sig = JSON.stringify([g.year, g.seasonIdx, s.top, s.topProvs, s.clans]);
      if (sig === lastSig) { if (++stall >= 40) { status = 'STALLED'; break; } } else stall = 0;
      lastSig = sig;
      if (s.topProvs >= s.total || s.clans <= 1) { status = 'UNIFIED'; break; }
    }
    clearInterval(autoClick);
    let stallInfo = null;
    if (status === 'STALLED') {
      stallInfo = {
        visibleModals: [...document.querySelectorAll('.modal-overlay')].filter(e => !e.classList.contains('hidden')).map(e => e.id),
        honnouji: (() => { const h = document.getElementById('honnoujiSuccessorModal'); return h ? { display: h.style.display, computed: getComputedStyle(h).display } : null; })(),
        currentEvent: g._historyCurrentItem?.ev?.id ?? null, queueLen: g.pendingHistoryQueue?.length ?? 0
      };
    }
    const errors = [...errMap].map(([msg, n]) => ({ msg, n })).sort((a, b) => b.n - a.n).slice(0, 15);
    const { createHash } = await import('node:crypto');
    const fingerprint = createHash('md5').update(JSON.stringify(g.provinces.map(p => [p.id, p.ownerId, p.troops, p.gold, p.rice]))).digest('hex').slice(0, 12);
    out({ status, fingerprint, final: snap(), steps, timeline, blockers, modalSeen, stallInfo, errorCount: [...errMap.values()].reduce((a, b) => a + b, 0), errors });
  } catch (e) {
    out({ status: 'CRASH', error: String(e.stack || e).slice(0, 800), errors: [...errMap].map(([msg, n]) => ({ msg, n })).slice(0, 15) });
  }
  process.exit(0);
}
