/**
 * @file js/atlas/AtlasLoader.js - 通史ビューア向けデータ取得・スクリプトローダー
 */

import { mapWithConcurrency } from '../core/shared/HistoricalUtils.js?v=hcbd6e6f6af';

export const DATA_VERSION = 'hcbd6e6f6af';
export const ATLAS_DATA_VERSION = DATA_VERSION;

export function loadExternalScript(paths) {
  return new Promise((resolve) => {
    let idx = 0;
    function next() {
      if (idx >= paths.length) { resolve(false); return; }
      const s = document.createElement('script');
      s.src = paths[idx++];
      s.onload = () => resolve(true);
      s.onerror = next;
      document.head.appendChild(s);
    }
    next();
  });
}

export function xhrGetText(url, resolve, reject) {
  try {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.onload = () => {
      if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.responseText)) {
        resolve(xhr.responseText);
      } else {
        reject(new Error(`XHR status ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error('XHR error'));
    xhr.send();
  } catch (e) {
    reject(e);
  }
}

export function fetchTextWithFallback(url) {
  return new Promise((resolve, reject) => {
    if (typeof window.fetch === 'function') {
      window.fetch(url)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.text();
        })
        .then(resolve)
        .catch(() => xhrGetText(url, resolve, reject));
    } else {
      xhrGetText(url, resolve, reject);
    }
  });
}

export async function fetchJsonSmart(filename) {
  const candidates = [`data/${filename}`, filename, `./data/${filename}`, `./${filename}`];
  for (let i = 0; i < candidates.length; i++) {
    try {
      const txt = await fetchTextWithFallback(candidates[i]);
      if (txt) return JSON.parse(txt);
    } catch (_) {}
  }
  throw new Error(`${filename} を読み込めませんでした`);
}

export async function loadScenariosList(list, version = ATLAS_DATA_VERSION) {
  const arr = Array.isArray(list) ? list : [];
  return await mapWithConcurrency(
    arr,
    (m) => fetchJsonSmart(`scenarios/${encodeURIComponent(m.id)}.json?v=${version}`),
    6
  );
}

export async function loadAffiliationRulesSafe(version = ATLAS_DATA_VERSION) {
  try {
    const r = await fetchJsonSmart(`rules.json?v=${version}`);
    window.RULES_DATA = r || {};
    return (r && Array.isArray(r.officerAffiliationRules)) ? r.officerAffiliationRules : [];
  } catch (_) {
    return [];
  }
}
