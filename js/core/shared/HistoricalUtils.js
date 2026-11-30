/**
 * @file js/core/shared/HistoricalUtils.js - ゲーム本編・名鑑・通史サイトで共有する純粋ユーティリティ
 */

export const ERAS_ATLAS = [
  { key: 'ancient',   label: '古代',       fullLabel: '古代・飛鳥', from: -9999, to: 793 },
  { key: 'heian',     label: '平安',       fullLabel: '平安',       from: 794,   to: 1179 },
  { key: 'gempei',    label: '源平',       fullLabel: '源平',       from: 1180,  to: 1191 },
  { key: 'kamakura',  label: '鎌倉',       fullLabel: '鎌倉',       from: 1192,  to: 1332 },
  { key: 'muromachi', label: '室町',       fullLabel: '室町',       from: 1333,  to: 1456 },
  { key: 'sengoku',   label: '戦国',       fullLabel: '戦国',       from: 1457,  to: 1572 },
  { key: 'azuchi',    label: '安土桃山',   fullLabel: '安土桃山',   from: 1573,  to: 1602 },
  { key: 'edo',       label: '江戸',       fullLabel: '江戸',       from: 1603,  to: 1852 },
  { key: 'bakumatsu', label: '幕末・明治', fullLabel: '幕末・明治', from: 1853,  to: 9999 },
  { key: 'gendai',    label: '現代',       fullLabel: '現代',       from: 99999, to: 99999, officerOnly: true }
];

export function getEraKeyByYear(year) {
  const y = Number(year);
  for (let i = 0; i < ERAS_ATLAS.length; i++) {
    if (!ERAS_ATLAS[i].officerOnly && y >= ERAS_ATLAS[i].from && y <= ERAS_ATLAS[i].to) return ERAS_ATLAS[i].key;
  }
  return 'sengoku';
}

export function getEraLabel(key) {
  for (let i = 0; i < ERAS_ATLAS.length; i++) {
    if (ERAS_ATLAS[i].key === key) return ERAS_ATLAS[i].label;
  }
  return '不詳';
}

