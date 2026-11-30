/**
 * @file js/ui/UIManagerShared.js - UIManager の各機能ファイルが共有する補助関数・遅延参照（分割前の UIManager.js 冒頭部分）
 */
export var getClanAbility = (clanId) => (typeof window !== 'undefined' && typeof window.getClanAbility === 'function')
  ? window.getClanAbility(clanId)
  : ((typeof window !== 'undefined' && window.CLAN_ABILITIES?.[clanId]) || { politics: 60, military: 60, stratagem: 55, personality: 'balanced' });

export function _createArrayProxy(getter) {
  return new Proxy([], {
    get(target, prop, receiver) {
      const arr = getter();
      if (prop === 'length') return arr.length;
      if (prop === Symbol.iterator) return arr[Symbol.iterator].bind(arr);
      const val = Reflect.get(arr, prop, receiver);
      return typeof val === 'function' ? val.bind(arr) : val;
    },
    has(target, prop) { return Reflect.has(getter(), prop); },
    ownKeys(target) { return Reflect.ownKeys(getter()); },
    getOwnPropertyDescriptor(target, prop) { return Object.getOwnPropertyDescriptor(getter(), prop); }
  });
}
export function _createObjectProxy(getter) {
  return new Proxy({}, {
    get(target, prop, receiver) {
      const obj = getter();
      const val = Reflect.get(obj, prop, receiver);
      return typeof val === 'function' ? val.bind(obj) : val;
    },
    has(target, prop) { return Reflect.has(getter(), prop); },
    ownKeys(target) { return Reflect.ownKeys(getter()); },
    getOwnPropertyDescriptor(target, prop) { return Object.getOwnPropertyDescriptor(getter(), prop); }
  });
}

export var SCENARIOS = _createArrayProxy(() => (typeof window !== 'undefined' && ((window.SCENARIOS_DATA?.length ? window.SCENARIOS_DATA : window.SCENARIOS) || [])) || []);
export var CLAN_MASTER = _createObjectProxy(() => (typeof window !== 'undefined' && (window.CLAN_MASTER_DATA || window.CLAN_MASTER || {})) || {});
export var DAIMYOS = (typeof window !== 'undefined' && window.DAIMYOS) || [];
export var DAIMYO_EPILOGUES = (typeof window !== 'undefined' && window.DAIMYO_EPILOGUES) || {};
export var triggerCelebrationConfetti = (typeof window !== 'undefined' && window.triggerCelebrationConfetti) || (() => {});
export var formatHistoricalYear = (y) => (typeof window !== 'undefined' && typeof window.formatHistoricalYear === 'function')
  ? window.formatHistoricalYear(y)
  : (Number(y) < 0 ? `前${Math.abs(Number(y))}` : String(y ?? ''));
