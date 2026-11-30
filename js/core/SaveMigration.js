/**
 * @file js/core/SaveMigration.js - セーブデータの移行・参照修復
 *
 * セーブには「武将ID」「家ID」が入っている。データ更新（重複武将の統合・家の整理など）の後に
 * 旧セーブを読み込むと、存在しないIDの武将が黙って消えたり、存在しない家の領国が描画できなくなる。
 * ここで読み込み前に次の2種類を直す。
 *   1. 構造の移行   … セーブ形式(version)が古いものを現在の形式へ（段階的に1つずつ）
 *   2. 参照の修復   … 統合された武将ID(rules.json の officerIdAliases)への読み替え、存在しない家IDの救済
 *      ※ 2 は version に関係なく毎回行う（後からエイリアスが増えても古いセーブを救えるように）
 * ブラウザ・Node のどちらでも動くよう、画面や window には依存しない（必要な情報は引数で受け取る）。
 */

/** 現在のセーブ形式。形式を変えたら 1 上げ、MIGRATIONS に変換関数を足す */
export const CURRENT_SAVE_VERSION = 5;

const SENTINEL_CLANS = new Set(['ronin', 'independent', 'court']);

/**
 * version → 次の version への変換。キーは「変換前の version」。
 * v4 → v5: 形式自体は同じ（dataVersion / saveVersion を持つようになっただけ）。
 */
const MIGRATIONS = {
  4: (d) => d
};

/** 別名を最後まで辿る（A→B→C なら A は C）。循環しても止まる */
function resolveAlias(id, aliases) {
  let cur = id;
  for (let i = 0; i < 8 && aliases && Object.prototype.hasOwnProperty.call(aliases, cur) && aliases[cur] && aliases[cur] !== cur; i++) cur = aliases[cur];
  return cur;
}

/**
 * セーブデータを現在の形式に直す。元のオブジェクトは変更しない。
 * @param {object} data セーブデータ
 * @param {{aliases?:Object<string,string>, officerIds?:Set<string>, clanIds?:Set<string>}} ctx
 *   aliases: 武将IDの読み替え表 / officerIds: 現在存在する武将IDの集合 / clanIds: 現在存在する家IDの集合
 * @returns {{data:object, report:{fromVersion:number, toVersion:number, aliased:number, mergedDuplicates:number, droppedOfficers:string[], fixedClans:number, notes:string[]}}}
 */
export function migrateSaveData(data, ctx = {}) {
  const report = { fromVersion: 0, toVersion: CURRENT_SAVE_VERSION, aliased: 0, mergedDuplicates: 0, droppedOfficers: [], fixedClans: 0, notes: [] };
  if (!data || typeof data !== 'object') return { data, report };
  let d = { ...data };
  const v0 = Number(d.version);
  report.fromVersion = Number.isFinite(v0) ? v0 : 0;

  // 未来の形式（このコードより新しい）は触らない
  if (report.fromVersion > CURRENT_SAVE_VERSION) {
    report.notes.push(`セーブ形式 v${report.fromVersion} は、このバージョン(v${CURRENT_SAVE_VERSION})より新しいため、そのまま読み込みます`);
    report.toVersion = report.fromVersion;
    return { data: d, report };
  }

  // 1. 構造の移行（version が欠けた/不正な古いセーブは v4 相当として扱う）
  let v = report.fromVersion >= 4 ? report.fromVersion : 4;
  while (v < CURRENT_SAVE_VERSION) {
    const step = MIGRATIONS[v];
    d = step ? step(d) : d;
    v++;
  }

  // 2. 参照の修復
  const aliases = ctx.aliases || {};
  const officerIds = ctx.officerIds instanceof Set ? ctx.officerIds : null;
  const clanIds = ctx.clanIds instanceof Set ? ctx.clanIds : null;
  const mapId = (id) => {
    if (typeof id !== 'string') return id;
    const to = resolveAlias(id, aliases);
    if (to !== id) report.aliased++;
    return to;
  };

  if (Array.isArray(d.officersDelta)) {
    const seen = new Map();
    const out = [];
    for (const o of d.officersDelta) {
      if (!o || typeof o !== 'object') continue;
      const id = mapId(o.id);
      if (officerIds && !officerIds.has(id)) { report.droppedOfficers.push(String(o.id)); continue; }
      const nx = id === o.id ? o : { ...o, id };
      if (seen.has(id)) {
        // 統合の結果、同じ武将が2人になった場合は、生存・大名・家持ちの情報が濃い方を残す
        const prev = out[seen.get(id)];
        const score = (x) => (x.isDaimyo ? 4 : 0) + (x.hasBeenDaimyo ? 1 : 0) + (x.clanId && x.clanId !== 'ronin' ? 2 : 0) + (x.isDead ? 0 : 1);
        if (score(nx) > score(prev)) out[seen.get(id)] = nx;
        report.mergedDuplicates++;
        continue;
      }
      seen.set(id, out.length);
      out.push(nx);
    }
    d.officersDelta = out;
  }
  if (Array.isArray(d.provincesDelta)) {
    d.provincesDelta = d.provincesDelta.map((p) => {
      if (!p || typeof p !== 'object') return p;
      let q = p;
      for (const k of ['jodaiId', 'governorId']) {
        if (typeof q[k] === 'string') {
          const to = mapId(q[k]);
          if (to !== q[k] || (officerIds && !officerIds.has(to))) q = { ...q, [k]: (officerIds && !officerIds.has(to)) ? null : to };
        }
      }
      return q;
    });
  }
  if (Array.isArray(d.virtualDeadOfficerIds)) d.virtualDeadOfficerIds = [...new Set(d.virtualDeadOfficerIds.map(mapId))];

  // 存在しない家ID: 武将は浪人へ、領国は独立勢力へ（描画・AIが未定義の家を引いて壊れるのを防ぐ）
  if (clanIds) {
    const bad = (c) => c && !SENTINEL_CLANS.has(c) && !clanIds.has(c);
    if (Array.isArray(d.officersDelta)) {
      d.officersDelta = d.officersDelta.map((o) => (bad(o.clanId) ? (report.fixedClans++, { ...o, clanId: 'ronin', isDaimyo: false, assignedProvId: null }) : o));
    }
    if (Array.isArray(d.provincesDelta)) {
      d.provincesDelta = d.provincesDelta.map((p) => (bad(p.ownerId) ? (report.fixedClans++, { ...p, ownerId: 'independent' }) : p));
    }
    if (bad(d.playerClanId)) report.notes.push(`プレイヤー家 ${d.playerClanId} が現在のデータに存在しません`);
  }

  d.version = CURRENT_SAVE_VERSION;
  return { data: d, report };
}

/** 修復内容をプレイヤー向けの1行にまとめる（修復が無ければ null） */
export function describeMigration(report) {
  if (!report) return null;
  const parts = [];
  if (report.fromVersion && report.fromVersion < report.toVersion) parts.push(`セーブ形式 v${report.fromVersion}→v${report.toVersion}`);
  if (report.aliased) parts.push(`統合された武将 ${report.aliased}名を読み替え`);
  if (report.mergedDuplicates) parts.push(`重複 ${report.mergedDuplicates}名を整理`);
  if (report.droppedOfficers.length) parts.push(`現在のデータに無い武将 ${report.droppedOfficers.length}名を除外`);
  if (report.fixedClans) parts.push(`存在しない家の参照 ${report.fixedClans}件を修復`);
  const repaired = report.aliased || report.mergedDuplicates || report.droppedOfficers.length || report.fixedClans;
  return repaired ? `🔧【セーブ修復】${parts.join('、')}しました。` : null;
}