export const PROV_JP_MAP = {
  'iwashiro': '岩代', 'iwashiro_sukagawa': '岩代', 'iwashiro_ishikawa': '岩代', 'rikuchu': '陸中', 'rikuchu_morioka': '陸中', 'rikuchu_kamiheii': '陸中', 'rikuchu_shimoheii': '陸中', 'rikuchu_hienuki': '陸中', 'rikuchu_waga': '陸中', 'rikuzen': '陸前', 'iwaki': '磐城', 'mutsu_nanbu': '陸奥',
  'ugo': '羽後', 'ugo_minato': '羽後', 'ugo_hinai': '羽後', 'ugo_yuri': '羽後', 'uzen': '羽前', 'uzen_mogami': '羽前', 'uzen_kitamurayama': '羽前', 'uzen_nishimurayama': '羽前', 'uzen_higashimurayama': '羽前', 'dewa': '出羽', 'echigo': '越後', 'echigo_murakami': '越後', 'echigo_kanbara': '越後', 'echigo_uonuma': '越後', 'ecchu': '越中', 'etchu_west': '西越中', 'etchu_east': '東越中',
  'noto': '能登', 'kaga': '加賀', 'echizen': '越前', 'echizen_ohno': '越前', 'sado': '佐渡', 'kai': '甲斐', 'kai_tsuru': '甲斐', 'shinano': '信濃',
  'shinano_kawanakajima': '高井・水内', 'shinano_sarashina_hanishina': '更級・埴科', 'shinano_ueda': '上田', 'shinano_chikuma_kiso': '筑摩・木曽谷', 'shinano_chikuma_azumi': '筑摩・安曇', 'shinano_kiso': '木曽谷', 'shinano_takato': '信濃高遠', 'shinano_iida': '信濃飯田', 'shinano_takato_iida': '高遠・飯田', 'hida': '飛騨', 'hida_takayama': '飛騨', 'hida_kiun': '飛騨', 'hida_kamioka': '飛騨', 'mino': '美濃', 'mino_gujo': '美濃郡上', 'mino_iwamura': '美濃', 'owari': '尾張北', 'owari_south': '尾張南',
  'mikawa_okazaki': '三河', 'mikawa_yoshida': '三河', 'totomi_hamamatsu': '遠江', 'totomi_kakegawa': '遠江', 'totomi_futamata_haibara': '遠江', 'totomi_joto': '遠江', 'suruga': '駿河', 'izu': '伊豆', 'sagami': '相模', 'sagami_miura': '相模', 'musashi': '武蔵', 'musashi_oshi': '武蔵', 'musashi_hachigata': '武蔵', 'musashi_iwatsuki': '武蔵', 'musashi_kawagoe': '武蔵', 'musashi_edo_tama': '武蔵', 'musashi_edo': '武蔵', 'musashi_tama': '武蔵',
  'kazusa': '上総', 'kazusa_isumi': '上総', 'kazusa_togane_naruto': '上総東金成東', 'shimousa': '下総', 'shimousa_koga': '下総古河', 'shimousa_yuhki': '下総', 'hitachi': '常陸', 'hitachi_ohta': '常陸', 'hitachi_mito': '常陸', 'hitachi_makabe': '常陸', 'hitachi_shimodate': '常陸', 'hitachi_shimotsuma': '常陸', 'hitachi_kashima': '常陸', 'shimotsuke': '下野', 'shimotsuke_kanitsuga': '下野', 'sano_oyama': '佐野・小山', 'shimotsuke_oyama': '佐野・小山', 'shimotsuke_sano': '佐野・小山', 'kozuke_takasaki': '高崎・箕輪', 'kozuke_agatsuma': '吾妻郡', 'kozuke_numata': '沼田', 'kozuke_maebashi': '厩橋', 'kozuke_nitta_kanayama': '新田・館林',
  'awa': '安房', 'omi_north': '北近江', 'omi_south': '南近江', 'yamashiro': '山城', 'yamato': '大和', 'yamato_koriyama': '大和', 'yamato_takatori': '大和', 'yamato_yoshino': '大和', 'yamato_higashiyamauchi': '大和',
  'kawachi': '河内北', 'kawachi_south': '河内南', 'izumi': '和泉', 'settsu': '摂津', 'settsu_shimakami': '摂津', 'settsu_osaka': '摂津', 'iga': '伊賀', 'ise': '伊勢', 'ise_suzuka': '伊勢', 'shima': '志摩',
  'kii': '紀伊', 'kii_saika_wakayama': '雑賀・和歌山', 'kii_kichu': '紀中', 'kii_kumano': '紀南・熊野',
  'tamba': '丹波', 'tamba_west': '丹波', 'tamba_east': '丹波', 'tango': '丹後', 'tajima': '但馬', 'inaba': '因幡', 'hoki_west': '西伯耆', 'hoki_east': '東伯耆', 'izumo': '出雲',
  'iwami': '石見', 'oki': '隠岐', 'harima_west': '西播磨', 'harima_east': '東播磨', 'mimasaka_west': '西美作', 'mimasaka_east': '東美作', 'bizen': '備前', 'bitchu_matsuyama': '備中', 'bitchu_takamatsu': '備中',
  'bingo': '備後', 'aki_hiroshima': '安芸', 'aki_koriyama': '安芸郡山', 'suo': '周防', 'nagato': '長門',
  'awa_shikoku': '阿波東', 'awa_shikoku_west': '阿波西', 'awa_shikoku_south': '阿波南', 'sanuki': '讃岐東', 'sanuki_west': '讃岐西', 'iyo_matsuyama': '伊予松山', 'iyo_nii': '新居・西条', 'tosa_kochi': '土佐長岡郡', 'tosa_aki': '土佐安芸', 'tosa_gun': '土佐郡', 'tosa_nakamura': '土佐中村',
  'tosa': '土佐', 'chikuzen_fukuoka': '筑前福岡', 'chikuzen_hakata': '筑前博多', 'chikuzen_munakata': '筑前宗像', 'chikuzen_kamashi': '筑前嘉麻', 'chikuzen_akizuki': '夜須郡秋月', 'chikugo_north': '筑後', 'chikugo_south': '筑後', 'buzen': '豊前', 'buzen_ogura': '豊前', 'buzen_nakatsu': '豊前', 'bungo_funai': '豊後府内', 'bungo_oka': '豊後岡', 'bungo_kitaamabe': '豊後北海部', 'bungo_minamiamabe': '豊後南海部', 'bungo_saiki_usuki': '佐伯・臼杵', 'hizen': '肥前', 'hizen_saga': '肥前', 'hizen_tsukushi': '肥前', 'hizen_karatsu': '肥前',
  'higo_kumamoto': '熊本・阿蘇', 'higo_aso': '熊本・阿蘇', 'higo_yatsushiro': '宇土・八代', 'higo_hitoyoshi': '肥後人吉', 'hyuga_nobeoka': '延岡', 'hyuga_takanabe': '高鍋', 'hyuga_sadowara': '佐土原', 'hyuga_obi': '飫肥',
  'osumi': '大隅', 'satsuma': '薩摩', 'tsushima': '対馬', 'ezo': '蝦夷', 'tsugaru': '津軽',
  'mutsu_tsugaru': '西津軽', 'mutsu_namioka': '東津軽', 'ryukyu': '琉球', 'wakasa': '若狭', 'awaji': '淡路'
};

const _PROV_KEYS_SORTED = Object.keys(PROV_JP_MAP).sort((a, b) => b.length - a.length);
const _PROV_RE = new RegExp('(?:prov_)?\\b(' + _PROV_KEYS_SORTED.join('|') + ')\\b', 'gi');

/**
 * 列伝中の内部領国ID（英字）を日本語国名へ置換
 * @param {*} lore
 * @returns {string}
 */
export function cleanLoreText(lore) {
  if (!lore) return '伝わる記録は少ない。';
  return String(lore).replace(_PROV_RE, (m, k) => PROV_JP_MAP[k.toLowerCase()] || m);
}

/**
 * 武将配属ルール（officerAffiliationRules）から最初に該当するルールを1件適用する
 */
export function applyFirstAffiliationRule(copy, rules, scen, year, ownersSet) {
  const isStartHead = (scen.playables || []).some((pl) => pl && pl.officerId === copy.id && pl.id === copy.clanId);
  if (isStartHead && ownersSet.has(copy.clanId)) { copy.isDaimyo = true; return true; }
  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i];
    if (!rule || !Array.isArray(rule.officerIds) || rule.officerIds.indexOf(copy.id) === -1) continue;
    if (rule.unlessOwner && ownersSet.has(rule.unlessOwner)) continue;
    const scenOk = Array.isArray(rule.scenarioIds) && rule.scenarioIds.some((id) => String(id) === String(scen.id));
    if (rule.fromYear != null || rule.toYear != null) {
      const inRange = (rule.fromYear == null || year >= rule.fromYear) && (rule.toYear == null || year <= rule.toYear);
      if (!inRange && !scenOk) continue;
    } else if (Array.isArray(rule.years) && rule.years.length) {
      if (rule.years.indexOf(year) === -1 && !scenOk) continue;
    } else if (Array.isArray(rule.scenarioIds) && rule.scenarioIds.length) {
      if (!scenOk) continue;
    }
    if (Array.isArray(rule.requireOwners) && rule.requireOwners.length && !rule.requireOwners.some((c) => ownersSet.has(c))) continue;
    const wasLordOfTarget = copy.clanId === rule.setClanId && !!copy.isDaimyo;
    copy.clanId = rule.setClanId;
    if (rule.setDaimyo === false && !wasLordOfTarget) copy.isDaimyo = false;
    if (rule.setDaimyo === true) copy.isDaimyo = true;
    if (rule.keepDaimyoIfSameClan && wasLordOfTarget) copy.isDaimyo = true;
    if (rule.setDefaultProv) copy.defaultProv = rule.setDefaultProv;
    if (rule.setAssignedProv) copy.assignedProvId = rule.setAssignedProv;
    if (rule.placeInOwnedProv && !copy.isDaimyo) {
      const owners = scen.owners || {};
      const owned = Object.keys(owners).filter((pid) => owners[pid] === rule.setClanId);
      const cap = (scen.capitals || {})[rule.setClanId];
      const pick = owned.indexOf(rule.placeInOwnedProv) !== -1 ? rule.placeInOwnedProv : (owned.indexOf(cap) !== -1 ? cap : owned[0]);
      if (pick) { copy.defaultProv = pick; copy.assignedProvId = null; }
    }
    if (rule.clearAssignment) copy.assignedProvId = null;
    if (copy.clanId === 'ronin') {
      copy.isDaimyo = false;
      copy.assignedProvId = null;
    }
    return true;
  }
  return false;
}

/**
 * HTMLエスケープ（XSS対策）
 * @param {*} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

/**
 * 西暦（負数は紀元前）を表示用文字列へ変換
 * @param {number|string|null|undefined} y
 * @returns {string}
 */
export function formatHistoricalYear(y) {
  if (y === null || y === undefined || y === '') return '?';
  const n = Number(y);
  if (!Number.isFinite(n)) return String(y);
  return n < 0 ? `前${Math.abs(n)}` : String(n);
}

/**
 * 同時接続数を制限して非同期タスクを並列実行する（75本同時fetchによる回線輻輳防止）
 * @template T, R
 * @param {T[]} items
 * @param {(item: T, index: number) => Promise<R>} worker
 * @param {number} [concurrency=6]
 * @returns {Promise<R[]>}
 */
export async function mapWithConcurrency(items, worker, concurrency = 6) {
  const list = Array.isArray(items) ? items : [];
  const results = new Array(list.length);
  const limit = Math.max(1, Math.min(concurrency, list.length || 1));
  let cursor = 0;

  async function runWorker() {
    while (true) {
      const idx = cursor++;
      if (idx >= list.length) break;
      results[idx] = await worker(list[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: limit }, runWorker));
  return results;
}
