import {
  escapeHtml as esc,
  formatHistoricalYear as fmtYear,
  ERAS_ATLAS as ERAS,
  getEraKeyByYear,
  getEraLabel,
  PROV_JP_MAP,
  cleanLoreText,
  applyFirstAffiliationRule
} from './core/shared/HistoricalUtils.js?v=ha39774457a';
import {
  loadExternalScript,
  fetchTextWithFallback,
  xhrGetText,
  fetchJsonSmart,
  loadScenariosList as loadRemainingScenariosSmart,
  loadAffiliationRulesSafe
} from './atlas/AtlasLoader.js?v=ha39774457a';
import { exportAtlasMapAsImage } from './atlas/AtlasExport.js?v=ha39774457a';

    (function () {
      'use strict';

      function debounce(fn, ms) {
        var t;
        return function () {
          var args = arguments;
          clearTimeout(t);
          t = setTimeout(function () { fn.apply(null, args); }, ms);
        };
      }

      // ==================== 地方および領国・城の北から順並び替え用定義 ====================
      var REGION_NORTH_ORDER = {
        '北海道': 1,
        '東北': 2,
        '関東': 3,
        '中部': 4,
        '近畿': 5,
        '中国': 6,
        '四国': 7,
        '九州': 8
      };

      // 国の並びは地図データの mapNo（北海道から琉球まで北→南の連番）で決める。
      // 値が大きいほど北（従来の北緯と同じ向き）になるよう 1000 - mapNo を返す。
      function getProvNorthLat(pid) {
        if (!pid) return 0;
        if (typeof State !== 'undefined' && State.provById) {
          var p = State.provById.get(pid);
          if (p && p.mapNo != null && isFinite(Number(p.mapNo))) return 1000 - Number(p.mapNo);
        }
        return 0;
      }

      // ==================== アプリケーション状態 ====================
      var State = {
        scenarios: [],
        filteredScenarios: [],      // 時代フィルタ適用後のスライダー対象シナリオ配列
        provinces: [],
        provById: new Map(),
        clans: {},
        clanAbilities: {},
        clanCapitals: {},
        officers: [],
        officerById: new Map(),
        governorsByScen: {},
        pinnedGovernors: {},
        castleChanges: {},
        affiliationRules: [],

        currentFilteredIdx: 0,      // filteredScenarios 内の現在インデックス
        currentScenario: null,
        selectedProvId: null,       // 初期状態およびリセット時は未選択（null）
        selectedClanId: null,       // 自分で国をクリックした時のみ設定
        highlightedClanId: null,
        eraFilter: 'all',
        showLabels: false,          // 国名表示は初期で非表示
        playTimer: null,

        computedProvs: new Map(),
        computedClans: new Map(),
        borderElements: [],
        coastElements: [],
        activeOfficers: [],
        officerAppearMap: new Map(),
        officersLoaded: false,
        scenariosFullLoaded: false
      };
      window.State = State;

      var bgOfficersPromise = Promise.resolve();
      var bgScenariosPromise = Promise.resolve();
      var bgAllReadyPromise = Promise.resolve();

      // 初期表示した年代のデータを再利用し、残りを同時6件までで読み込む（AtlasLoader.js 共有）
      async function loadRemainingScenarios(list) {
        var results = new Array(list.length);
        var stubs = [];
        for (var i = 0; i < list.length; i++) {
          if (list[i] && list[i]._isStub) stubs.push({ idx: i, item: list[i] });
          else results[i] = list[i];
        }
        if (stubs.length) {
          var loaded = await loadRemainingScenariosSmart(stubs.map(function (s) { return s.item; }));
          for (var j = 0; j < stubs.length; j++) {
            results[stubs[j].idx] = loaded[j];
          }
        }
        return results;
      }

      function filterAndSortScenarios(scenariosRaw) {
        return (scenariosRaw || [])
          .filter(function (s) { return s && !/^allstar/i.test(String(s.id)) && !/オールスター/.test(String(s.name || '')); })
          .sort(function (a, b) { return Number(a.year) - Number(b.year); });
      }

      function renderPanelsPreservingExpanded(pEntry) {
        var dBox = document.getElementById('mapDaimyoBox');
        var wasDaimyoExp = !!(dBox && dBox.classList.contains('is-expanded'));
        var expEl = document.getElementById('castleExpandedContent');
        var wasCastleExp = !!(expEl && expEl.classList.contains('is-expanded'));
        var dTitle = document.getElementById('atlasDrawerTitle');
        if (dTitle && pEntry) {
          var yr = State.currentScenario ? State.currentScenario.year : 1560;
          var fName = pEntry.ownerId ? getClanFamilyName(pEntry.ownerId, yr) : '空白地';
          dTitle.textContent = '🏯 ' + pEntry.name + '（' + pEntry.castle + '）— ' + fName;
        }
        renderPanels(pEntry);
        if (wasDaimyoExp && dBox) {
          dBox.classList.add('is-expanded');
          var dBtn = dBox.querySelector('.daimyo-more-btn');
          if (dBtn) dBtn.setAttribute('aria-expanded', 'true');
        }
        if (wasCastleExp) {
          var newExp = document.getElementById('castleExpandedContent');
          var loreBtn = document.getElementById('btnToggleCastleLore');
          if (newExp) newExp.classList.add('is-expanded');
          if (loreBtn) {
            loreBtn.setAttribute('aria-expanded', 'true');
            var icon = loreBtn.querySelector('.lore-toggle-icon');
            if (icon) icon.textContent = '▲';
          }
        }
      }

      async function initAllData() {
        var statusEl = document.getElementById('loadingStatusText');
        try {
          await loadExternalScript(['assets/kamons.js?v=ha39774457a', 'assets/kamons.js', 'kamons.js', './assets/kamons.js', './kamons.js']);
          if (typeof window.loadKamonSymbols === 'function') {
            window.loadKamonSymbols();
          }
          await loadExternalScript(['js/kamonOverrides.js?v=ha39774457a']);

          var urlParams = new URLSearchParams(window.location.search);
          var initialScenId = urlParams.get('scenario');
          var initialProvId = urlParams.get('prov') || urlParams.get('province');
          var initialOfficerId = urlParams.get('officer');
          statusEl.textContent = '選択した年代のシナリオと全国地図を読み込み中…';
          var scenarioData = fetchJsonSmart('scenarios_meta.json?v=ha39774457a').then(async function (meta) {
            var historical = filterAndSortScenarios(meta);
            var selected = historical.find(function (s) { return String(s.id) === initialScenId; })
              || historical.find(function (s) { return String(s.id) === '1560'; });
            if (!selected) throw new Error('初期シナリオが見つかりません');
            var full = await fetchJsonSmart('scenarios/' + encodeURIComponent(selected.id) + '.json?v=ha39774457a');
            return meta.map(function (s) {
              return String(s.id) === String(selected.id) ? full : Object.assign({}, s, { _isStub: true });
            });
          });
          var phase1 = await Promise.all([
            scenarioData,
            fetchJsonSmart('provinces.json?v=ha39774457a'),
            fetchJsonSmart('clans.json?v=ha39774457a'),
            fetchJsonSmart('map_borders.json?v=ha39774457a').catch(function () { return window.MAP_BORDERS_DATA || null; })
          ]);
          var scenariosMerged = phase1[0], provincesRaw = phase1[1], clansData = phase1[2];
          if (phase1[3]) window.MAP_BORDERS_DATA = phase1[3];
          State.scenariosFullLoaded = false;
          window.SCENARIOS_DATA = scenariosMerged || [];
          window.PROVINCES_DATA = provincesRaw || [];
          window.OFFICERS_MASTER = [];
          window.CLAN_MASTER_DATA = clansData?.clans || clansData || {};
          window.CLAN_ABILITIES = clansData?.abilities || {};
          window.CLAN_CAPITAL_PROVINCES = clansData?.capitals || {};
          window.SCENARIO_HISTORICAL_GOVERNORS = {};

          State.scenarios = filterAndSortScenarios(scenariosMerged);
          State.filteredScenarios = State.scenarios.slice();

          State.provinces = provincesRaw || [];
          State.provById = new Map(State.provinces.map(function (p) { return [p.id, p]; }));

          State.clans = clansData?.clans || clansData || {};
          State.clanAbilities = clansData?.abilities || {};
          State.clanCapitals = clansData?.capitals || {};

          State.officers = [];
          State.officerById = new Map();
          State.governorsByScen = {};
          State.pinnedGovernors = {};
          State.castleChanges = {};
          State.affiliationRules = [];
          State.officersLoaded = false;

          buildSvgMap();
          initTimelineUI();
          initTopMenuModals();

          State.currentFilteredIdx = State.filteredScenarios.findIndex(function (s) { return !s._isStub; });
          selectScenarioByFilteredIndex(State.currentFilteredIdx, { explicitProvId: initialProvId });

          document.getElementById('loadingScreen').classList.add('hidden');

          // Phase 2: 残りの武将データ・全シナリオデータをバックグラウンドで読み込み
          var resolveBgOfficers, resolveBgScenarios;
          bgOfficersPromise = new Promise(function (res) { resolveBgOfficers = res; });
          bgScenariosPromise = new Promise(function (res) { resolveBgScenarios = res; });
          bgAllReadyPromise = Promise.all([bgOfficersPromise, bgScenariosPromise]).then(function () {
            buildGlobalAppearIndex();
            DB = null;
          });

          setTimeout(function () {
            Promise.all([
              fetchJsonSmart('officers.json?v=ha39774457a'),
              fetchJsonSmart('governors.json?v=ha39774457a').catch(function () { return {}; }),
              fetchJsonSmart('events.json?v=ha39774457a').catch(function () { return {}; }),
              loadAffiliationRulesSafe()
            ]).then(function (bgRes) {
              var officersRaw = bgRes[0];
              var govData = bgRes[1];
              var eventsData = bgRes[2];
              var rulesData = bgRes[3];

              window.OFFICERS_MASTER = officersRaw || [];
              window.SCENARIO_HISTORICAL_GOVERNORS = govData?.governors || govData || {};

              State.officers = officersRaw || [];
              State.officerById = new Map(State.officers.map(function (o) { return [o.id, o]; }));
              State.governorsByScen = govData?.governors || govData || {};
              State.pinnedGovernors = govData?.pinnedGovernors || {};
              State.castleChanges = eventsData?.castleChanges || {};
              State.affiliationRules = rulesData || [];
              State.officersLoaded = true;

              if (State.currentScenario && !State.currentScenario._isStub) {
                computeScenarioState(State.currentScenario);
                if (State.selectedProvId && State.computedProvs.has(State.selectedProvId)) {
                  renderPanelsPreservingExpanded(State.computedProvs.get(State.selectedProvId));
                }
              }
            }).catch(function (err) {
              console.error('Background officers load failed:', err);
              State.officersLoaded = true;
            }).then(function () {
              resolveBgOfficers();
            });

            loadRemainingScenarios(scenariosMerged).then(function (scenariosRaw) {
              window.SCENARIOS_DATA = scenariosRaw || [];
              var fullList = filterAndSortScenarios(scenariosRaw);
              var fullById = new Map(fullList.map(function (s) { return [String(s.id), s]; }));

              State.scenarios = fullList;
              State.filteredScenarios = State.filteredScenarios.map(function (s) {
                return fullById.get(String(s.id)) || s;
              });
              State.scenariosFullLoaded = true;

              if (State.currentScenario) {
                var fullCurrent = fullById.get(String(State.currentScenario.id));
                var needsRefresh = !!(fullCurrent && (State.currentScenario._isStub || (function () {
                  try { return JSON.stringify(fullCurrent) !== JSON.stringify(State.currentScenario); } catch (_) { return true; }
                })()));
                if (fullCurrent) State.currentScenario = fullCurrent;
                if (needsRefresh) {
                  computeScenarioState(fullCurrent);
                  if (State.selectedProvId && State.computedProvs.has(State.selectedProvId)) {
                    var selEntry = State.computedProvs.get(State.selectedProvId);
                    State.selectedClanId = selEntry.ownerId || null;
                    State.highlightedClanId = selEntry.ownerId || null;
                    refreshMapVisuals();
                    renderPanelsPreservingExpanded(selEntry);
                  } else {
                    refreshMapVisuals();
                  }
                }
              }
            }).catch(function (err) {
              console.error('Background scenarios load failed:', err);
              State.scenariosFullLoaded = true;
            }).then(function () {
              resolveBgScenarios();
            });
          }, 0);
          if (initialOfficerId) openOfficerBioModal(initialOfficerId).catch(console.error);
        } catch (err) {
          console.error(err);
          statusEl.innerHTML = '<span style="color:#ff8787;">データ読込エラー: ' + esc(err.message) + '</span>';
        }
      }

      // ==================== 武将の時代別拠点・登場インデックス ====================
      function officerProvAtYear(o, year) {
        var fiefs = o && Array.isArray(o.fiefs) ? o.fiefs.filter(function (f) { return f && f.province; }) : [];
        if (!fiefs.length || year == null) return o ? o.defaultProv : null;
        var hit = fiefs.find(function (f) { return (f.from == null || year >= f.from) && (f.to == null || year <= f.to); });
        if (hit) return hit.province;
        var firstFrom = Math.min.apply(null, fiefs.map(function (f) { return f.from == null ? -Infinity : f.from; }));
        if (year < firstFrom) return o.originProv || o.defaultProv || null;
        var last = fiefs.slice().sort(function (a, b) { return (b.to ?? Infinity) - (a.to ?? Infinity); })[0];
        return last ? last.province : (o.defaultProv || null);
      }
      window.officerProvAtYear = officerProvAtYear;

      function buildGlobalAppearIndex() {
        State.officerAppearMap.clear();
        for (var i = 0; i < State.scenarios.length; i++) {
          var sc = State.scenarios[i];
          var aff = sc.officerAffiliations || {};
          var oids = Object.keys(aff);
          for (var j = 0; j < oids.length; j++) {
            var oid = oids[j];
            var a = aff[oid];
            var m = State.officerById.get(oid);
            if (!m) continue;
            var clanId = typeof a === 'string' ? a : a.clanId;
            var provId = (typeof a === 'object' && (a.assignedProvId || a.defaultProv)) || officerProvAtYear(m, Number(sc.year)) || m.defaultProv;
            var isDaimyo = typeof a === 'object' ? !!a.isDaimyo : false;
            if (!State.officerAppearMap.has(oid)) State.officerAppearMap.set(oid, []);
            State.officerAppearMap.get(oid).push({
              scen: sc,
              clanId: clanId || m.clanId,
              provId: provId || '',
              isDaimyo: isDaimyo
            });
          }
        }
      }

      // 武将列伝・人物詳細用の所属家決定ヘルパー（現在選択シナリオの所属家／浪人は最初の所属家）
      function getOfficerDisplayClanForBio(officerId) {
        var master = State.officerById.get(officerId);
        if (!master) return null;

        var activeOff = (State.activeOfficers || []).find(function (o) { return o.id === officerId; });
        if (activeOff && activeOff.clanId && activeOff.clanId !== 'ronin' && activeOff.clanId !== 'null') {
          return activeOff.clanId;
        }

        var appears = State.officerAppearMap.get(officerId) || [];
        for (var i = 0; i < appears.length; i++) {
          var cid = appears[i].clanId;
          if (cid && cid !== 'ronin' && cid !== 'null') {
            return cid;
          }
        }

        if (master.clanId && master.clanId !== 'ronin' && master.clanId !== 'null') {
          return master.clanId;
        }

        return 'ronin';
      }

      // ==================== シナリオ状態計算エンジン ====================
      function computeScenarioState(scen) {
        State.computedProvs.clear();
        State.computedClans.clear();
        State.activeOfficers = [];
        if (!scen) return;

        var year = Number(scen.year);
        var isAncientScenario = [-663, 97, 240].indexOf(year) !== -1;
        var owners = scen.owners || {};
        var scenCastles = scen.castles || {};
        var scenCastleLores = scen.castleLores || {};
        var scenTroops = scen.provinceTroops || {};
        var scenCapitals = scen.capitals || {};
        var affMap = scen.officerAffiliations || {};
        var excludeSet = new Set(Array.isArray(scen.excludeOfficers) ? scen.excludeOfficers : []);
        var histGovs = State.governorsByScen[String(scen.id)] || {};
        var pinnedGovs = State.pinnedGovernors[String(scen.id)] || {};

        var activeOwnersSet = new Set();
        for (var i = 0; i < State.provinces.length; i++) {
          var baseProv = State.provinces[i];
          var pid = baseProv.id;
          var ownerId = owners[pid] || null;
          if (ownerId && ownerId !== 'null' && ownerId !== 'ronin') {
            activeOwnersSet.add(ownerId);
          }

          var castleName = scenCastles[pid] || baseProv.castle || '居城';
          if (!scenCastles[pid] && State.castleChanges[pid]) {
            var changes = State.castleChanges[pid];
            if (Array.isArray(changes)) {
              for (var c = 0; c < changes.length; c++) {
                if (year >= Number(changes[c].year) && changes[c].castle) castleName = changes[c].castle;
              }
            }
          }

          var castleLore = scenCastleLores[pid] || baseProv.castleLore || '';
          var koku = Number(baseProv.kokudaka) || 50000;
          // 駐留兵力は全シナリオ共通で、石高×2.5%を千人未満切り捨て＋1,000人。
          // 旧シナリオ個別値・倍率では上書きしない。
          var baseTroops = Math.floor(koku * 0.025 / 1000) * 1000 + 1000;
          var troops = baseTroops;

          State.computedProvs.set(pid, {
            id: pid,
            base: baseProv,
            name: (scen.provinceNames && scen.provinceNames[pid]) || baseProv.name,
            region: baseProv.region,
            ownerId: ownerId,
            castle: castleName,
            castleLore: castleLore,
            kokudaka: koku,
            commercial: baseProv.commercial || Math.round(koku / 2000),
            defense: baseProv.defense || 50,
            troops: troops,
            governor: null,
            officers: []
          });

          if (ownerId && ownerId !== 'null') {
            if (!State.computedClans.has(ownerId)) {
              State.computedClans.set(ownerId, {
                id: ownerId,
                provIds: [],
                capitalProvId: null,
                leaderName: '',
                leaderOfficer: null,
                totalKoku: 0,
                totalTroops: 0,
                totalSvgArea: 0
              });
            }
            var cEntry = State.computedClans.get(ownerId);
            cEntry.provIds.push(pid);
            cEntry.totalKoku += koku;
            cEntry.totalTroops += troops;
            cEntry.totalSvgArea += getProvinceSvgMetrics(baseProv).area;
          }
        }

        State.computedClans.forEach(function (cEntry, cid) {
          var playD = (scen.playables || []).find(function (p) { return p && p.id === cid; });
          var candidates = [
            scenCapitals[cid],
            playD ? playD.startProvId : null,
            State.clanCapitals[cid]
          ].concat((State.clans[cid] && State.clans[cid].capital_pref) || []).filter(Boolean);
          var hit = candidates.find(function (pid) { return cEntry.provIds.indexOf(pid) !== -1; });
          cEntry.capitalProvId = hit || cEntry.provIds[0] || null;
        });

        var startHeadIds = new Set();
        (scen.playables || []).forEach(function (p) { if (p && p.officerId) startHeadIds.add(p.officerId); });
        var startLordIds = new Set();
        Object.keys(histGovs || {}).forEach(function (pid) { if (histGovs[pid]) startLordIds.add(histGovs[pid]); });
        Object.keys(pinnedGovs || {}).forEach(function (pid) { if (pinnedGovs[pid]) startLordIds.add(pinnedGovs[pid]); });

        var activeOfficers = [];
        for (var idx = 0; idx < State.officers.length; idx++) {
          var master = State.officers[idx];
          if (excludeSet.has(master.id)) continue;
          if (master.nonAppearing && !startHeadIds.has(master.id)) continue;
          if (master.lateDebut && year < 1878) continue;
          var isExemptStart = startHeadIds.has(master.id) || startLordIds.has(master.id) || startLordIds.has(master.name);
          if (master.debutYear != null && Number.isFinite(Number(master.debutYear)) && year < Number(master.debutYear) && !isExemptStart) continue;

          var bYear = Number(master.birthYear);
          var dYear = Number(master.deathYear);
          var affEntry = affMap[master.id];

          if (isNaN(bYear) || isNaN(dYear)) continue;
          var age = year - bYear;
          var isChildHead = age >= 0 && isExemptStart;
          var isUnderageAllowed = age >= 0 && Array.isArray(scen.allowUnderage) && scen.allowUnderage.indexOf(master.id) !== -1;
          var isAliveAndAdult = (age >= 15 || isChildHead || isUnderageAllowed) && year <= dYear;

          // 神話・古代シナリオでは明示配置があっても寿命の特例を許可しない。
          // 時代の離れた人物が紛れ込むことを防ぐ。
          if (!isAliveAndAdult && !(affEntry && affEntry.ignoreLifespan && !isAncientScenario)) continue;

          var copy = Object.assign({}, master, {
            origName: master.name,
            isDaimyo: false,
            defaultProv: officerProvAtYear(master, year) || master.defaultProv,
            assignedProvId: null
          });

          // 主要大名・武将の年代別の名前（data/officers.json の eraNames）
          if (Array.isArray(master.eraNames)) {
            master.eraNames.forEach(function (en) { if (en && (en.from == null || year >= en.from)) copy.name = en.name; });
          }

          if (affEntry) {
            if (typeof affEntry === 'string') {
              copy.clanId = affEntry;
            } else {
              if (affEntry.clanId) copy.clanId = affEntry.clanId;
              if (affEntry.defaultProv) copy.defaultProv = affEntry.defaultProv;
              if (affEntry.location && !affEntry.defaultProv) copy.defaultProv = affEntry.location;
              if (affEntry.assignedProvId) copy.assignedProvId = affEntry.assignedProvId;
              if (typeof affEntry.isDaimyo === 'boolean') copy.isDaimyo = affEntry.isDaimyo;
              else if (typeof affEntry.isLeader === 'boolean') copy.isDaimyo = affEntry.isLeader;
            }
          } else {
            applyFirstAffiliationRule(copy, State.affiliationRules, scen, year, activeOwnersSet);
          }

          var govProv = Object.keys(pinnedGovs).find(function (pid) { return pinnedGovs[pid] === copy.id || pinnedGovs[pid] === copy.name || pinnedGovs[pid] === copy.origName; })
                     || Object.keys(histGovs).find(function (pid) { return !pinnedGovs[pid] && (histGovs[pid] === copy.id || histGovs[pid] === copy.name || histGovs[pid] === copy.origName); });
          if (govProv && !(affEntry && (affEntry.clearAssignment || affEntry.clanId === 'ronin'))) {
            var pEntry = State.computedProvs.get(govProv);
            if (pEntry && pEntry.ownerId && activeOwnersSet.has(pEntry.ownerId)) {
              var cEnt = State.computedClans.get(pEntry.ownerId);
              if (cEnt && cEnt.capitalProvId !== govProv && !copy.isDaimyo) {
                copy.clanId = pEntry.ownerId;
                copy.defaultProv = govProv;
                copy.assignedProvId = govProv;
              }
            }
          }

          if (!copy.clanId || (!activeOwnersSet.has(copy.clanId) && copy.clanId !== 'ronin')) {
            copy.clanId = 'ronin';
          }
          if (copy.clanId === 'ronin') {
            copy.isDaimyo = false;
            copy.assignedProvId = null;
          }

          activeOfficers.push(copy);
        }

        activeOfficers = activeOfficers.filter(function (off) {
          if (/天皇|上皇|法皇|神祇/.test(off.name) && !activeOwnersSet.has(off.clanId)) return false;
          return true;
        });

        if (scen.fieldLandedOnly) {
          var govIdSet = new Set(Object.values(histGovs || {}));
          var keepRoninSet = new Set(Array.isArray(scen.keepRonin) ? scen.keepRonin : []);
          activeOfficers = activeOfficers.filter(function (off) {
            return off.clanId !== 'ronin' || govIdSet.has(off.id) || keepRoninSet.has(off.id);
          });
        }

        State.computedClans.forEach(function (cEntry, cid) {
          var playD = (scen.playables || []).find(function (p) { return p && p.id === cid; });
          var clanOffs = activeOfficers.filter(function (o) { return o.clanId === cid; });
          var leader = null;

          if (playD && playD.officerId) {
            leader = clanOffs.find(function (o) { return o.id === playD.officerId; }) || activeOfficers.find(function (o) { return o.id === playD.officerId; });
          }
          if (!leader) {
            leader = clanOffs.find(function (o) { return o.isDaimyo; });
          }
          var rosterName = getClanRosterLeaderName(cid, year, scen);
          if (!leader && rosterName) {
            leader = clanOffs.find(function (o) { return o.name === rosterName || o.origName === rosterName; });
          }
          if (!leader && clanOffs.length > 0) {
            leader = clanOffs.slice().sort(function (a, b) {
              return ((b.military||0)+(b.politic||0)+(b.intel||0)) - ((a.military||0)+(a.politic||0)+(a.intel||0));
            })[0];
          }

          if (leader) {
            leader.clanId = cid;
            leader.isDaimyo = true;
            clanOffs.forEach(function (o) { if (o.id !== leader.id) o.isDaimyo = false; });
            cEntry.leaderOfficer = leader;
            cEntry.leaderName = leader.name;
            var stationed = false;
            if (leader.assignedProvId) {
              var stProv = State.computedProvs.get(leader.assignedProvId);
              if (stProv && stProv.ownerId === cid) { stProv.governor = leader; stationed = true; }
            }
            if (!stationed && cEntry.capitalProvId) {
              leader.assignedProvId = cEntry.capitalProvId;
              var capProv = State.computedProvs.get(cEntry.capitalProvId);
              if (capProv) capProv.governor = leader;
            }
          } else {
            cEntry.leaderName = rosterName || (playD ? playD.name : '') || getClanFamilyName(cid, year);
          }
        });

        State.computedProvs.forEach(function (pEntry, pid) {
          if (!pEntry.ownerId || pEntry.governor) return;
          var targetGov = pinnedGovs[pid] || histGovs[pid];
          if (targetGov) {
            var gOff = activeOfficers.find(function (o) {
              return (o.id === targetGov || o.name === targetGov || o.origName === targetGov) && o.clanId === pEntry.ownerId && !o.isDaimyo;
            });
            if (gOff) {
              pEntry.governor = gOff;
              gOff.assignedProvId = pid;
              return;
            }
          }
          var explicitCastleLord = activeOfficers.find(function (o) {
            var af = affMap[o.id];
            var allowAssigned = !(af && typeof af === 'object' && af.isCastleLord === false);
            return o.clanId === pEntry.ownerId && !o.isDaimyo && ((allowAssigned && o.assignedProvId === pid) || (af && typeof af === 'object' && af.isCastleLord && (af.defaultProv === pid || af.assignedProvId === pid)));
          });
          if (explicitCastleLord) {
            pEntry.governor = explicitCastleLord;
            explicitCastleLord.assignedProvId = pid;
            return;
          }
          var matchOff = activeOfficers.find(function (o) {
            var af = affMap[o.id];
            if (af && typeof af === 'object' && af.isCastleLord === false) return false;
            return o.clanId === pEntry.ownerId && !o.isDaimyo && !o.assignedProvId && o.defaultProv === pid;
          });
          if (matchOff) {
            pEntry.governor = matchOff;
            matchOff.assignedProvId = pid;
          }
        });

        // 所在州内で城主は各州1名のみとし、城主以外の武将の assignedProvId をクリアして重複を防ぐ
        for (var j = 0; j < activeOfficers.length; j++) {
          var ao = activeOfficers[j];
          if (!ao.isDaimyo && ao.assignedProvId) {
            var gp = State.computedProvs.get(ao.assignedProvId);
            if (!gp || !gp.governor || gp.governor.id !== ao.id) {
              if (gp && gp.ownerId === ao.clanId && !ao._residenceProvId) ao._residenceProvId = ao.assignedProvId;
              ao.assignedProvId = null;
            }
          }
        }

        for (var k = 0; k < activeOfficers.length; k++) {
          var off = activeOfficers[k];
          var targetProvId = off.assignedProvId || off._residenceProvId;
          if (!targetProvId) {
            if (off.clanId === 'ronin') {
              targetProvId = off.defaultProv;
            } else {
              var dp = State.computedProvs.get(off.defaultProv);
              if (dp && dp.ownerId === off.clanId) {
                targetProvId = off.defaultProv;
              } else {
                var cE = State.computedClans.get(off.clanId);
                targetProvId = (cE && cE.capitalProvId) || off.defaultProv;
              }
            }
          }
          var pE = State.computedProvs.get(targetProvId);
          if (!pE) continue;

          var role = 'vassal';
          if (off.clanId === 'ronin') role = 'ronin';
          else if (off.isDaimyo) role = 'daimyo';
          else if (pE.governor && pE.governor.id === off.id) role = 'governor';

          pE.officers.push({ officer: off, role: role });
        }

        var roleOrder = { daimyo: 0, governor: 1, vassal: 2, ronin: 3 };
        State.computedProvs.forEach(function (pEntry) {
          pEntry.officers.sort(function (a, b) {
            var rd = (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9);
            if (rd !== 0) return rd;
            var totA = (a.officer.military || 0) + (a.officer.politic || 0) + (a.officer.intel || 0);
            var totB = (b.officer.military || 0) + (b.officer.politic || 0) + (b.officer.intel || 0);
            return totB - totA;
          });
        });

        State.activeOfficers = activeOfficers;
      }

      // ==================== 大名・家紋ヘルパー ====================
      function getClanFamilyName(clanId, year) {
        var y = Number(year !== undefined ? year : (State.currentScenario ? State.currentScenario.year : 1560));
        if (!clanId || clanId === 'null' || clanId === 'undefined') return '空白地';
        if (clanId === 'ronin') return '浪人';
        if (clanId === 'toyotomi') return y >= 1586 ? '豊臣家' : '羽柴家';
        if (clanId === 'tsugaru') return y >= 1590 ? '津軽家' : '大浦家';
        if (clanId === 'kakizaki' && y >= 1599) return '松前家';
        if (clanId === 'matsura') return y <= 1333 ? '松浦党' : '松浦家';
        if (clanId === 'tosa') return y >= 1601 ? '土佐藩山内家' : '山内家';
        if (clanId === 'kyogoku_iida') return y >= 1601 ? '丹後京極家' : '飯田京極家';
        var master = State.clans[clanId];
        if (master && master.family) return master.family;
        var playD = (State.currentScenario && State.currentScenario.playables || []).find(function (p) { return p && p.id === clanId; });
        if (playD && playD.clan) return playD.clan;
        return clanId;
      }

      function getClanRosterLeaderName(clanId, year, scen) {
        if (!clanId) return '';
        var playD = (scen && scen.playables || []).find(function (p) { return p && p.id === clanId; });
        if (playD && playD.name) return playD.name;
        var master = State.clans[clanId];
        if (master && master.leaders) {
          var y = Number(year);
          var validYears = Object.keys(master.leaders)
            .map(Number)
            .filter(function (n) { return !isNaN(n) && n <= y; })
            .sort(function (a, b) { return b - a; });
          if (validYears.length > 0) return master.leaders[String(validYears[0])];
          if (master.leaders.default) return master.leaders.default;
        }
        return '';
      }

      function getClanColor(clanId) {
        if (!clanId || clanId === 'null') return '#3b322a';
        var mapColorMaster = State.clans && State.clans[clanId];
        if (mapColorMaster && mapColorMaster.mapColor) return mapColorMaster.mapColor; // data/clans.json の mapColor
        var playD = (State.currentScenario && State.currentScenario.playables || []).find(function (p) { return p && p.id === clanId; });
        if (playD && playD.color) return playD.color;
        var master = State.clans[clanId];
        if (master && master.color) return master.color;
        var h = 0;
        var str = String(clanId);
        for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
        return 'hsl(' + (h % 360) + ', 45%, 42%)';
      }

      function getClanKamonSymbolId(clanId) {
        if (!clanId || clanId === 'null' || clanId === 'ronin') return '';
        var master = State.clans[clanId];
        var candidates = [
          master && master.kamon ? master.kamon.replace(/^#/, '') : '',
          'kamon-' + clanId
        ].filter(Boolean);
        for (var i = 0; i < candidates.length; i++) {
          if (document.getElementById(candidates[i])) return candidates[i];
        }
        return document.getElementById('kamon-default') ? 'kamon-default' : '';
      }

      // 家紋の背景も、その時点の領土色と一致させる必要がある大名家（斎藤道三・滝川一益を含む）。
      // 家紋の背景を領土色にそろえる家は data/clans.json の kamonFollowsMapColor で指定する
      var TERRITORY_COLOR_KAMON_CLANS = { has: function (cid) { var m = State.clans && State.clans[cid]; return !!(m && m.kamonFollowsMapColor); } };

      function ensureTransparentMapSymbol(baseId, visited) {
        if (!baseId) return baseId;
        visited = visited || {};
        if (visited[baseId]) return baseId;
        visited[baseId] = true;

        var source = document.getElementById(baseId);
        if (!source || !source.parentNode) return baseId;
        var srcVer = source.getAttribute('data-v') || '1';
        if (Number(srcVer) >= 4) return baseId; // 紋に含まれる輪をそのまま表示する
        var mapId = baseId + '-map';
        var mapSymbol = document.getElementById(mapId);
        if (!mapSymbol || mapSymbol.getAttribute('data-src-id') !== (baseId + ':' + srcVer)) {
          if (mapSymbol && mapSymbol.parentNode) mapSymbol.parentNode.removeChild(mapSymbol);
          mapSymbol = source.cloneNode(true);
          mapSymbol.id = mapId;
          mapSymbol.setAttribute('data-src-id', baseId + ':' + srcVer);
          var vb = mapSymbol.getAttribute('viewBox') || '0 0 32 32';
          var vbParts = vb.trim().split(/[\s,]+/).map(Number);
          var rThreshold = ((vbParts.length >= 4 && vbParts[2] > 0) ? vbParts[2] : 32) * 0.42;
          Array.from(mapSymbol.querySelectorAll('circle')).forEach(function (el) {
            if (Number(el.getAttribute('r')) >= rThreshold) {
              // 背景色は保持せず透過し、地図上の家紋外周の金色縁取りも省略
              el.setAttribute('fill', 'none');
              el.setAttribute('stroke', 'none');
              el.setAttribute('stroke-width', '0');
              el.style.display = 'none';
            }
          });
          Array.from(mapSymbol.querySelectorAll('use')).forEach(function (u) {
            var href = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
            if (href.indexOf('#') === 0) {
              u.setAttribute('href', '#' + ensureTransparentMapSymbol(href.slice(1), visited));
            }
          });
          source.parentNode.appendChild(mapSymbol);
        }
        return mapId;
      }

      function getMapKamonSymbolId(clanId, provinceId, _fillColor) {
        var baseId = getClanKamonSymbolId(clanId);
        if (!baseId || !provinceId) return baseId;
        return ensureTransparentMapSymbol(baseId);
      }

      function renderKamonSvgHtml(clanId, size) {
        var sz = size || 38;
        var symId = getClanKamonSymbolId(clanId);
        var col = getClanColor(clanId);
        if (symId) {
          return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 32 32" style="display:block;"><use href="#' + symId + '"></use></svg>';
        }
        var fam = getClanFamilyName(clanId);
        return '<div style="width:' + sz + 'px;height:' + sz + 'px;border-radius:50%;background:' + col + ';display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:12pt;color:#fff;border:1px solid rgba(255,255,255,0.4);">' + esc(fam.charAt(0)) + '</div>';
      }

      // ==================== SVG日本地図の構築（マウス＋スマートフォンタッチ操作対応） ====================
      var mapScale = 1.0, mapPanX = 0, mapPanY = 0;
      // ---- PC：右パネル（ドロワー）が列島の東端を隠す場合、列島を左へ押し出して全体を表示（2026-11-07） ----
      var drawerShiftSaved = null, drawerShiftApplied = null, drawerShiftAnim = 0;
      function setMapPanZoom(s, x, y) {
        mapScale = s; mapPanX = x; mapPanY = y;
        var layer = document.getElementById('mapPanZoomLayer');
        if (layer) layer.setAttribute('transform', 'translate(' + x.toFixed(1) + ', ' + y.toFixed(1) + ') scale(' + s.toFixed(3) + ')');
      }
      function animateMapPanZoom(s, x, y) {
        var s0 = mapScale, x0 = mapPanX, y0 = mapPanY, t0 = performance.now(), id = ++drawerShiftAnim;
        function step(now) {
          if (id !== drawerShiftAnim) return;
          var t = Math.min(1, (now - t0) / 280), e = 1 - Math.pow(1 - t, 3);
          setMapPanZoom(s0 + (s - s0) * e, x0 + (x - x0) * e, y0 + (y - y0) * e);
          if (t < 1) requestAnimationFrame(step);
          else if (typeof updateKamonBadgeSizes === 'function') { try { updateKamonBadgeSizes(); } catch (err) {} }
        }
        requestAnimationFrame(step);
      }
      // スマホ：下から出るシートで選んだ国が隠れないよう、地図の見えている部分の中央へ国を寄せる（2026-11-07）
      var spShiftSaved = null, spShiftApplied = null;
      function keepSelectedVisibleOnMobile(open) {
        var drawer = document.getElementById('rightSidebar');
        var wrap = document.getElementById('mapViewportWrap');
        var svg = document.getElementById('atlasMapSvg');
        if (!drawer || !wrap || !svg) return;
        if (!open) {
          // シートを戻したら（閉じる・畳む）、シートが出る前の地図の状態へ必ず戻す
          if (spShiftSaved) {
            animateMapPanZoom(spShiftSaved.s, spShiftSaved.x, spShiftSaved.y);
          }
          spShiftSaved = spShiftApplied = null;
          return;
        }
        var pid = State.selectedProvId;
        var path = pid ? document.getElementById('prov-path-' + pid) : null;
        var ctm = svg.getScreenCTM();
        if (!path || !ctm) return;
        var cs = getComputedStyle(drawer);
        var drawerTop = window.innerHeight - ((parseFloat(cs.bottom) || 0) + drawer.offsetHeight) * window.getUiZoom(drawer); // スライド中の transform を除いた最終位置（画面縮小倍率を反映）
        var wr = wrap.getBoundingClientRect();
        var top = wr.top + 8, bottom = Math.min(wr.bottom, drawerTop) - 8;
        if (bottom - top < 50) return;
        var pr = path.getBoundingClientRect();
        var pcx = pr.left + pr.width / 2, pcy = pr.top + pr.height / 2;
        var inView = pr.top >= top && pr.bottom <= bottom && pr.left >= wr.left && pr.right <= wr.right;
        if (inView) return;
        var dx = (wr.left + wr.width / 2) - pcx, dy = (top + bottom) / 2 - pcy;
        if (!spShiftSaved) spShiftSaved = { s: mapScale, x: mapPanX, y: mapPanY };
        var nx = mapPanX + dx / (ctm.a || 1), ny = mapPanY + dy / (ctm.d || 1);
        spShiftApplied = { s: mapScale, x: nx, y: ny };
        animateMapPanZoom(mapScale, nx, ny);
      }
      function fitArchipelagoBesideDrawer(open) {
        if (window.matchMedia('(max-width: 1100px)').matches) { return; }
        if (!window.matchMedia('(min-width: 1101px)').matches) return;
        var svg = document.getElementById('atlasMapSvg');
        var stage = document.getElementById('mapStage');
        var drawer = document.getElementById('rightSidebar');
        if (!svg || !stage || !drawer) return;
        if (!open) {
          // 閉じたら、右パネルが出る前の地図の配置（位置・倍率）へ必ず戻す
          if (drawerShiftSaved) {
            animateMapPanZoom(drawerShiftSaved.s, drawerShiftSaved.x, drawerShiftSaved.y);
          }
          drawerShiftSaved = drawerShiftApplied = null;
          // パネルを閉じて地図の高さ・幅が戻ったら、地図枠への収まりも取り直す
          setTimeout(function () { try { fitArchipelagoToStage(); updateKamonBadgeSizes(); } catch (e) {} }, 320);
          return;
        }
        // 開いた時点の配置を覚えておく（拡大状態でも閉じたらこの配置へ戻す）
        if (!drawerShiftSaved) drawerShiftSaved = { s: mapScale, x: mapPanX, y: mapPanY };
        var ctm = svg.getScreenCTM();
        if (!ctm) return;
        var st = stage.getBoundingClientRect();
        var parentRect = drawer.offsetParent ? drawer.offsetParent.getBoundingClientRect() : { left: 0 };
        var drawerLeft = parentRect.left + drawer.offsetLeft * window.getUiZoom(drawer); // スライドイン中の transform を除いた最終位置（画面縮小倍率を反映）
        var margin = 14;
        var rightLimit = Math.min(drawerLeft, st.right) - margin;
        var leftLimit = st.left + margin;
        var topLimit = st.top + margin;
        var bottomLimit = st.bottom - margin;
        var availW = rightLimit - leftLimit;
        var availH = bottomLimit - topLimit;
        if (availW <= 40 || availH <= 40) return;

        // 日本列島全体（蝦夷〜九州・琉球）のSVG座標系バウンディングボックス
        var bbox = { x: 5, y: 88, width: 975, height: 502 };
        var W0 = (ctm.a || 1) * bbox.width;
        var H0 = (ctm.d || 1) * bbox.height;
        // 右パネルが出た可視領域に日本列島全体が見切れないスケール
        var targetScale = Math.min(availW / W0, availH / H0, 1.0);
        var bcx = bbox.x + bbox.width / 2;
        var bcy = bbox.y + bbox.height / 2;
        var targetCenterX = leftLimit + availW / 2;
        var targetCenterY = topLimit + availH / 2;

        var targetPanX = (targetCenterX - ctm.e) / (ctm.a || 1) - bcx * targetScale;
        var targetPanY = (targetCenterY - ctm.f) / (ctm.d || 1) - bcy * targetScale;

        drawerShiftApplied = { s: targetScale, x: targetPanX, y: targetPanY };
        animateMapPanZoom(targetScale, targetPanX, targetPanY);
      }
      (function watchAtlasDrawer() {
        function bind() {
          var drawer = document.getElementById('rightSidebar');
          if (!drawer || !window.MutationObserver) return;
          // スマホでは「畳む」で下に引っ込めた状態も、シートを戻した扱いにする
          function sheetOpen() {
            return drawer.classList.contains('is-open') && !(window.matchMedia('(max-width: 1100px)').matches && drawer.classList.contains('is-peek'));
          }
          var wasOpen = sheetOpen();
          document.body.classList.toggle('atlas-drawer-open', wasOpen);
          new MutationObserver(function () {
            var isOpen = sheetOpen();
            if (isOpen === wasOpen) return;
            wasOpen = isOpen;
            document.body.classList.toggle('atlas-drawer-open', isOpen); // 下の年代目盛の幅も連動
            fitArchipelagoBesideDrawer(isOpen);
          }).observe(drawer, { attributes: true, attributeFilter: ['class'] });
        }
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();
      })();
      // 四国だけを既存の全国地図とは別に時計回りへ4度回転する。
      var SHIKOKU_PROVINCE_IDS = new Set(['iyo_matsuyama', 'iyo_nii', 'iyo_ohzu', 'iyo_uwajima', 'noshima', 'sanuki', 'sanuki_west', 'awa_shikoku', 'awa_shikoku_west', 'awa_shikoku_south', 'tosa_kochi', 'tosa_aki', 'tosa_gun', 'tosa_nakamura']);
      var SHIKOKU_MAP_TRANSFORM = 'rotate(4 280 450)';
      // 地図枠と列島全体の傾きは変えず、五島以外だけを右へ寄せる。
      var NON_GOTO_MAP_TRANSFORM = 'translate(16 0)';

      function isShikokuProvince(provinceId) {
        return SHIKOKU_PROVINCE_IDS.has(provinceId);
      }

      function getProvinceMapOffset(provinceId) {
        var p = State.provById && State.provById.get(provinceId);
        if (!p) {
          p = State.provinces.find(function (item) { return item.id === provinceId; });
        }
        var x = Number(p && p.mapOffsetX);
        var y = Number(p && p.mapOffsetY);
        return {
          x: Number.isFinite(x) ? x : 0,
          y: Number.isFinite(y) ? y : 0
        };
      }

      function getProvinceMapTransform(provinceId) {
        var transforms = [];
        if (provinceId === 'ryukyu') transforms.push('rotate(3 500 340)');
        if (provinceId !== 'goto') transforms.push(NON_GOTO_MAP_TRANSFORM);
        var offset = getProvinceMapOffset(provinceId);
        if (offset.x || offset.y) transforms.push('translate(' + offset.x + ' ' + offset.y + ')');
        if (isShikokuProvince(provinceId)) transforms.push(SHIKOKU_MAP_TRANSFORM);
        return transforms.join(' ');
      }

      function getBorderMapTransform(provinceId1, provinceId2) {
        // 五島には陸上国境がないが、将来追加された場合も島影と同じ補正を受ける。
        if (provinceId1 === 'goto' || provinceId2 === 'goto') return getProvinceMapTransform('goto');
        var transforms = [NON_GOTO_MAP_TRANSFORM];
        if (isShikokuProvince(provinceId1) && isShikokuProvince(provinceId2)) {
          transforms.push(SHIKOKU_MAP_TRANSFORM);
        }
        return transforms.join(' ');
      }

      function buildSvgMap() {
        var provGroup = document.getElementById('mapProvincesGroup');
        var markGroup = document.getElementById('mapMarkersGroup');
        var labelGroup = document.getElementById('mapLabelsGroup');

        var bordersGroup = document.getElementById('mapBordersGroup');
        if (!bordersGroup && provGroup && provGroup.parentNode) {
          bordersGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
          bordersGroup.setAttribute('id', 'mapBordersGroup');
          bordersGroup.style.pointerEvents = 'none';
          provGroup.parentNode.insertBefore(bordersGroup, markGroup || labelGroup || null);
        }

        var landClip = document.getElementById('atlasLandClip');
        var innerGlowDefs = document.getElementById('atlasInnerGlowPaths');
        if (landClip) landClip.innerHTML = '';
        if (innerGlowDefs) innerGlowDefs.innerHTML = '';

        var seamsGroup = document.getElementById('mapSeamsGroup');
        if (!seamsGroup && provGroup && provGroup.parentNode) {
          seamsGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
          seamsGroup.setAttribute('id', 'mapSeamsGroup');
          seamsGroup.style.pointerEvents = 'none';
          provGroup.parentNode.insertBefore(seamsGroup, bordersGroup || markGroup || labelGroup || null);
        }

        var texGlowGroup = document.getElementById('atlasTextureAndGlowGroup');
        if (!texGlowGroup && provGroup && provGroup.parentNode) {
          texGlowGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
          texGlowGroup.setAttribute('id', 'atlasTextureAndGlowGroup');
          texGlowGroup.setAttribute('clip-path', 'url(#atlasLandClip)');
          texGlowGroup.style.pointerEvents = 'none';
          provGroup.parentNode.insertBefore(texGlowGroup, bordersGroup || markGroup || labelGroup || null);
        }
        if (seamsGroup && texGlowGroup && seamsGroup.parentNode === texGlowGroup.parentNode && seamsGroup.nextSibling !== texGlowGroup) {
          texGlowGroup.parentNode.insertBefore(seamsGroup, texGlowGroup);
        }
        if (texGlowGroup) {
          texGlowGroup.innerHTML =
            /* 和紙風の模様は削除（2026-11-07） */
            '<rect x="-200" y="-100" width="1500" height="900" fill="url(#atlasReliefSheen)"></rect>'; // 勢力外周の黒いシャドウは削除（2026-11-07）
        }

        provGroup.innerHTML = '';
        markGroup.innerHTML = '';
        labelGroup.innerHTML = '';
        if (seamsGroup) seamsGroup.innerHTML = '';
        if (bordersGroup) bordersGroup.innerHTML = '';
        State.borderElements = [];
        State.coastElements = [];

        var borderData = window.MAP_BORDERS_DATA || null;
        if (bordersGroup && borderData) {
          if (Array.isArray(borderData.coastlines)) {
            borderData.coastlines.forEach(function (c) {
              var cp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
              cp.setAttribute('id', 'atlas-coast-' + c.p);
              cp.setAttribute('class', 'map-coast-line');
              cp.setAttribute('data-p', c.p);
              cp.setAttribute('d', c.d);
              cp.setAttribute('fill', 'none');
              cp.setAttribute('stroke', 'transparent'); // 海岸線は透明（2026-11-07）
              cp.setAttribute('stroke-width', '0.5');
              cp.setAttribute('stroke-linecap', 'round');
              cp.setAttribute('stroke-linejoin', 'round');
              var coastTransform = getProvinceMapTransform(c.p);
              if (coastTransform) cp.setAttribute('transform', coastTransform);
              bordersGroup.appendChild(cp);
              State.coastElements.push({ el: cp, p: c.p });

              if (innerGlowDefs) {
                var gp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                gp.setAttribute('d', c.d);
                gp.setAttribute('fill', 'none');
                gp.setAttribute('vector-effect', 'non-scaling-stroke');
                if (coastTransform) gp.setAttribute('transform', coastTransform);
                innerGlowDefs.appendChild(gp);
              }
            });
          } else if (borderData.coastline) {
            var coastPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            coastPath.setAttribute('id', 'atlasCoastline');
            coastPath.setAttribute('class', 'map-coastline');
            coastPath.setAttribute('d', borderData.coastline);
            coastPath.setAttribute('fill', 'none');
            coastPath.setAttribute('stroke', 'transparent'); // 海岸線は透明（2026-11-07）
            coastPath.setAttribute('stroke-width', '0.5');
            coastPath.setAttribute('stroke-linecap', 'round');
            coastPath.setAttribute('stroke-linejoin', 'round');
            bordersGroup.appendChild(coastPath);

            if (innerGlowDefs) {
              var gp2 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
              gp2.setAttribute('d', borderData.coastline);
              gp2.setAttribute('fill', 'none');
              gp2.setAttribute('vector-effect', 'non-scaling-stroke');
              innerGlowDefs.appendChild(gp2);
            }
          }
          if (Array.isArray(borderData.borders)) {
            borderData.borders.forEach(function (b) {
              var bp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
              bp.setAttribute('id', 'atlas-border-' + b.p1 + '-' + b.p2);
              bp.setAttribute('class', 'map-border-line');
              bp.setAttribute('data-p1', b.p1);
              bp.setAttribute('data-p2', b.p2);
              bp.setAttribute('d', b.d);
              bp.setAttribute('fill', 'none');
              bp.setAttribute('stroke', 'rgba(150, 156, 162, 0.8)');
              bp.setAttribute('stroke-width', '0.5');
              bp.setAttribute('stroke-linecap', 'round');
              bp.setAttribute('stroke-linejoin', 'round');
              var borderTransform = getBorderMapTransform(b.p1, b.p2);
              if (borderTransform) bp.setAttribute('transform', borderTransform);
              bordersGroup.appendChild(bp);

              var seamEl = null;
              if (seamsGroup) {
                seamEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                seamEl.setAttribute('class', 'map-seam-line');
                seamEl.setAttribute('data-p1', b.p1);
                seamEl.setAttribute('data-p2', b.p2);
                seamEl.setAttribute('d', b.d);
                seamEl.setAttribute('fill', 'none');
                seamEl.setAttribute('stroke', 'none');
                seamEl.setAttribute('stroke-width', '1.0');
                seamEl.setAttribute('stroke-linecap', 'round');
                seamEl.setAttribute('stroke-linejoin', 'round');
                seamEl.style.display = 'none';
                if (borderTransform) seamEl.setAttribute('transform', borderTransform);
                seamsGroup.appendChild(seamEl);
              }

              var glowEl = null;
              if (innerGlowDefs) {
                glowEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                glowEl.setAttribute('d', b.d);
                glowEl.setAttribute('fill', 'none');
                glowEl.setAttribute('vector-effect', 'non-scaling-stroke');
                if (borderTransform) glowEl.setAttribute('transform', borderTransform);
                innerGlowDefs.appendChild(glowEl);
              }
              State.borderElements.push({ el: bp, glowEl: glowEl, seamEl: seamEl, p1: b.p1, p2: b.p2 });
            });
          }
        }

        for (var i = 0; i < State.provinces.length; i++) {
          var p = State.provinces[i];
          var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('id', 'prov-path-' + p.id);
          path.setAttribute('class', 'prov-path');
          path.setAttribute('data-prov-id', p.id);
          path.setAttribute('d', p.svgPath || p.d || '');
          var provinceTransform = getProvinceMapTransform(p.id);
          if (provinceTransform) path.setAttribute('transform', provinceTransform);
          provGroup.appendChild(path);

          if (landClip) {
            var clipP = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            clipP.setAttribute('d', p.svgPath || p.d || '');
            if (provinceTransform) clipP.setAttribute('transform', provinceTransform);
            landClip.appendChild(clipP);
          }

          if (p.cx !== undefined && p.cy !== undefined) {
            var isMobile = window.innerWidth <= 1100;
            var badgeSize = Number(((isMobile ? 17.5 : 14) * 0.85).toFixed(2)); /* 金色縁取りを省き、家紋をごくわずかに小さく表示 */
            var kamonBaseX = p.kamonX !== undefined ? p.kamonX : p.cx;
            var kx = kamonBaseX + (Number.isFinite(p.kamonOffsetX) ? p.kamonOffsetX : 0);
            var ky = p.kamonY !== undefined ? p.kamonY : p.cy;

            var g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            g.setAttribute('id', 'kamon-group-' + p.id);
            g.setAttribute('class', 'kamon-badge-group');
            if (provinceTransform) g.setAttribute('transform', provinceTransform);
            g.style.display = 'none';

            var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
            use.setAttribute('id', 'kamon-use-' + p.id);
            use.setAttribute('x', kx - badgeSize / 2);
            use.setAttribute('y', ky + (Number.isFinite(p.kamonOffsetY) ? p.kamonOffsetY : 0) - badgeSize / 2);
            use.setAttribute('width', badgeSize);
            use.setAttribute('height', badgeSize);
            g.appendChild(use);
            markGroup.appendChild(g);

            var txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            txt.setAttribute('id', 'prov-label-' + p.id);
            txt.setAttribute('class', 'prov-label-text');
            txt.setAttribute('x', kx);
            txt.setAttribute('y', ky + badgeSize / 2 + 7);
            if (provinceTransform) txt.setAttribute('transform', provinceTransform);
            txt.textContent = p.name;
            // 国名を地図上に描く機能は廃止（2026-11-09）
          }
        }

        bindMapInteractions();
      }

      function bindMapInteractions() {
        var svg = document.getElementById('atlasMapSvg');
        var stage = document.getElementById('mapStage');
        var tooltip = document.getElementById('mapTooltip');
        var isDragging = false, moved = false, startX = 0, startY = 0;

        function applyTransform() {
          var layer = document.getElementById('mapPanZoomLayer');
          if (layer) {
            layer.setAttribute('transform', 'translate(' + mapPanX.toFixed(1) + ', ' + mapPanY.toFixed(1) + ') scale(' + mapScale.toFixed(3) + ')');
          }
        }

        stage.addEventListener('mousedown', function (e) {
          if (e.button !== 0 || e.target.closest('.map-left-overlay-stack, .map-controls')) return;
          isDragging = true;
          moved = false;
          startX = e.clientX - mapPanX;
          startY = e.clientY - mapPanY;
          svg.classList.add('dragging');
        });

        window.addEventListener('mousemove', function (e) {
          if (!isDragging) return;
          var nx = e.clientX - startX;
          var ny = e.clientY - startY;
          if (Math.hypot(nx - mapPanX, ny - mapPanY) > 4) moved = true;
          mapPanX = nx;
          mapPanY = ny;
          applyTransform();
        });

        window.addEventListener('mouseup', function () {
          isDragging = false;
          svg.classList.remove('dragging');
        });

        var touchStartX = 0, touchStartY = 0, isTouchPanning = false, isPinching = false, pinchStartDist = 0, pinchStartScale = 1;
        function getTouchDist(t1, t2) {
          return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        }

        stage.addEventListener('touchstart', function (e) {
          if (e.target.closest('.map-left-overlay-stack, .map-controls')) return;
          if (e.touches.length === 1) {
            var t = e.touches[0];
            touchStartX = t.clientX;
            touchStartY = t.clientY;
            startX = t.clientX - mapPanX;
            startY = t.clientY - mapPanY;
            isTouchPanning = false;
            isPinching = false;
          } else if (e.touches.length === 2) {
            isPinching = true;
            isTouchPanning = true;
            moved = true;
            pinchStartDist = getTouchDist(e.touches[0], e.touches[1]);
            pinchStartScale = mapScale;
          }
        }, { passive: true });

        stage.addEventListener('touchmove', function (e) {
          if (e.target.closest('.map-left-overlay-stack, .map-controls') && !isPinching && !isTouchPanning) return;
          if (e.touches.length === 2 && isPinching) {
            e.preventDefault();
            var dist = getTouchDist(e.touches[0], e.touches[1]);
            if (!pinchStartDist) return;
            var rect = stage.getBoundingClientRect();
            var cx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
            var cy = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
            var oldScale = mapScale || 1;
            var nextScale = Math.min(6.0, Math.max(0.65, pinchStartScale * (dist / pinchStartDist)));
            mapPanX = cx - (cx - mapPanX) * (nextScale / oldScale);
            mapPanY = cy - (cy - mapPanY) * (nextScale / oldScale);
            mapScale = nextScale;
            applyTransform();
            moved = true;
            return;
          }
          if (e.touches.length === 1 && !isPinching) {
            var t = e.touches[0];
            if (!isTouchPanning) {
              if (Math.hypot(t.clientX - touchStartX, t.clientY - touchStartY) < 8) return;
              isTouchPanning = true;
              moved = true;
            }
            e.preventDefault();
            mapPanX = t.clientX - startX;
            mapPanY = t.clientY - startY;
            applyTransform();
          }
        }, { passive: false });

        stage.addEventListener('touchend', function (e) {
          if (e.touches.length === 0) {
            isTouchPanning = false;
            isPinching = false;
          }
        });

        stage.addEventListener('wheel', function (e) {
          if (e.target.closest('.overlay-box-auto')) return;
          e.preventDefault();
          var rect = stage.getBoundingClientRect();
          var mx = e.clientX - rect.left;
          var my = e.clientY - rect.top;
          var factor = e.deltaY < 0 ? 1.12 : 0.89;
          var nextScale = Math.min(6.0, Math.max(0.65, mapScale * factor));
          mapPanX = mx - (mx - mapPanX) * (nextScale / mapScale);
          mapPanY = my - (my - mapPanY) * (nextScale / mapScale);
          mapScale = nextScale;
          applyTransform();
        }, { passive: false });

        // マウスホバーツールチップ（城主名・在国武将数つき。スマホ画面では省略）
        svg.addEventListener('mousemove', function (e) {
          if (window.innerWidth <= 1100) {
            tooltip.style.opacity = '0';
            return;
          }
          var path = e.target.closest('.prov-path');
          if (!path || isDragging) {
            tooltip.style.opacity = '0';
            return;
          }
          var pid = path.getAttribute('data-prov-id');
          var pEntry = State.computedProvs.get(pid);
          if (!pEntry) return;
          var year = State.currentScenario ? State.currentScenario.year : 1560;
          var fam = getClanFamilyName(pEntry.ownerId, year);
          var cEntry = State.computedClans.get(pEntry.ownerId);
          var isCap = cEntry && cEntry.capitalProvId === pid;
          var leader = cEntry && cEntry.leaderName ? '（当主：' + cEntry.leaderName + '）' : '';
          var tipGov = pEntry.governor ? pEntry.governor.name : (pEntry.ownerId ? '城代統治' : '国人自治');
          var tipOffCount = (pEntry.officers || []).length;
          tooltip.innerHTML =
            '<div style="font-weight:bold; color:var(--gold-bright); font-size:12.5pt;">' + esc(pEntry.name) + ' — ' + esc(pEntry.castle) + (isCap ? ' <span style="color:#ffd700;">[本国]</span>' : '') + '</div>' +
            '<div style="font-size:12pt; margin-top:2px;">支配：<b style="color:#fff;">' + esc(fam) + '</b>' + esc(leader) + '</div>' +
            '<div style="font-size:12pt; margin-top:2px;">' + (isCap ? '' : '城主：<b style="color:#fff;">' + esc(tipGov) + '</b>　') + '武将：<b style="color:#fff;">' + tipOffCount + '名</b></div>';
          var rect = stage.getBoundingClientRect();
          var tz = window.getUiZoom(tooltip);
          tooltip.style.left = Math.min(rect.width / tz - 260, (e.clientX - rect.left) / tz + 14) + 'px';
          tooltip.style.top = Math.max(10, (e.clientY - rect.top) / tz - 10) + 'px';
          tooltip.style.opacity = '1';
        });

        svg.addEventListener('mouseleave', function () {
          tooltip.style.opacity = '0';
        });

        svg.addEventListener('click', function (e) {
          if (moved) { moved = false; return; }
          var path = e.target.closest('.prov-path');
          if (!path) {
            resetAllSelectionAndHighlight();
            return;
          }
          var pid = path.getAttribute('data-prov-id');
          selectProvinceOnMap(pid);
        });

        document.getElementById('btnZoomIn').onclick = function () {
          mapScale = Math.min(6.0, mapScale * 1.25);
          applyTransform();
        };
        document.getElementById('btnZoomOut').onclick = function () {
          mapScale = Math.max(0.65, mapScale * 0.8);
          applyTransform();
        };
        document.getElementById('btnZoomReset').onclick = function () {
          mapScale = 1.0; mapPanX = 0; mapPanY = 0;
          applyTransform();
          fitArchipelagoToStage();
          updateKamonBadgeSizes();
          // 右パネル（スマホはシート）が出ている時は、初期化した状態からパネルに隠れない位置へ寄せ直す（2026-11-07）
          var dr = document.getElementById('rightSidebar');
          if (dr && dr.classList.contains('is-open') && !(window.matchMedia('(max-width: 1100px)').matches && dr.classList.contains('is-peek'))) {
            drawerShiftAnim++; drawerShiftSaved = null; drawerShiftApplied = null; spShiftSaved = null; spShiftApplied = null; // 初期化した配置を「パネルが出る前」の配置として扱う
            fitArchipelagoBesideDrawer(true);
          }
        };
        var btnToggleLabels = document.getElementById('btnToggleLabels'); // 国ボタンは廃止（2026-11-09）
        if (btnToggleLabels) btnToggleLabels.onclick = function (e) {
          State.showLabels = !State.showLabels;
          e.currentTarget.classList.toggle('active', State.showLabels);
          svg.classList.toggle('hide-labels', !State.showLabels);
        };
        document.querySelectorAll('.clear-highlight-under-btn').forEach(function (btn) {
          btn.onclick = function () {
            resetAllSelectionAndHighlight();
          };
        });

        fitArchipelagoToStage();
        updateKamonBadgeSizes();
        window.addEventListener('resize', function () {
          fitArchipelagoToStage();
          updateKamonBadgeSizes();
        });
      }

      function computeProvinceSvgMetrics(d) {
        if (!d || typeof d !== 'string') return { area: 0, minDim: 0 };
        var subpaths = d.split(/(?=[Mm])/);
        var totalArea = 0;
        var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (var s = 0; s < subpaths.length; s++) {
          var sub = subpaths[s].trim();
          if (!sub) continue;
          var nums = sub.match(/-?\d+(?:\.\d+)?/g);
          if (!nums || nums.length < 6) continue;
          var ptsCount = Math.floor(nums.length / 2);
          var area2 = 0;
          for (var i = 0; i < ptsCount; i++) {
            var x1 = parseFloat(nums[i * 2]);
            var y1 = parseFloat(nums[i * 2 + 1]);
            if (x1 < minX) minX = x1;
            if (x1 > maxX) maxX = x1;
            if (y1 < minY) minY = y1;
            if (y1 > maxY) maxY = y1;
            var j = (i + 1) % ptsCount;
            var x2 = parseFloat(nums[j * 2]);
            var y2 = parseFloat(nums[j * 2 + 1]);
            area2 += (x1 * y2 - x2 * y1);
          }
          totalArea += Math.abs(area2) * 0.5;
        }
        var minDim = (minX <= maxX && minY <= maxY)
          ? Math.min(maxX - minX, maxY - minY)
          : 0;
        return { area: totalArea, minDim: minDim };
      }

      function computeProvinceSvgArea(d) {
        return computeProvinceSvgMetrics(d).area;
      }

      function getProvinceSvgMetrics(p) {
        if (!p) return { area: 0, minDim: 0 };
        if (typeof p._svgArea !== 'number' || typeof p._svgMinDim !== 'number') {
          var metrics = computeProvinceSvgMetrics(p.svgPath || p.d || '');
          p._svgArea = metrics.area;
          p._svgMinDim = metrics.minDim;
        }
        return { area: p._svgArea, minDim: p._svgMinDim };
      }

      function getKamonBadgeSize(p, ownedCount, isMobile, totalKoku, totalArea) {
        var base = isMobile ? 17.5 : 14;
        if (!p) return Number((base * 0.80).toFixed(2));
        if (ownedCount > 0 && ownedCount <= 3) {
          var metrics = getProvinceSvgMetrics(p);
          var area = (typeof totalArea === 'number' && totalArea > 0) ? totalArea : metrics.area;
          var minDim = metrics.minDim;
          if (area > 0 && area < 130) return Number((base * 0.30).toFixed(2));
          if ((area > 0 && area < 535) || (minDim > 0 && minDim < 19.2)) {
            return Number((base * 0.50).toFixed(2));
          }
        }
        if (Number(totalKoku) >= 1000000) {
          return Number((base * 1.15).toFixed(2));
        }
        if (Number(totalKoku) >= 500000) {
          return Number((base * 1.00).toFixed(2));
        }
        return Number((base * 0.80).toFixed(2));
      }

      function applyKamonBadgeGeometry(p, useEl, labelEl, ownedCount, isMobile, totalKoku, totalArea) {
        if (!p || p.cx === undefined || p.cy === undefined) return;
        var badgeSize = getKamonBadgeSize(p, ownedCount, isMobile, totalKoku, totalArea);
        var kamonBaseX = p.kamonX !== undefined ? p.kamonX : p.cx;
        var kx = kamonBaseX + (Number.isFinite(p.kamonOffsetX) ? p.kamonOffsetX : 0);
        var ky = p.kamonY !== undefined ? p.kamonY : p.cy;
        if (useEl) {
          useEl.setAttribute('x', kx - badgeSize / 2);
          useEl.setAttribute('y', ky + (Number.isFinite(p.kamonOffsetY) ? p.kamonOffsetY : 0) - badgeSize / 2);
          useEl.setAttribute('width', badgeSize);
          useEl.setAttribute('height', badgeSize);
        }
        if (labelEl) {
          labelEl.setAttribute('y', ky + badgeSize / 2 + 7);
        }
      }

      function updateKamonBadgeSizes() {
        var isMobile = window.innerWidth <= 1100;
        if (!State.provinces) return;
        for (var i = 0; i < State.provinces.length; i++) {
          var p = State.provinces[i];
          if (p.cx !== undefined && p.cy !== undefined) {
            var pEntry = State.computedProvs ? State.computedProvs.get(p.id) : null;
            var ownerId = pEntry ? pEntry.ownerId : null;
            var cEntry = (ownerId && State.computedClans) ? State.computedClans.get(ownerId) : null;
            var ownedCount = cEntry ? cEntry.provIds.length : 0;
            var totalKoku = cEntry ? cEntry.totalKoku : 0;
            var totalArea = cEntry ? cEntry.totalSvgArea : 0;
            var use = document.getElementById('kamon-use-' + p.id);
            var txt = document.getElementById('prov-label-' + p.id);
            applyKamonBadgeGeometry(p, use, txt, ownedCount, isMobile, totalKoku, totalArea);
          }
        }
      }

      function fitArchipelagoToStage() {
        var svg = document.getElementById('atlasMapSvg');
        var stage = document.getElementById('mapStage');
        var archi = document.getElementById('mapArchipelagoGroup');
        if (!svg) return;
        var isMobile = window.innerWidth <= 1100;
        if (archi) {
          archi.setAttribute('transform', 'rotate(-3, 500, 340)');
        }
        if (isMobile) {
          svg.setAttribute('viewBox', '10 75 980 535');
          return;
        }
        if (!stage) return;
        var rect = stage.getBoundingClientRect();
        var w = rect.width;
        var h = rect.height;
        if (w <= 0 || h <= 0) {
          svg.setAttribute('viewBox', '15 70 965 520');
          return;
        }
        var targetW = 965;
        var targetH = 520;
        var stageRatio = w / h;
        var islandRatio = targetW / targetH;

        var vbX, vbY, vbW, vbH;
        if (stageRatio >= islandRatio) {
          vbH = targetH;
          vbW = targetH * stageRatio;
          vbX = 500 - vbW / 2;
          vbY = 70;
        } else {
          vbW = targetW;
          vbH = targetW / stageRatio;
          vbX = 15;
          vbY = 340 - vbH / 2;
        }
        svg.setAttribute('viewBox', vbX.toFixed(1) + ' ' + vbY.toFixed(1) + ' ' + vbW.toFixed(1) + ' ' + vbH.toFixed(1));
      }

      function updateMapArchipelagoPosition() {
        fitArchipelagoToStage();
      }

      function resetAllSelectionAndHighlight() {
        State.selectedProvId = null;
        State.selectedClanId = null;
        State.highlightedClanId = null;
        refreshMapVisuals();
        renderUnselectedPanels();
      }

      function refreshMapVisuals() {
        var svg = document.getElementById('atlasMapSvg');
        var provGroup = document.getElementById('mapProvincesGroup');
        var hlClan = State.highlightedClanId;
        var selPid = State.selectedProvId;

        svg.classList.toggle('has-clan-highlight', !!hlClan);

        State.computedProvs.forEach(function (pEntry, pid) {
          var path = document.getElementById('prov-path-' + pid);
          var kamonG = document.getElementById('kamon-group-' + pid);
          var kamonUse = document.getElementById('kamon-use-' + pid);
          var labelTxt = document.getElementById('prov-label-' + pid);
          if (!path) return;

          var ownerId = pEntry.ownerId;
          var cEntry = ownerId ? State.computedClans.get(ownerId) : null;
          var isCapital = !!(cEntry && cEntry.capitalProvId === pid);
          var color = getClanColor(ownerId);
          path.setAttribute('fill', color);

          var isSameClan = !!hlClan && ownerId === hlClan;
          var isDimmed = !!hlClan && !isSameClan;
          var isSelected = (pid === selPid);

          path.classList.toggle('clan-highlighted', isSameClan);
          path.classList.toggle('dimmed', isDimmed);
          path.classList.toggle('prov-selected', isSelected);

          if (!isSelected) {
            path.style.stroke = 'none';
          } else {
            path.style.stroke = '';
          }

          // 本国のみに家紋を表示
          if (kamonG && kamonUse) {
            var symId = getMapKamonSymbolId(ownerId, pid, color);
            if (ownerId && symId && isCapital) {
              kamonUse.setAttribute('href', '#' + symId);
              var pBase = pEntry.base || State.provById.get(pid);
              var ownedCount = cEntry ? cEntry.provIds.length : 0;
              var totalKoku = cEntry ? cEntry.totalKoku : 0;
              var totalArea = cEntry ? cEntry.totalSvgArea : 0;
              applyKamonBadgeGeometry(pBase, kamonUse, labelTxt, ownedCount, window.innerWidth <= 1100, totalKoku, totalArea);
              kamonG.style.display = '';
              kamonG.classList.toggle('clan-highlighted', isSameClan);
              kamonG.classList.toggle('dimmed', isDimmed);
            } else {
              kamonG.style.display = 'none';
            }
          }

          if (labelTxt) {
            labelTxt.textContent = pEntry.name;
            labelTxt.classList.toggle('dimmed', isDimmed);
          }
        });

        if (provGroup && (hlClan || selPid)) {
          if (hlClan) {
            State.computedProvs.forEach(function (pEntry, pid) {
              if (pEntry.ownerId === hlClan && pid !== selPid) {
                var el = document.getElementById('prov-path-' + pid);
                if (el) provGroup.appendChild(el);
              }
            });
          }
          if (selPid) {
            var selEl = document.getElementById('prov-path-' + selPid);
            if (selEl) provGroup.appendChild(selEl);
          }
        }

        var bordersGroup = document.getElementById('mapBordersGroup');

        // 境界線の更新（選んだ国の境界線は領国全体の輪郭よりも最優先表示）
        if (State.borderElements && State.borderElements.length > 0) {
          State.borderElements.forEach(function (item) {
            var p1Entry = State.computedProvs.get(item.p1);
            var p2Entry = State.computedProvs.get(item.p2);
            var o1 = p1Entry ? p1Entry.ownerId : null;
            var o2 = p2Entry ? p2Entry.ownerId : null;

            var isSelBorder = !!selPid && (item.p1 === selPid || item.p2 === selPid);
            var isHlBorder = !!hlClan && (o1 === hlClan || o2 === hlClan);
            var isInternalClan = o1 && o2 && o1 === o2;

            if (item.glowEl) {
              item.glowEl.style.display = isInternalClan ? 'none' : '';
            }

            if (item.seamEl) {
              if (isInternalClan) {
                var isSameClanSeam = !!hlClan && o1 === hlClan;
                var isDimmedSeam = !!hlClan && !isSameClanSeam;
                item.seamEl.style.display = '';
                item.seamEl.style.stroke = getClanColor(o1);
                item.seamEl.style.strokeWidth = '1.0px';
                item.seamEl.style.strokeOpacity = isSameClanSeam ? '0.98' : (isDimmedSeam ? '0.86' : '0.88');
                item.seamEl.classList.toggle('clan-highlighted', isSameClanSeam);
                item.seamEl.classList.toggle('dimmed', isDimmedSeam);
              } else {
                item.seamEl.style.display = 'none';
              }
            }

            if (isSelBorder) {
              // 【最優先】選んだ国の境界線：同勢力内・他家との境・黄色輪郭のいずれよりも最前面で白の太枠強調
              item.el.style.display = '';
              item.el.style.stroke = '#ffffff';
              item.el.style.strokeWidth = '2.4px';
              item.el.style.opacity = '1';
              item.el.style.filter = 'drop-shadow(0 0 3px rgba(255, 255, 255, 0.9))';
            } else if (isInternalClan) {
              // 選ばれていない同一大名領国内の境界線：非表示にして完全一体化
              item.el.style.display = 'none';
            } else if (isHlBorder) {
              // 大名家領土全体の外周輪郭：黄色い輪郭線で勢力圏全体をくっきりと縁取る
              item.el.style.display = '';
              item.el.style.stroke = '#ffe033';
              item.el.style.strokeWidth = '2.2px';
              item.el.style.opacity = '1';
              item.el.style.filter = 'drop-shadow(0 0 3px rgba(255, 224, 51, 0.8))';
            } else {
              // 異なる家同士の国境は中間グレーで表示する。
              item.el.style.display = '';
              item.el.style.stroke = 'rgba(150, 156, 162, 0.8)';
              item.el.style.strokeWidth = '0.5px';
              item.el.style.opacity = '1';
              item.el.style.filter = 'none';
            }
          });
        }

        // 海岸線の更新（選んだ国の白い強調を最優先し、それ以外の大名家領土の海岸線は黄色で縁取る）
        if (State.coastElements && State.coastElements.length > 0) {
          State.coastElements.forEach(function (cItem) {
            var prov = State.computedProvs.get(cItem.p);
            var o = prov ? prov.ownerId : null;

            var isSelCoast = !!selPid && cItem.p === selPid;
            var isHlCoast = !!hlClan && o === hlClan;

            if (isSelCoast) {
              // 【最優先】選んだ国の海岸線：白の太枠で最前面強調
              cItem.el.style.display = '';
              cItem.el.style.stroke = '#ffffff';
              cItem.el.style.strokeWidth = '2.4px';
              cItem.el.style.opacity = '1';
              cItem.el.style.filter = 'drop-shadow(0 0 3px rgba(255, 255, 255, 0.9))';
            } else if (isHlCoast) {
              // 領国全体の海岸線：黄色い輪郭で勢力圏全体をくっきりと縁取る
              cItem.el.style.display = '';
              cItem.el.style.stroke = '#ffe033';
              cItem.el.style.strokeWidth = '2.2px';
              cItem.el.style.opacity = '1';
              cItem.el.style.filter = 'drop-shadow(0 0 3px rgba(255, 224, 51, 0.8))';
            } else if (hlClan) {
              cItem.el.style.display = '';
              cItem.el.style.stroke = 'transparent';
              cItem.el.style.strokeWidth = '0.5px';
              cItem.el.style.opacity = '0.5';
              cItem.el.style.filter = 'none';
            } else {
              cItem.el.style.display = '';
              cItem.el.style.stroke = 'transparent';
              cItem.el.style.strokeWidth = '0.5px';
              cItem.el.style.opacity = '1';
              cItem.el.style.filter = 'none';
            }
          });
        }

        // SVG描画レイヤー順の制御：
        // 領国全体の黄色い輪郭線を配置した上で、選んだ国（selPid）の白い境界線・海岸線を最前面（最後尾）へ移動して最優先表示
        if (bordersGroup && (hlClan || selPid)) {
          if (hlClan) {
            if (State.borderElements) {
              State.borderElements.forEach(function (item) {
                var p1Entry = State.computedProvs.get(item.p1);
                var p2Entry = State.computedProvs.get(item.p2);
                var o1 = p1Entry ? p1Entry.ownerId : null;
                var o2 = p2Entry ? p2Entry.ownerId : null;
                var isSel = !!selPid && (item.p1 === selPid || item.p2 === selPid);
                if (!isSel && (o1 === hlClan || o2 === hlClan) && !(o1 && o2 && o1 === o2)) {
                  bordersGroup.appendChild(item.el);
                }
              });
            }
            if (State.coastElements) {
              State.coastElements.forEach(function (cItem) {
                var prov = State.computedProvs.get(cItem.p);
                var o = prov ? prov.ownerId : null;
                if (cItem.p !== selPid && o === hlClan) {
                  bordersGroup.appendChild(cItem.el);
                }
              });
            }
          }
          if (selPid) {
            if (State.borderElements) {
              State.borderElements.forEach(function (item) {
                if (item.p1 === selPid || item.p2 === selPid) {
                  bordersGroup.appendChild(item.el);
                }
              });
            }
            if (State.coastElements) {
              State.coastElements.forEach(function (cItem) {
                if (cItem.p === selPid) {
                  bordersGroup.appendChild(cItem.el);
                }
              });
            }
          }
        }

        document.querySelectorAll('.clear-highlight-under-btn').forEach(function (btn) {
          btn.classList.toggle('is-cleared', !hlClan && !selPid);
        });
      }

      // ==================== 国選択＆左上大名ボックス・右側パネル描画 ====================
      function fmtTroopsInThousands(num) {
        var n = Number(num) || 0;
        if (n <= 0) return '0千人';
        var k = Math.round(n / 1000);
        if (k === 0 && n > 0) k = 1;
        return k.toLocaleString() + '千人';
      }
      function selectProvinceOnMap(provId, selOpts) {
        if (!State.computedProvs.has(provId)) return;
        var keepPeek = !!(selOpts && selOpts.keepSheetState) && !!document.querySelector('#rightSidebar.is-open.is-peek');
        State.selectedProvId = provId;
        var pEntry = State.computedProvs.get(provId);

        State.selectedClanId = pEntry.ownerId || null;
        State.highlightedClanId = pEntry.ownerId || null;

        var drawer = document.getElementById('rightSidebar');
        if (drawer) {
          drawer.classList.add('is-open');
          if (!keepPeek) drawer.classList.remove('is-peek');
        }
        var peekBtn = document.getElementById('btnPeekAtlasDrawer');
        if (peekBtn) peekBtn.innerHTML = keepPeek ? '▲<span class="adb-lbl"> 展開</span>' : '▼<span class="adb-lbl"> 畳む</span>';
        var dTitle = document.getElementById('atlasDrawerTitle');
        if (dTitle) {
          var yr = State.currentScenario ? State.currentScenario.year : 1560;
          var fName = pEntry.ownerId ? getClanFamilyName(pEntry.ownerId, yr) : '空白地';
          dTitle.textContent = '🏯 ' + pEntry.name + '（' + pEntry.castle + '）— ' + fName;
        }

        refreshMapVisuals();
        renderPanels(pEntry);
        if (!keepPeek) setTimeout(function () { if (window.matchMedia('(max-width: 1100px)').matches && !document.querySelector('#rightSidebar.is-peek')) fitArchipelagoBesideDrawer(true); }, 300);
      }

      function renderUnselectedPanels() {
        var drawer = document.getElementById('rightSidebar');
        if (drawer) {
          drawer.classList.remove('is-open');
          drawer.classList.remove('is-peek');
        }
        var dBox = document.getElementById('mapDaimyoBox');
        if (dBox) dBox.classList.add('sp-unselected');
        document.getElementById('daimyoDetailContent').innerHTML = '';
        document.getElementById('castleRegionBadge').textContent = '未選択';
        document.getElementById('castleDetailContent').innerHTML = '<div class="unselected-castle-hint" style="color:var(--text-sub); font-size:12pt; padding:14px 6px;">地図上の領国をクリックすると、その国の城郭・特産物・合戦史・武将が表示されます。</div>';
        document.getElementById('provOfficerCountBadge').textContent = '0 名';
        var officerSummary = document.getElementById('provOfficersSummary');
        if (officerSummary) officerSummary.textContent = '城主：—　ほか 0名';
        document.getElementById('provOfficersList').innerHTML = '';
      }

      function renderPanels(pEntry) {
        if (!pEntry) {
          renderUnselectedPanels();
          return;
        }
        var scen = State.currentScenario;
        var year = Number(scen ? scen.year : 1560);
        var ownerId = pEntry.ownerId;
        var cEntry = ownerId ? State.computedClans.get(ownerId) : null;

        // ---------- 1. 左上2段目：支配大名の概要 ----------
        var dBox = document.getElementById('mapDaimyoBox');
        if (dBox) {
          dBox.classList.remove('sp-unselected');
          dBox.classList.remove('is-expanded'); // スマホ：国を選ぶたびに説明は折りたたみ状態から開始
        }
        var daimyoBox = document.getElementById('daimyoDetailContent');
        if (!ownerId || !cEntry) {
          daimyoBox.innerHTML =
            '<div class="overlay-box-header">' +
              '<span class="overlay-box-title">🏯 支配大名の概要：空白地（無主・国人自治）</span>' +
            '</div>' +
            '<div class="overlay-box-body">この時代の <b>' + esc(pEntry.name) + '</b> は特定の大名家に属さない空白地（国人衆・土豪の自治領域）です。</div>';
        } else {
          var famName = getClanFamilyName(ownerId, year);
          var clanMaster = State.clans[ownerId] || {};
          var playD = (scen.playables || []).find(function (p) { return p && p.id === ownerId; });
          var color = getClanColor(ownerId);

          var tacticName = (playD && playD.tactic) || clanMaster.tactic || '';
          var tacticDesc = (playD && playD.tacticDesc) || clanMaster.tacticDesc || '';
          var clanDesc = (scen.clanDescs && scen.clanDescs[ownerId]) || (playD && playD.desc) || clanMaster.desc || (famName + 'は' + cEntry.provIds.length + '州を領有する勢力です。');

          daimyoBox.innerHTML =
            '<div class="daimyo-top-row">' +
              '<div class="daimyo-identity-group">' +
                '<span style="display:inline-block;width:26px;height:26px;">' + renderKamonSvgHtml(ownerId, 26) + '</span>' +
                '<span style="width:12px;height:12px;border-radius:50%;background:' + color + ';border:1px solid #fff;display:inline-block;"></span>' +
                '<strong class="daimyo-family-name" style="font-size:13.5pt; color:#fff;">' + esc(famName) + '</strong>' +
                '<span class="daimyo-leader" style="color:var(--gold-pale);">当主：<b style="color:var(--gold-bright);">' + esc(cEntry.leaderName) + '</b></span>' +
                '<button type="button" class="sp-more-btn daimyo-more-btn" aria-expanded="false" aria-label="大名家の詳細を表示／非表示" title="支配州数・石高・兵力と大名家の説明を表示／非表示"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7 10l5 5 5-5"/></svg></button>' +
              '</div>' +
              '<div class="daimyo-metrics-group">' +
                '<span class="metric-chip"><b>' + cEntry.provIds.length + '</b>州</span>' +
                '<span class="metric-chip">石高 <b>' + Math.round(cEntry.totalKoku / 10000).toLocaleString() + '</b>万石</span>' +
                '<span class="metric-chip">兵力 <b>' + fmtTroopsInThousands(cEntry.totalTroops) + '</b></span>' +
              '</div>' +
            '</div>' +
            '<div class="daimyo-extra">' +
              (tacticName ? '<div style="color:#ffdf80; font-size:12pt; margin-bottom:2px;"><b>【' + esc(tacticName) + '】</b> <span style="color:var(--text-sub);">' + esc(tacticDesc) + '</span></div>' : '') +
              '<div style="color:#ece2ce; font-size:12pt;">' + esc(cleanLoreText(clanDesc)) + '</div>' +
            '</div>';
        }

        // ---------- 2. 右側上段：領国と城郭の解説 ----------
        var castleBox = document.getElementById('castleDetailContent');
        document.getElementById('castleRegionBadge').textContent = (pEntry.region || '諸国') + '地方';

        var base = pEntry.base || {};
        var isCapProv = !!(cEntry && cEntry.capitalProvId === pEntry.id);
        var capDaimyoItem = isCapProv ? pEntry.officers.find(function (it) { return it && it.role === 'daimyo'; }) : null;
        var govName = pEntry.governor ? pEntry.governor.name : (capDaimyoItem ? capDaimyoItem.officer.name : (isCapProv && cEntry && cEntry.leaderName ? cEntry.leaderName : (ownerId ? '城代統治' : '国人自治')));
        var cLore = pEntry.castleLore || (pEntry.name + 'の要衝・' + pEntry.castle + '。古来より交通と軍事の拠点として栄えた名城。');
        var officerSummary = document.getElementById('provOfficersSummary');
        var isGovernorListed = pEntry.officers.some(function (item) {
          return item && item.officer && item.officer.name === govName;
        });
        var otherOfficerCount = Math.max(0, pEntry.officers.length - (isGovernorListed ? 1 : 0));
        if (officerSummary) officerSummary.textContent = (isCapProv ? '当主：' : '城主：') + govName + '　ほか ' + otherOfficerCount + '名';

        var hasSpecialty = !!(base.specialty || base.goldMine || base.silverMine);
        var specialtyHtml = hasSpecialty ? (
          '<div class="specialty-bar">' +
            '<div class="specialty-badges-wrap">' +
              (base.specialty ? '<span class="spec-badge">🌾 特産：' + esc(base.specialty) + '</span>' : '') +
              (base.goldMine ? '<span class="spec-badge mine">🪙 金山保有</span>' : '') +
              (base.silverMine ? '<span class="spec-badge mine">🥈 銀山保有</span>' : '') +
            '</div>' +
          '</div>'
        ) : '';

        castleBox.innerHTML =
          '<div class="castle-header-box">' +
            '<div class="castle-title-wrap" style="display:inline-flex; align-items:center; flex-wrap:wrap; gap:4px;">' +
              '<span class="castle-prov-name">' + esc(pEntry.name) + '</span>' +
              '<span style="color:var(--text-sub); font-size:12pt; margin-left:4px;">／ 居城：</span>' +
              '<span class="castle-name-sub">🏯 ' + esc(pEntry.castle) + '</span>' +
              (isCapProv ? ' <span class="role-badge role-daimyo" style="margin-left:4px;">👑本国</span>' : '') +
              '<button type="button" class="btn-toggle-lore" id="btnToggleCastleLore" aria-expanded="false" title="城郭解説・特産物を展開／折りたたみ"><span class="lore-toggle-icon">▼</span></button>' +
            '</div>' +
            '<span class="castle-governor" style="font-size:12pt; color:var(--gold-pale);">' +
              (ownerId ? '<span class="castle-owner-fam" style="color:#fff; font-weight:bold; margin-right:6px;">' + esc(getClanFamilyName(ownerId, year)) + '</span>' : '') +
              (isCapProv ? '当主：' : '城主：') + '<b>' + esc(govName) + '</b>' + '</span>' +
          '</div>' +

          '<div class="stat-pills-grid-2 stat-pills-top">' +
            '<div class="stat-pill">' +
              '<span class="stat-pill-label"><span class="prov-stat-sp">石高</span></span>' +
              '<span class="stat-pill-val">' + Math.round(pEntry.kokudaka / 10000).toLocaleString() + '万石</span>' +
            '</div>' +
            '<div class="stat-pill">' +
              '<span class="stat-pill-label">駐留兵力</span>' +
              '<span class="stat-pill-val">' + fmtTroopsInThousands(pEntry.troops) + '</span>' +
            '</div>' +
          '</div>' +

          '<div class="castle-expanded-content" id="castleExpandedContent">' +
            '<div class="lore-paragraph-expanded" id="castleLoreBox">' +
              '<strong class="lore-castle-heading" style="color:var(--gold);">【' + esc(pEntry.castle) + 'の解説】</strong> ' +
              esc(cleanLoreText(cLore)) +
              (base.battleHistory ? '<br><strong style="color:#ff9f7f;">【合戦史】</strong> ' + esc(base.battleHistory) : '') +
            '</div>' +
          '<div class="stat-pills-grid-2 stat-pills-in-exp">' +
            '<div class="stat-pill">' +
              '<span class="stat-pill-label"><span class="prov-stat-sp">石高</span></span>' +
              '<span class="stat-pill-val">' + Math.round(pEntry.kokudaka / 10000).toLocaleString() + '万石</span>' +
            '</div>' +
            '<div class="stat-pill">' +
              '<span class="stat-pill-label">駐留兵力</span>' +
              '<span class="stat-pill-val">' + fmtTroopsInThousands(pEntry.troops) + '</span>' +
            '</div>' +
          '</div>' +
            specialtyHtml +
          '</div>';

        var loreBtn = document.getElementById('btnToggleCastleLore');
        var expBox = document.getElementById('castleExpandedContent');
        if (loreBtn && expBox) {
          loreBtn.onclick = function (e) {
            e.stopPropagation();
            var isOpen = expBox.classList.toggle('is-expanded');
            loreBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            var icon = loreBtn.querySelector('.lore-toggle-icon');
            if (icon) icon.textContent = isOpen ? '▲' : '▼';
          };
        }

        // ---------- 3. 右側下段：この国の武将一覧（城主表示のみ、家臣・浪人・主家・特技・能力値は省略） ----------
        var offListEl = document.getElementById('provOfficersList');
        var offCountBadge = document.getElementById('provOfficerCountBadge');
        offCountBadge.textContent = pEntry.officers.length + ' 名';

        if (pEntry.officers.length === 0) {
          if (!State.officersLoaded) {
            offListEl.innerHTML = '<div style="color:var(--text-sub); font-size:12pt; padding:10px 4px;">武将データをバックグラウンドで読み込み中…</div>';
          } else {
            offListEl.innerHTML = '<div style="color:var(--text-sub); font-size:12pt; padding:10px 4px;">この時代の' + esc(pEntry.name) + 'に記録されている主要武将はいません。</div>';
          }
        } else {
          offListEl.innerHTML = pEntry.officers.map(function (item) {
            var o = item.officer;
            var role = item.role;
            var isCastellan = (role === 'daimyo' || role === 'governor');
            var roleBadgeHtml = '';
            if (role === 'daimyo') {
              roleBadgeHtml = (isCapProv ? '<span class="role-badge role-daimyo">👑 当主</span>' : '<span class="role-badge role-daimyo">👑 当主・城主</span>');
            } else if (role === 'governor') {
              roleBadgeHtml = '<span class="role-badge role-governor">🏯 城主</span>';
            }

            var age = o.birthYear != null ? (year - Number(o.birthYear)) + '歳' : '年齢不詳';
            // 浪人の場合は dispClanId を null にして家紋を表示させない
            var isRonin = (o.clanId === 'ronin' || !o.clanId || o.clanId === 'null');
            var dispClanId = isRonin ? null : o.clanId;
            var clanCol = isRonin ? '#7f8c8d' : getClanColor(dispClanId);
            
            // 丸の中に「浪」が入るマークのHTML
            var isRonin = (o.clanId === 'ronin' || !o.clanId || o.clanId === 'null');
            var dispClanId = isRonin ? null : o.clanId;
            var clanCol = isRonin ? '#7f8c8d' : getClanColor(dispClanId);
            
            // 丸の中に「浪」が入るマークのHTML（文字ラベル「🍂 浪人」は削除）
            var roninMarkHtml = '<div style="width:30px;height:30px;border-radius:50%;background:#7f8c8d;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:11pt;color:#fff;border:1px solid rgba(255,255,255,0.4);" title="浪人">浪</div>';

            return (
              '<div class="officer-item-card" data-off-id="' + esc(o.id) + '" style="border-left-color:' + clanCol + ';">' +
                '<div style="width:30px;height:30px;flex-shrink:0;display:flex;align-items:center;justify-content:center;">' + 
                  (isRonin ? roninMarkHtml : renderKamonSvgHtml(dispClanId, 30)) + 
                '</div>' +
                '<div class="officer-item-main">' +
                  '<div class="officer-name-row">' +
                    '<span class="officer-name">' + esc(o.name) + '</span>' +
                    (isCastellan ? roleBadgeHtml : '') + // 浪人の場合はバッジを表示しない
                    '<span style="font-size:12pt; color:var(--text-sub);">（' + esc(age) + '）</span>' +
                  '</div>' +
                '</div>' +
              '</div>'
            );
          }).join('');

          offListEl.querySelectorAll('.officer-item-card').forEach(function (card) {
            card.onclick = function () {
              openOfficerBioModal(card.getAttribute('data-off-id'));
            };
          });
        }
      }

      // ==================== 武将列伝・人物詳細モーダル ====================
      async function openOfficerBioModal(officerId) {
        if (!State.officersLoaded || !State.scenariosFullLoaded) {
          await bgAllReadyPromise;
        }
        var requestedId = (typeof officerId === 'object' && officerId) ? officerId.id : officerId;
        // 一覧と同じ、年代別の改名済みコピーを列伝にも渡す。
        var o = (State.activeOfficers || []).find(function (off) { return off.id === requestedId; })
          || ((typeof officerId === 'object' && officerId) ? officerId : State.officerById.get(officerId));
        if (!o) return;
        var year = Number(State.currentScenario ? State.currentScenario.year : 1560);

        var displayClanId = getOfficerDisplayClanForBio(o.id);
        var fam = getClanFamilyName(displayClanId, year);
        var col = getClanColor(displayClanId);

        var mil = Number(o.military) || 0;
        var pol = Number(o.politic) || 0;
        var int = Number(o.intel) || 0;

        var lifeStr = (o.birthYear != null || o.deathYear != null)
          ? fmtYear(o.birthYear) + '年 〜 ' + fmtYear(o.deathYear) + '年' + ((o.birthYear != null && o.deathYear != null) ? '（享年 ' + (Number(o.deathYear) - Number(o.birthYear) + 1) + '）' : '')
          : '生没年不詳';

        var homeProvName = (State.provById.get(o.defaultProv) && State.provById.get(o.defaultProv).name) || PROV_JP_MAP[o.defaultProv] || '諸国';
        var appears = State.officerAppearMap.get(o.id) || [];

        var aliveScens = appears.length > 0
          ? appears
          : State.scenarios.filter(function (sc) {
              var sy = Number(sc.year);
              return o.birthYear != null && o.deathYear != null && (sy - o.birthYear >= 15 || (Array.isArray(sc.allowUnderage) && sc.allowUnderage.indexOf(o.id) !== -1 && sy >= o.birthYear)) && sy <= o.deathYear;
            }).map(function (sc) {
              return {
                scen: sc,
                clanId: o.clanId,
                provId: officerProvAtYear(o, Number(sc.year)) || o.defaultProv,
                isDaimyo: !!o.isDaimyo
              };
            });

        var scenHtml = aliveScens.length > 0
          ? aliveScens.map(function (a) {
              var pName = (State.provById.get(a.provId) && State.provById.get(a.provId).name) || PROV_JP_MAP[a.provId] || '';
              var cName = getClanFamilyName(a.clanId, a.scen.year);
              return (
                '<div class="bio-scen-item" data-jump-scen="' + esc(a.scen.id) + '" data-jump-prov="' + esc(a.provId) + '">' +
                  '<div style="font-weight:bold; color:var(--gold-bright); font-size:12.5pt;">' + fmtYear(a.scen.year) + '年 ' + esc(a.scen.title) + '</div>' +
                  '<div style="font-size:12pt; color:var(--text-sub); margin-top:2px;">' +
                    esc(cName) + (a.isDaimyo ? '（当主）' : '') + (pName ? ' ／ 📍' + esc(pName) : '') +
                  '</div>' +
                '</div>'
              );
            }).join('')
          : '<div style="color:var(--text-sub); font-size:12pt;">特定のシナリオ配属記録はありません。</div>';

        var body = document.getElementById('officerBioBody');
        body.innerHTML =
          '<div class="bio-header">' +
            '<div class="kamon-box" style="width:72px;height:72px;min-width:72px;">' + renderKamonSvgHtml(displayClanId, 58) + '</div>' +
            '<div>' +
              '<div class="bio-name">' + esc(o.name) + '</div>' +
              '<div class="bio-meta">' +
                '<span class="section-badge" style="background:' + col + '; color:#fff; border-color:rgba(255,255,255,0.4);">' + esc(fam) + '</span>' +
                '<span class="section-badge">本貫・ゆかり：' + esc(homeProvName) + '</span>' +
                '<span class="section-badge">⏳ ' + esc(lifeStr) + '</span>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="bio-bars-grid">' +
            '<div class="bio-stat-box"><div style="font-size:12pt; color:#ff8787;">武勇</div><div class="bio-stat-num" style="color:#ff8787;">' + mil + '</div></div>' +
            '<div class="bio-stat-box"><div style="font-size:12pt; color:#74b9ff;">内政</div><div class="bio-stat-num" style="color:#74b9ff;">' + pol + '</div></div>' +
            '<div class="bio-stat-box"><div style="font-size:12pt; color:#55efc4;">知略</div><div class="bio-stat-num" style="color:#55efc4;">' + int + '</div></div>' +
          '</div>' +

          '<div class="tactic-box">' +
            '<div class="tactic-name">✦ 特技・二つ名：【' + esc(o.skill || '忠勇の士') + '】</div>' +
          '</div>' +

          '<div style="margin-bottom:16px;">' +
            '<div style="font-size:13pt; font-weight:bold; color:var(--gold-bright); margin-bottom:6px;">📖 人物列伝</div>' +
            '<div class="lore-paragraph-expanded" style="min-height:0; font-size:12.5pt; line-height:1.75;">' + esc(cleanLoreText(o.lore)) + '</div>' +
          '</div>' +

          '<div>' +
            '<div style="font-size:13pt; font-weight:bold; color:var(--gold-bright); margin-bottom:4px;">🕰️ 登場シナリオ・時代履歴（クリックでその時代の地図へジャンプ）</div>' +
            '<div class="bio-scen-list">' + scenHtml + '</div>' +
          '</div>';

        body.querySelectorAll('[data-jump-scen]').forEach(function (item) {
          item.onclick = function () {
            var scId = item.getAttribute('data-jump-scen');
            var pid = item.getAttribute('data-jump-prov');
            closeModal('officerBioModal');
            closeModal('officerListModal');
            closeModal('provinceListModal');
            closeEncyclopedia();
            jumpToScenarioById(scId, pid);
          };
        });

        var bioModal = document.getElementById('officerBioModal');
        if (bioModal && bioModal.parentNode) {
          document.body.appendChild(bioModal);
        }
        openModal('officerBioModal');
      }

      // ==================== タイムスライダー＆時代フィルタリング連動（再クリックで全時代へ解除） ====================
      var SCALE_LABEL_INDICES = [];

      function initTimelineUI() {
        applyEraFilterAndRebuildSlider('all', { keepCurrentScen: true });

        var slider = document.getElementById('scenarioRangeSlider');
        slider.addEventListener('input', function (e) {
          stopTimelinePlay();
          selectScenarioByFilteredIndex(Number(e.target.value));
        });

        document.getElementById('btnPrevScen').onclick = function () {
          stopTimelinePlay();
          if (State.currentFilteredIdx > 0) {
            selectScenarioByFilteredIndex(State.currentFilteredIdx - 1);
          }
        };

        document.getElementById('btnNextScen').onclick = function () {
          stopTimelinePlay();
          if (State.currentFilteredIdx < State.filteredScenarios.length - 1) {
            selectScenarioByFilteredIndex(State.currentFilteredIdx + 1);
          }
        };

        document.getElementById('btnPlayTimeline').onclick = function () {
          if (State.playTimer) stopTimelinePlay();
          else startTimelinePlay();
        };

        // 時代フィルタリングボタン：
        // 押した時代のシナリオとメモリのみにスライダーをフィルタリングし、
        // 既に選択されている時代ボタンをもう一度押すと「全時代」に切り替わってフィルタリングが解除される仕組み
        document.querySelectorAll('#eraFilterBar .era-chip-btn').forEach(function (btn) {
          btn.onclick = function () {
            stopTimelinePlay();
            var clickedEra = btn.getAttribute('data-era');
            var nextEra = (clickedEra === 'all' || State.eraFilter === clickedEra) ? 'all' : clickedEra;
            applyEraFilterAndRebuildSlider(nextEra, { keepCurrentScen: nextEra === 'all' });
          };
        });

        // 画面幅変化（スマホ縦横回転やリサイズ）時に目盛り表示を動的再最適化
        window.addEventListener('resize', debounce(function () {
          renderSliderScaleBar();
        }, 150));
      }

      function applyEraFilterAndRebuildSlider(eraKey, opts) {
        var options = opts || {};
        State.eraFilter = eraKey || 'all';

        // 時代チップのアクティブ表示を同期
        document.querySelectorAll('#eraFilterBar .era-chip-btn').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-era') === State.eraFilter);
        });

        // 対象シナリオ配列をフィルタリング
        if (State.eraFilter === 'all') {
          State.filteredScenarios = State.scenarios.slice();
        } else {
          State.filteredScenarios = State.scenarios.filter(function (s) {
            return getEraKeyByYear(s.year) === State.eraFilter;
          });
          if (State.filteredScenarios.length === 0) {
            State.filteredScenarios = State.scenarios.slice();
          }
        }

        var slider = document.getElementById('scenarioRangeSlider');
        var total = State.filteredScenarios.length;
        slider.min = 0;
        slider.max = Math.max(0, total - 1);

        renderSliderScaleBar();

        if (options.keepCurrentScen && State.currentScenario) {
          var foundIdx = State.filteredScenarios.findIndex(function (s) {
            return String(s.id) === String(State.currentScenario.id);
          });
          if (foundIdx >= 0) {
            State.currentFilteredIdx = foundIdx;
            slider.value = foundIdx;
            updateScaleBarActive(foundIdx);
            return;
          }
        }

        selectScenarioByFilteredIndex(0);
      }

      function jumpToScenarioById(scenId, explicitProvId) {
        var targetScen = State.scenarios.find(function (s) { return String(s.id) === String(scenId); });
        if (!targetScen) return;
        var inFiltered = State.filteredScenarios.findIndex(function (s) { return String(s.id) === String(scenId); });
        if (inFiltered < 0) {
          applyEraFilterAndRebuildSlider('all', { keepCurrentScen: false });
          inFiltered = State.filteredScenarios.findIndex(function (s) { return String(s.id) === String(scenId); });
        }
        if (inFiltered >= 0) {
          selectScenarioByFilteredIndex(inFiltered, { explicitProvId: explicitProvId });
        }
      }

      // スライダーのつまみ位置（filteredScenarios の各インデックス）に対応した等間隔西暦メモリを描画
      function renderSliderScaleBar() {
        var bar = document.getElementById('sliderScaleBar');
        var total = State.filteredScenarios.length;
        if (total === 0) {
          bar.innerHTML = '';
          return;
        }

        var isMobile = (window.innerWidth || document.documentElement.clientWidth || 1024) <= 768;

        var html = '';
        SCALE_LABEL_INDICES = [];

        if (isMobile) {
          // スマートフォン向け：flexbox で両端揃えかつ完全等間隔で配置
          var labelCount = total <= 4 ? total : (total <= 8 ? 4 : 5);
          if (labelCount < 2) labelCount = Math.max(1, total);

          for (var k = 0; k < labelCount; k++) {
            var fIdx = labelCount > 1 ? Math.round(k * (total - 1) / (labelCount - 1)) : 0;
            SCALE_LABEL_INDICES.push(fIdx);

            var sc = State.filteredScenarios[fIdx];
            var yrText = fmtYear(sc ? sc.year : 0);

            html += '<div class="scale-tick-label" data-fscen-idx="' + fIdx + '" title="' + yrText + '年 ' + esc(sc ? sc.title : '') + '">' + esc(yrText) + '</div>';
          }
        } else {
          // PC向け：従来のロジックを完全維持（PC表示は変えない）
          for (var i = 0; i < total; i++) {
            var pct = total > 1 ? (i / (total - 1)) * 100 : 50;
            html += '<div class="scale-tick-mark" style="left:' + pct.toFixed(3) + '%;"></div>';
          }

          if (State.eraFilter !== 'all' || total <= 20) {
            for (var j = 0; j < total; j++) {
              SCALE_LABEL_INDICES.push(j);
            }
          } else {
            var segments = 12;
            for (var s = 0; s <= segments; s++) {
              var idx = Math.round(s * (total - 1) / segments);
              if (SCALE_LABEL_INDICES.indexOf(idx) === -1) {
                SCALE_LABEL_INDICES.push(idx);
              }
            }
          }

          // 同一年代の重複を解消（古代の240年重複など）
          var seenYears = new Set();
          var uniqueIndices = [];
          for (var u = 0; u < SCALE_LABEL_INDICES.length; u++) {
            var fI = SCALE_LABEL_INDICES[u];
            var yVal = State.filteredScenarios[fI] ? State.filteredScenarios[fI].year : null;
            if (u === 0 || u === SCALE_LABEL_INDICES.length - 1 || !seenYears.has(yVal)) {
              uniqueIndices.push(fI);
              seenYears.add(yVal);
            }
          }
          SCALE_LABEL_INDICES = uniqueIndices;

          for (var k = 0; k < SCALE_LABEL_INDICES.length; k++) {
            var fIdx = SCALE_LABEL_INDICES[k];
            var sc = State.filteredScenarios[fIdx];
            var leftPct = total > 1 ? (fIdx / (total - 1)) * 100 : 50;
            var yrText = fmtYear(sc.year);

            var alignStyle = '';
            if (leftPct <= 4) {
              alignStyle = 'transform: translateX(0); left: 0%;';
            } else if (leftPct >= 96) {
              alignStyle = 'transform: translateX(-100%); left: 100%;';
            } else {
              alignStyle = 'transform: translateX(-50%); left:' + leftPct.toFixed(3) + '%;';
            }

            html += '<div class="scale-tick-label" data-fscen-idx="' + fIdx + '" style="' + alignStyle + '" title="' + yrText + '年 ' + esc(sc.title) + '">' + esc(yrText) + '</div>';
          }
        }

        bar.innerHTML = html;

        bar.querySelectorAll('.scale-tick-label').forEach(function (lbl) {
          lbl.onclick = function () {
            stopTimelinePlay();
            selectScenarioByFilteredIndex(Number(lbl.getAttribute('data-fscen-idx')));
          };
        });
      }

      function updateScaleBarActive(currentIdx) {
        if (!SCALE_LABEL_INDICES.length) return;
        var closest = SCALE_LABEL_INDICES[0];
        var minDiff = Infinity;
        for (var i = 0; i < SCALE_LABEL_INDICES.length; i++) {
          var d = Math.abs(SCALE_LABEL_INDICES[i] - currentIdx);
          if (d < minDiff) {
            minDiff = d;
            closest = SCALE_LABEL_INDICES[i];
          }
        }
        document.querySelectorAll('#sliderScaleBar .scale-tick-label').forEach(function (lbl) {
          var idx = Number(lbl.getAttribute('data-fscen-idx'));
          lbl.classList.toggle('active', idx === closest);
        });
      }

      function applyComputedScenarioAndSelection(scen, options) {
        computeScenarioState(scen);

        if (options && options.explicitProvId && State.computedProvs.has(options.explicitProvId)) {
          selectProvinceOnMap(options.explicitProvId);
          return;
        }

        // 領国を選択して時代を進めた際、支配勢力が別の大名家に切り替わった後も
        // その選択領国と、その時点で統治している大名家の領土全体を継続してハイライト表示する
        if (State.selectedProvId && State.computedProvs.has(State.selectedProvId)) {
          selectProvinceOnMap(State.selectedProvId, { keepSheetState: true }); // 前・再生・次では、畳んだシートを押し上げない
        } else {
          resetAllSelectionAndHighlight();
        }
      }

      function selectScenarioByFilteredIndex(fIdx, opts) {
        if (fIdx < 0 || fIdx >= State.filteredScenarios.length) return;
        var options = opts || {};
        State.currentFilteredIdx = fIdx;
        var scen = State.filteredScenarios[fIdx];
        State.currentScenario = scen;
        var gameLink = document.getElementById('btnGoToGame');
        if (gameLink) gameLink.href = 'japan_slg.html?scenario=' + encodeURIComponent(scen.id);

        var slider = document.getElementById('scenarioRangeSlider');
        if (slider) slider.value = fIdx;
        updateScaleBarActive(fIdx);

        var yStr = fmtYear(scen.year) + '年';
        document.getElementById('hdrYear').textContent = yStr;
        document.getElementById('hdrGengo').textContent = scen.gengo || getEraLabel(getEraKeyByYear(scen.year));
        document.getElementById('hdrTitle').textContent = scen.title;

        document.getElementById('overlayScenTitle').innerHTML = '<span class="scen-title-year">【' + yStr + '】</span><span class="scen-title-text">' + esc(scen.title) + '</span>';
        document.getElementById('overlayScenSub').textContent = scen.subtitle ? '〜' + scen.subtitle + '〜' : (scen.gengo || '');
        document.getElementById('overlayScenDesc').textContent = scen.lore_background || scen.desc || '';
        var scenBoxForSub = document.getElementById('mapScenBox');
        if (scenBoxForSub) {
          scenBoxForSub.classList.toggle('no-subtitle', !scen.subtitle); // 副題なしの場合はスマホでもタイトルを表示
        }

        if (scen._isStub) {
          bgScenariosPromise.then(function () {
            if (State.currentScenario && String(State.currentScenario.id) === String(scen.id)) {
              if (State.currentScenario._isStub) {
                var fullScen = State.filteredScenarios.find(function (s) { return String(s.id) === String(scen.id); })
                  || State.scenarios.find(function (s) { return String(s.id) === String(scen.id); });
                if (fullScen && !fullScen._isStub) {
                  State.currentScenario = fullScen;
                  applyComputedScenarioAndSelection(fullScen, options);
                }
              } else if (options.explicitProvId && State.computedProvs.has(options.explicitProvId)) {
                selectProvinceOnMap(options.explicitProvId);
              }
            }
          });
          return;
        }

        applyComputedScenarioAndSelection(scen, options);
      }

      function startTimelinePlay() {
        var btn = document.getElementById('btnPlayTimeline');
        if (btn) {
          btn.classList.add('playing');
          btn.textContent = '■ 停止';
        }
        if (State.currentFilteredIdx >= State.filteredScenarios.length - 1) {
          selectScenarioByFilteredIndex(0);
        }
        clearInterval(State.playTimer);
        State.playTimer = setInterval(function () {
          if (State.currentFilteredIdx < State.filteredScenarios.length - 1) {
            selectScenarioByFilteredIndex(State.currentFilteredIdx + 1);
          } else {
            stopTimelinePlay();
          }
        }, 1200);
      }

      function stopTimelinePlay() {
        if (State.playTimer) {
          clearInterval(State.playTimer);
          State.playTimer = null;
        }
        var btn = document.getElementById('btnPlayTimeline');
        if (btn) {
          btn.classList.remove('playing');
          btn.textContent = '▶ 再生';
        }
      }

      // ==================== 「領国一覧」「武将一覧」モーダル ====================
      async function openProvinceListModal() {
        var modal = document.getElementById('provinceListModal');
        if (!modal) {
          modal = document.createElement('div');
          modal.id = 'provinceListModal';
          modal.className = 'modal-backdrop';
          modal.addEventListener('mousedown', function (e) {
            if (e.target === modal) modal.classList.add('hidden');
          });
          document.body.appendChild(modal);
        }
        modal.classList.remove('hidden');

        if (!State.officersLoaded || !State.scenariosFullLoaded) {
          modal.innerHTML =
            '<div class="modal-window"><div class="modal-head">' +
              '<div class="modal-head-title">読み込み中…</div>' +
              '<button type="button" class="modal-close-btn" id="closeProvListLoadingBtn">✕</button>' +
            '</div><div class="modal-body" style="padding:24px; color:var(--text-sub); font-size:12pt;">データをバックグラウンドで読み込み中…</div></div>';
          var closeLoadBtn = document.getElementById('closeProvListLoadingBtn');
          if (closeLoadBtn) closeLoadBtn.onclick = function () { modal.classList.add('hidden'); };
          await bgAllReadyPromise;
          if (modal.classList.contains('hidden')) return;
        }

        var activeClanId = State.highlightedClanId ? State.selectedClanId : null;
        var currentTab = activeClanId ? 'my' : 'all';
        var sortKey = 'kokudaka';
        var sortOrder = 'desc';
        var viewMode = 'province'; // 'province' | 'clan'
        var provSortKey = sortKey, provSortOrder = sortOrder;
        var clanSortKey = 'kokudaka', clanSortOrder = 'desc';
        var year = Number(State.currentScenario ? State.currentScenario.year : 1560);
        var allProvs = Array.from(State.computedProvs.values());
        var myProvs = activeClanId ? allProvs.filter(function (p) { return p.ownerId === activeClanId; }) : [];
        var selectedClanName = activeClanId ? getClanFamilyName(activeClanId, year) : '';

        modal.innerHTML =
          '<div class="modal-window">' +
            '<div class="modal-head">' +
              '<div class="modal-head-title">' +
                '<span class="modal-head-title-pc">❖ 領国録・城主と石高（' + fmtYear(year) + '年 ' + esc(State.currentScenario.title) + '）❖</span>' +
                '<span class="modal-head-title-sp">🗾 領国一覧（' + fmtYear(year) + '年）</span>' +
              '</div>' +
              '<button type="button" class="modal-close-btn" id="closeProvListBtn">✕</button>' +
            '</div>' +
            '<div class="modal-subbar">' +
              '<div class="modal-view-switch">' +
                '<button type="button" class="nav-btn game-go" id="viewProvBtn">領国別</button>' +
                '<button type="button" class="nav-btn" id="viewClanBtn">勢力別</button>' +
              '</div>' +
              '<div class="modal-subbar-tabs" id="provTabsWrap">' +
                (activeClanId ? '<button type="button" class="nav-btn ' + (currentTab === 'my' ? 'game-go' : '') + '" id="tabProvMy"><span class="tab-txt-pc">' + esc(selectedClanName) + 'の領国 (' + myProvs.length + '国)</span><span class="tab-txt-sp">🏯 自国 (' + myProvs.length + ')</span></button>' : '') +
                '<button type="button" class="nav-btn ' + (currentTab === 'all' ? 'game-go' : '') + '" id="tabProvAll"><span class="tab-txt-pc">天下の領国 (' + allProvs.length + '国)</span><span class="tab-txt-sp">🗾 全国 (' + allProvs.length + ')</span></button>' +
              '</div>' +
              '<div class="modal-subbar-controls">' +
                '<div class=\"modal-sort-bar-wrap\">' +
                  '<div class="modal-sort-chips" id="provSortChips"></div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="modal-body modal-table-body">' +
              '<div class="modal-table-scroll">' +
                '<table class="modal-data-table">' +
                  '<thead id="provListThead"><tr style="position:sticky; top:0; background:#261a12; border-bottom:2px solid var(--border-gold);">' +
                    '<th data-sort="name" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">国名 <span data-sort-ic="name">↕</span></th>' +
                    '<th data-sort="castle" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">居城 <span data-sort-ic="castle">↕</span></th>' +
                    '<th data-sort="region" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">地方 <span data-sort-ic="region">↕</span></th>' +
                    '<th data-sort="owner" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">支配大名 <span data-sort-ic="owner">↕</span></th>' +
                    '<th data-sort="governor" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">城主・当主 <span data-sort-ic="governor">↕</span></th>' +
                    '<th data-sort="military" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">武勇 <span data-sort-ic="military">↕</span></th>' +
                    '<th data-sort="politics" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">内政 <span data-sort-ic="politics">↕</span></th>' +
                    '<th data-sort="stratagem" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">知略 <span data-sort-ic="stratagem">↕</span></th>' +
                    '<th data-sort="troops" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">駐留兵力 <span data-sort-ic="troops">↕</span></th>' +
                    '<th data-sort="kokudaka" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">表高 <span data-sort-ic="kokudaka">▼</span></th>' +
                  '</tr></thead>' +
                  '<tbody id="provListTableBody"></tbody>' +
                '</table>' +
              '</div>' +
              '<div class="modal-cards-container" id="provCardsContainer"></div>' +
            '</div>' +
          '</div>';

        var tbodyEl = document.getElementById('provListTableBody');
        var theadEl = document.getElementById('provListThead');
        var provTheadHtml = theadEl.innerHTML;
        var CLAN_TH_STYLE = 'padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;';
        var clanTheadHtml = '<tr style="position:sticky; top:0; background:#261a12; border-bottom:2px solid var(--border-gold);">' +
          [['familyName','大名家'],['leaderName','当主'],['capital','本拠'],['provCount','支配州数'],['totalKoku','総石高'],['totalTroops','総兵力'],['military','武'],['politics','政'],['stratagem','知']].map(function (c) {
            return '<th data-sort="' + c[0] + '" style="' + CLAN_TH_STYLE + '">' + c[1] + ' <span data-sort-ic="' + c[0] + '"></span></th>';
          }).join('') + '</tr>';
        var CLAN_SORT_ITEMS = [
          { k: 'castle', label: '居城', sp: '居城', ic: '🏯' },
          { k: 'kokudaka', label: '石高', sp: '石高', ic: '🌾' },
          { k: 'troops', label: '兵力', sp: '兵力', ic: '👥' },
          { k: 'military', label: '武勇', sp: '武', ic: '武' },
          { k: 'politics', label: '内政', sp: '政', ic: '政' },
          { k: 'stratagem', label: '知略', sp: '知', ic: '知' }
        ];
        function isTextKey(k) { return ['name','castle','region','owner','governor','familyName','leaderName','capital'].indexOf(k) !== -1; }
        function bindHeaderSort() {
          modal.querySelectorAll('[data-sort]').forEach(function (thEl) {
            thEl.onclick = function () {
              var k = thEl.getAttribute('data-sort');
              if (sortKey === k) sortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
              else { sortKey = k; sortOrder = isTextKey(k) ? 'asc' : 'desc'; }
              renderList();
            };
          });
        }
        function setViewMode(m) {
          if (m === viewMode) return;
          if (viewMode === 'province') { provSortKey = sortKey; provSortOrder = sortOrder; } else { clanSortKey = sortKey; clanSortOrder = sortOrder; }
          viewMode = m;
          if (m === 'province') { sortKey = provSortKey; sortOrder = provSortOrder; theadEl.innerHTML = provTheadHtml; }
          else { sortKey = clanSortKey; sortOrder = clanSortOrder; theadEl.innerHTML = clanTheadHtml; }
          document.getElementById('viewProvBtn').classList.toggle('game-go', m === 'province');
          document.getElementById('viewClanBtn').classList.toggle('game-go', m === 'clan');
          var tw = document.getElementById('provTabsWrap'); if (tw) tw.classList.toggle('is-hidden-by-view', m === 'clan');
          bindHeaderSort();
          renderList();
        }
        var tabMy = document.getElementById('tabProvMy');
        var tabAll = document.getElementById('tabProvAll');

        var PROV_SORT_ITEMS = [
          { k: 'castle', label: '居城', sp: '居城', ic: '🏯' },
          { k: 'kokudaka', label: '石高', sp: '石高', ic: '🌾' },
          { k: 'troops', label: '兵力', sp: '兵力', ic: '👥' },
          { k: 'military', label: '武勇', sp: '武', ic: '武' },
          { k: 'politics', label: '内政', sp: '政', ic: '政' },
          { k: 'stratagem', label: '知略', sp: '知', ic: '知' }
        ];

        function updateSortIcons() {
          modal.querySelectorAll('[data-sort-ic]').forEach(function (ic) {
            var k = ic.getAttribute('data-sort-ic');
            if (sortKey !== k) {
              ic.textContent = '↕';
              ic.style.color = '#776655';
            } else {
              ic.textContent = sortOrder === 'asc' ? '▲' : '▼';
              ic.style.color = 'var(--gold-bright)';
            }
          });
          var chipsEl = document.getElementById('provSortChips');
          if (chipsEl) {
            chipsEl.innerHTML = (viewMode === 'clan' ? CLAN_SORT_ITEMS : PROV_SORT_ITEMS).map(function (item) {
              var isActive = sortKey === item.k;
              var arrow = isActive ? (sortOrder === 'asc' ? '▲' : '▼') : '';
              return '<button type="button" class="sort-chip-btn ' + (isActive ? 'active' : '') + '" data-prov-sort="' + item.k + '" title="' + item.label + 'で並べ替え" aria-label="' + item.label + '">' +
                '<span class="sort-chip-ic">' + item.ic + '</span> ' +
                '<span class="sort-chip-txt-pc">' + item.label + '</span>' +
                '<span class="sort-chip-txt-sp">' + item.sp + '</span>' +
                (arrow ? '<span class="sort-chip-arrow">' + arrow + '</span>' : '') +
              '</button>';
            }).join('');
            chipsEl.querySelectorAll('[data-prov-sort]').forEach(function (btn) {
              btn.onclick = function () {
                var k = btn.getAttribute('data-prov-sort');
                if (sortKey === k) {
                  sortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
                } else {
                  sortKey = k;
                  sortOrder = isTextKey(k) ? 'asc' : 'desc';
                }
                renderList();
              };
            });
          }
        }

        function renderClanList() {
          var cardsEl = document.getElementById('provCardsContainer');
          var rows = Array.from(State.computedClans.values()).filter(function (c) { return c && c.provIds && c.provIds.length > 0; }).map(function (c) {
            var capId = c.capitalProvId || c.provIds[0];
            var capProv = State.computedProvs.get(capId);
            var lo = c.leaderOfficer;
            return {
              c: c,
              capId: capId,
              capRegion: capProv ? capProv.region : '',
              familyName: getClanFamilyName(c.id, year) || String(c.id),
              leaderName: c.leaderName || (lo ? lo.name : '') || '―',
              capital: capProv ? (capProv.castle + '（' + capProv.name + '）') : '―',
              capCastle: capProv ? capProv.castle : '―',
              capName: capProv ? capProv.name : '',
              provCount: c.provIds.length,
              totalKoku: c.totalKoku || 0,
              totalTroops: c.totalTroops || 0,
              military: lo ? lo.military : null,
              politics: lo ? lo.politic : null,
              stratagem: lo ? lo.intel : null,
              isMine: c.id === activeClanId
            };
          });
          rows.sort(function (a, b) {
            var diff = 0;
            var latA = getProvNorthLat(a.capId);
            var latB = getProvNorthLat(b.capId);
            var regA = REGION_NORTH_ORDER[a.capRegion] || 99;
            var regB = REGION_NORTH_ORDER[b.capRegion] || 99;
            if (sortKey === 'capital' || sortKey === 'castle' || sortKey === 'familyName' || sortKey === 'leaderName') {
              diff = latB - latA;
              if (Math.abs(diff) < 0.001) {
                var tieKey = sortKey === 'castle' ? 'capCastle' : sortKey;
                diff = String(a[tieKey] || a.familyName).localeCompare(String(b[tieKey] || b.familyName), 'ja');
              }
            } else if (sortKey === 'kokudaka' || sortKey === 'totalKoku') {
              diff = a.totalKoku - b.totalKoku;
            } else if (sortKey === 'troops' || sortKey === 'totalTroops') {
              diff = a.totalTroops - b.totalTroops;
            } else if (sortKey === 'provCount') {
              diff = a.provCount - b.provCount;
            } else if (sortKey === 'military' || sortKey === 'politics' || sortKey === 'stratagem') {
              diff = (a[sortKey] ?? -1) - (b[sortKey] ?? -1);
            } else {
              diff = latB - latA;
            }
            if (diff === 0) diff = a.totalKoku - b.totalKoku;
            return sortOrder === 'desc' ? -diff : diff;
          });
          updateSortIcons();
          if (rows.length === 0) {
            tbodyEl.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:30px; color:#887766;">該当する勢力が見つかりません</td></tr>';
            if (cardsEl) cardsEl.innerHTML = '<div style="text-align:center; padding:30px; color:#887766;">該当する勢力が見つかりません</div>';
            return;
          }
          function nz(v) { return v != null ? v : '―'; }
          tbodyEl.innerHTML = rows.map(function (r) {
            return '<tr class="table-row-hover" data-row-clan="' + esc(r.capId) + '"' + (r.isMine ? ' style="background:rgba(212,175,55,0.12);"' : '') + '>' +
              '<td style="padding:9px; font-weight:bold; color:var(--gold-bright);">' + esc(r.familyName) + '</td>' +
              '<td style="padding:9px; color:#fff;">' + esc(r.leaderName) + '</td>' +
              '<td style="padding:9px; color:var(--gold-pale);">' + esc(r.capital) + '</td>' +
              '<td style="padding:9px; text-align:right; color:#fff;">' + r.provCount + '州</td>' +
              '<td style="padding:9px; text-align:right; font-weight:bold; color:var(--gold-bright);">' + (r.totalKoku / 10000).toFixed(1) + '万石</td>' +
              '<td style="padding:9px; text-align:right; color:#fff;">' + r.totalTroops.toLocaleString() + '人</td>' +
              '<td style="padding:9px; text-align:right; color:#ff9999;">' + nz(r.military) + '</td>' +
              '<td style="padding:9px; text-align:right; color:#99ff99;">' + nz(r.politics) + '</td>' +
              '<td style="padding:9px; text-align:right; color:#99ccff;">' + nz(r.stratagem) + '</td>' +
            '</tr>';
          }).join('');
          if (cardsEl) {
            cardsEl.innerHTML = rows.map(function (r, i) {
              return '<div class="clan-card' + (r.isMine ? ' is-mine' : '') + '" data-row-clan="' + esc(r.capId) + '">' +
                '<div class="card-head-row">' +
                  '<div class="card-title-group">' +
                    '<span class="clan-card-rank">' + (i + 1) + '</span>' +
                    '<span class="card-title-main">' + esc(r.familyName) + '</span>' +
                  '</div>' +
                  '<div class="clan-card-leader">当主 ' + esc(r.leaderName) + '</div>' +
                '</div>' +
                '<div class="card-info-row">' +
                  '<div class="card-info-item"><span class="card-lbl">本拠:</span> <span class="card-val">' + esc(r.capCastle) + (r.capName ? '<span class="clan-card-sub">（' + esc(r.capName) + '）</span>' : '') + '</span></div>' +
                  '<div class="card-stats-row">' +
                    '<span class="card-stat-pill"><strong>' + r.provCount + '州</strong></span>' +
                    '<span class="card-stat-pill highlight-gold"><strong>' + Math.round(r.totalKoku / 10000) + '万石</strong></span>' +
                    '<span class="card-stat-pill"><strong>兵' + Math.max(1, Math.round(r.totalTroops / 1000)) + '千</strong></span>' +
                    '<span class="stat-tag mil">武' + nz(r.military) + '</span>' +
                    '<span class="stat-tag pol">政' + nz(r.politics) + '</span>' +
                    '<span class="stat-tag int">知' + nz(r.stratagem) + '</span>' +
                  '</div>' +
                '</div>' +
              '</div>';
            }).join('');
          }
          modal.querySelectorAll('[data-row-clan]').forEach(function (el) {
            el.onclick = function () {
              var pid = el.getAttribute('data-row-clan');
              modal.classList.add('hidden');
              selectProvinceOnMap(pid);
            };
          });
        }

        function renderList() {
          if (viewMode === 'clan') { renderClanList(); return; }
          var allProvsNow = Array.from(State.computedProvs.values());
          var myProvsNow = activeClanId ? allProvsNow.filter(function (p) { return p.ownerId === activeClanId; }) : [];
          var source = (currentTab === 'my' && activeClanId) ? myProvsNow : allProvsNow;

          if (tabMy) tabMy.classList.toggle('game-go', currentTab === 'my');
          if (tabAll) tabAll.classList.toggle('game-go', currentTab === 'all');

          var rows = source.map(function (p) {
            var isBlank = !p.ownerId;
            var cEnt = p.ownerId ? State.computedClans.get(p.ownerId) : null;
            var isCap = !!(cEnt && cEnt.capitalProvId === p.id);
            var ownerName = isBlank ? '空白地' : getClanFamilyName(p.ownerId, year);
            var govOff = p.governor;
            var govName = isBlank ? '国人・土豪' : (govOff ? govOff.name : '城代');
            return {
              p: p,
              isBlank: isBlank,
              isCap: isCap,
              ownerName: ownerName,
              govOff: govOff,
              govName: govName,
              military: govOff ? govOff.military : null,
              politics: govOff ? govOff.politic : null,
              stratagem: govOff ? govOff.intel : null,
              kokudaka: p.kokudaka,
              troops: p.troops
            };
          });
          rows.sort(function (a, b) {
            var diff = 0;
            var latA = getProvNorthLat(a.p.id);
            var latB = getProvNorthLat(b.p.id);
            function ownerCapLat(r) {
              if (!r.p.ownerId) return getProvNorthLat(r.p.id);
              var ce = State.computedClans.get(r.p.ownerId);
              var cid = (ce && (ce.capitalProvId || (ce.provIds && ce.provIds[0]))) || r.p.id;
              return getProvNorthLat(cid);
            }
            var regA = REGION_NORTH_ORDER[a.p.region] || 99;
            var regB = REGION_NORTH_ORDER[b.p.region] || 99;
            function ownerCapRegion(r) {
              if (!r.p.ownerId) return r.p.region;
              var ce = State.computedClans.get(r.p.ownerId);
              var cid = (ce && (ce.capitalProvId || (ce.provIds && ce.provIds[0]))) || r.p.id;
              var cp = State.computedProvs.get(cid);
              return cp ? cp.region : r.p.region;
            }
            if (sortKey === 'name' || sortKey === 'castle') {
              diff = latB - latA;
              if (Math.abs(diff) < 0.001) {
                var strKey = sortKey === 'name' ? 'name' : 'castle';
                diff = a.p[strKey].localeCompare(b.p[strKey], 'ja');
              }
            } else if (sortKey === 'region') {
              diff = regA - regB;
              if (diff === 0) diff = latB - latA;
            } else if (sortKey === 'owner') {
              var oRegA = REGION_NORTH_ORDER[ownerCapRegion(a)] || 99;
              var oRegB = REGION_NORTH_ORDER[ownerCapRegion(b)] || 99;
              diff = ownerCapLat(b) - ownerCapLat(a);
              if (Math.abs(diff) < 0.001) diff = a.ownerName.localeCompare(b.ownerName, 'ja');
            } else if (sortKey === 'governor') {
              diff = latB - latA;
              if (Math.abs(diff) < 0.001) diff = a.govName.localeCompare(b.govName, 'ja');
            } else if (sortKey === 'military') {
              diff = (a.military ?? -1) - (b.military ?? -1);
            } else if (sortKey === 'politics') {
              diff = (a.politics ?? -1) - (b.politics ?? -1);
            } else if (sortKey === 'stratagem') {
              diff = (a.stratagem ?? -1) - (b.stratagem ?? -1);
            } else if (sortKey === 'troops') {
              diff = a.troops - b.troops;
            } else {
              diff = a.kokudaka - b.kokudaka;
            }
            return sortOrder === 'desc' ? -diff : diff;
          });

          updateSortIcons();

          var cardsEl = document.getElementById('provCardsContainer');
          if (rows.length === 0) {
            tbodyEl.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:30px; color:#887766;">該当する領国が見つかりません</td></tr>';
            if (cardsEl) cardsEl.innerHTML = '<div style="text-align:center; padding:30px; color:#887766;">該当する領国が見つかりません</div>';
            return;
          }

          // PCテーブル行
          tbodyEl.innerHTML = rows.map(function (r) {
            var badge = r.isBlank
              ? '<span class="role-badge role-ronin">空白</span>'
              : (r.isCap ? '<span class="role-badge role-daimyo">👑本拠</span>' : (r.govOff ? '<span class="role-badge role-governor">🏯城主</span>' : '<span class="role-badge role-vassal">城代</span>'));
            return (
              '<tr class="table-row-hover" data-row-prov="' + esc(r.p.id) + '">' +
                '<td style="padding:9px; font-weight:bold; color:#fff;">' + esc(r.p.name) + '</td>' +
                '<td style="padding:9px; color:var(--gold-pale);">🏯 ' + esc(r.p.castle) + '</td>' +
                '<td style="padding:9px; color:#aa9988; font-size:11pt;">' + esc(r.p.region) + '</td>' +
                '<td style="padding:9px; color:var(--gold-bright); font-weight:bold;">' + esc(r.ownerName) + '</td>' +
                '<td style="padding:9px;">' + badge + ' ' + esc(r.govName) + '</td>' +
                '<td style="padding:9px; text-align:right; color:#ff9999;">' + (r.military != null ? r.military : '—') + '</td>' +
                '<td style="padding:9px; text-align:right; color:#99ff99;">' + (r.politics != null ? r.politics : '—') + '</td>' +
                '<td style="padding:9px; text-align:right; color:#99ccff;">' + (r.stratagem != null ? r.stratagem : '—') + '</td>' +
                '<td style="padding:9px; text-align:right; color:#fff;">' + r.troops.toLocaleString() + '人</td>' +
                '<td style="padding:9px; text-align:right; font-weight:bold; color:var(--gold-bright);">' + (r.kokudaka / 10000).toFixed(1) + '万石</td>' +
              '</tr>'
            );
          }).join('');

          // スマホ用カード行
          if (cardsEl) {
            cardsEl.innerHTML = rows.map(function (r) {
              var badge = ''; // スマホ：城主の手前の空白・👑・🏯は省略（2026-11-09）
              return (
                '<div class="prov-card" data-row-prov="' + esc(r.p.id) + '">' +
                  '<div class="card-head-row">' +
                    '<div class="card-title-group">' +
                      '<span class="card-title-main">' + esc(r.p.name) + '</span>' +
                      '<span class="card-badge-region">' + esc(r.p.region) + '</span>' +
                      '<span class="card-badge-clan" style="color:var(--gold-bright); font-weight:bold;">' + esc(r.ownerName) + '</span>' +
                    '</div>' +
                    '<div>' + (badge ? badge + ' ' : '') + esc(r.govName) + '</div>' +
                  '</div>' +
                  '<div class="card-info-row">' +
                    '<div class="card-info-item">' +
                      '<span class="card-lbl">🏯 居城:</span> <span class="card-val">' + esc(r.p.castle) + '</span>' +
                    '</div>' +
                    '<div class="card-stats-row">' +
                      '<span class="card-stat-pill highlight-gold"><strong>' + Math.round(r.kokudaka / 10000) + '万石</strong></span>' +
                      '<span class="card-stat-pill"><strong>兵' + Math.max(1, Math.round(r.troops / 1000)) + '千人</strong></span>' +
                      '<span class="stat-tag mil">武' + (r.military != null ? r.military : '—') + '</span>' +
                      '<span class="stat-tag pol">政' + (r.politics != null ? r.politics : '—') + '</span>' +
                      '<span class="stat-tag int">知' + (r.stratagem != null ? r.stratagem : '—') + '</span>' +
                    '</div>' +
                  '</div>' +
                '</div>'
              );
            }).join('');
          }

          modal.querySelectorAll('[data-row-prov]').forEach(function (el) {
            el.onclick = function () {
              var pid = el.getAttribute('data-row-prov');
              modal.classList.add('hidden');
              selectProvinceOnMap(pid);
            };
          });
        }

        if (tabMy) tabMy.onclick = function () { currentTab = 'my'; renderList(); };
        if (tabAll) tabAll.onclick = function () { currentTab = 'all'; renderList(); };

        bindHeaderSort();
        document.getElementById('viewProvBtn').onclick = function () { setViewMode('province'); };
        document.getElementById('viewClanBtn').onclick = function () { setViewMode('clan'); };

        document.getElementById('closeProvListBtn').onclick = function () {
          modal.classList.add('hidden');
        };

        renderList();
      }

      async function openOfficerListModal() {
        var modal = document.getElementById('officerListModal');
        if (!modal) {
          modal = document.createElement('div');
          modal.id = 'officerListModal';
          modal.className = 'modal-backdrop';
          modal.addEventListener('mousedown', function (e) {
            if (e.target === modal) closeOffList();
          });
          document.body.appendChild(modal);
        }
        modal.classList.remove('hidden');

        if (!State.officersLoaded || !State.scenariosFullLoaded) {
          modal.innerHTML =
            '<div class="modal-window"><div class="modal-head">' +
              '<div class="modal-head-title">読み込み中…</div>' +
              '<button type="button" class="modal-close-btn" id="closeOffListLoadingBtn">✕</button>' +
            '</div><div class="modal-body" style="padding:24px; color:var(--text-sub); font-size:12pt;">データをバックグラウンドで読み込み中…</div></div>';
          var closeOffLoadBtn = document.getElementById('closeOffListLoadingBtn');
          if (closeOffLoadBtn) closeOffLoadBtn.onclick = function () { modal.classList.add('hidden'); };
          await bgAllReadyPromise;
          if (modal.classList.contains('hidden')) return;
        }

        var activeClanId = State.highlightedClanId ? State.selectedClanId : null;
        var currentTab = activeClanId ? 'my' : 'all';
        var sortKey = 'military';
        var sortOrder = 'desc';
        var searchQuery = '';
        var year = Number(State.currentScenario ? State.currentScenario.year : 1560);
        var allActive = State.activeOfficers || [];
        var myActive = activeClanId ? allActive.filter(function (o) { return o.clanId === activeClanId; }) : [];
        var roninActive = allActive.filter(function (o) { return o.clanId === 'ronin'; });
        var selectedClanName = activeClanId ? getClanFamilyName(activeClanId, year) : '';

        function getOfficerProvName(o) {
          var pid = (o.clanId && o.clanId !== 'ronin' && (o.assignedProvId || o._residenceProvId)) ? (o.assignedProvId || o._residenceProvId) : o.defaultProv;
          return (State.provById.get(pid) && State.provById.get(pid).name) || PROV_JP_MAP[pid] || '諸国';
        }

        function getOfficerStatusRank(o) {
          if (!o.clanId || o.clanId === 'ronin' || o.clanId === 'null') return 3;
          if (o.isDaimyo) return 0;
          if (o.assignedProvId) return 1;
          return 2;
        }

        modal.innerHTML =
          '<div class="modal-window">' +
            '<div class="modal-head">' +
              '<div class="modal-head-title">' +
                '<span class="modal-head-title-pc">❖ 参陣武将録・名将一覧（' + fmtYear(year) + '年 ' + esc(State.currentScenario.title) + '）❖</span>' +
                '<span class="modal-head-title-sp">👥 武将一覧（' + fmtYear(year) + '年）</span>' +
              '</div>' +
              '<button type="button" class="modal-close-btn" id="closeOffListBtn">✕</button>' +
            '</div>' +
            '<div class="modal-subbar">' +
              '<div class="modal-subbar-tabs">' +
                (activeClanId ? '<button type="button" class="nav-btn ' + (currentTab === 'my' ? 'game-go' : '') + '" id="tabOffMy"><span class="tab-txt-pc">' + esc(selectedClanName) + 'の武将 (' + myActive.length + '名)</span><span class="tab-txt-sp">配下 (' + myActive.length + ')</span></button>' : '') +
                '<button type="button" class="nav-btn ' + (currentTab === 'ronin' ? 'game-go' : '') + '" id="tabOffRonin"><span class="tab-txt-pc">浪人・未仕官 (' + roninActive.length + '名)</span><span class="tab-txt-sp">浪人 (' + roninActive.length + ')</span></button>' +
                '<button type="button" class="nav-btn ' + (currentTab === 'all' ? 'game-go' : '') + '" id="tabOffAll"><span class="tab-txt-pc">天下の武将 (' + allActive.length + '名)</span><span class="tab-txt-sp">全員 (' + allActive.length + ')</span></button>' +
              '</div>' +
              '<div class="modal-subbar-controls">' +
                '<div class="modal-search-box">' +
                  '<span class="modal-search-label modal-search-label-pc">検索:</span><span class="modal-search-label modal-search-label-sp"></span>' +
                  '<input type="search" id="offListSearchInput" value="" placeholder="武将名・所属・特技..." class="modal-search-input" autocomplete="off">' +
                '</div>' +
                '<div class="modal-sort-bar-wrap">' +
                  '<div class="modal-sort-chips" id="offSortChips"></div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="modal-body modal-table-body">' +
              '<div class="modal-table-scroll" id="offListTableScroll">' +
                '<table class="modal-data-table">' +
                  '<thead><tr style="position:sticky; top:0; background:#261a12; border-bottom:2px solid var(--border-gold);">' +
                    '<th data-sort="name" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">武将名 <span data-sort-ic="name">↕</span></th>' +
                    '<th data-sort="status" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">身分 <span data-sort-ic="status">↕</span></th>' +
                    '<th data-sort="prov" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">所在国 <span data-sort-ic="prov">↕</span></th>' +
                    '<th data-sort="clan" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">所属勢力 <span data-sort-ic="clan">↕</span></th>' +
                    '<th data-sort="age" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">年齢 <span data-sort-ic="age">↕</span></th>' +
                    '<th data-sort="military" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">武勇 <span data-sort-ic="military">▼</span></th>' +
                    '<th data-sort="intel" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">知略 <span data-sort-ic="intel">↕</span></th>' +
                    '<th data-sort="politic" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">内政 <span data-sort-ic="politic">↕</span></th>' +
                    '<th data-sort="skill" style="padding:10px; color:var(--gold-bright); cursor:pointer; white-space:nowrap; font-size:12pt;">特技・肩書 <span data-sort-ic="skill">↕</span></th>' +
                  '</tr></thead>' +
                  '<tbody id="offListTableBody"></tbody>' +
                '</table>' +
              '</div>' +
              '<div class="modal-cards-container" id="offCardsContainer"></div>' +
            '</div>' +
          '</div>';

        var tbodyEl = document.getElementById('offListTableBody');
        var tabMy = document.getElementById('tabOffMy');
        var tabRonin = document.getElementById('tabOffRonin');
        var tabAll = document.getElementById('tabOffAll');

        function closeOffList() {
          modal.classList.add('hidden');
        }
        document.getElementById('closeOffListBtn').onclick = closeOffList;

        var OFF_SORT_ITEMS = [
          { k: 'name', label: '名前', sp: '名前', ic: 'あ' },
          { k: 'prov', label: '所在', sp: '所在', ic: '🗾' },
          { k: 'age', label: '年齢', sp: '年齢', ic: '⏳' },
          { k: 'military', label: '武勇', sp: '武', ic: '武' },
          { k: 'politic', label: '内政', sp: '政', ic: '政' },
          { k: 'intel', label: '知略', sp: '知', ic: '知' }
        ];

        function updateSortIcons() {
          modal.querySelectorAll('[data-sort-ic]').forEach(function (ic) {
            var k = ic.getAttribute('data-sort-ic');
            if (sortKey !== k) {
              ic.textContent = '↕';
              ic.style.color = '#776655';
            } else {
              ic.textContent = sortOrder === 'asc' ? '▲' : '▼';
              ic.style.color = 'var(--gold-bright)';
            }
          });
          var chipsEl = document.getElementById('offSortChips');
          if (chipsEl) {
            chipsEl.innerHTML = OFF_SORT_ITEMS.map(function (item) {
              var isActive = sortKey === item.k;
              var arrow = isActive ? (sortOrder === 'asc' ? '▲' : '▼') : '';
              return '<button type="button" class="sort-chip-btn ' + (isActive ? 'active' : '') + '" data-off-sort="' + item.k + '" title="' + item.label + 'で並べ替え" aria-label="' + item.label + '">' +
                '<span class="sort-chip-ic">' + item.ic + '</span> ' +
                '<span class="sort-chip-txt-pc">' + item.label + '</span>' +
                '<span class="sort-chip-txt-sp">' + (item.sp || item.label) + '</span>' +
                (arrow ? '<span class="sort-chip-arrow">' + arrow + '</span>' : '') +
              '</button>';
            }).join('');
            chipsEl.querySelectorAll('[data-off-sort]').forEach(function (btn) {
              btn.onclick = function () {
                var k = btn.getAttribute('data-off-sort');
                if (sortKey === k) sortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
                else { sortKey = k; sortOrder = (k === 'name' || k === 'prov' || k === 'status' || k === 'age') ? 'asc' : 'desc'; }
                renderList();
              };
            });
          }
        }

        function renderList() {
          var allActiveNow = State.activeOfficers || [];
          var myActiveNow = activeClanId ? allActiveNow.filter(function (o) { return o.clanId === activeClanId; }) : [];
          var roninActiveNow = allActiveNow.filter(function (o) { return o.clanId === 'ronin'; });

          var source = allActiveNow;
          if (currentTab === 'my' && activeClanId) source = myActiveNow;
          else if (currentTab === 'ronin') source = roninActiveNow;

          if (tabMy) tabMy.classList.toggle('game-go', currentTab === 'my');
          if (tabRonin) tabRonin.classList.toggle('game-go', currentTab === 'ronin');
          if (tabAll) tabAll.classList.toggle('game-go', currentTab === 'all');

          var rows = source.map(function (o) {
            var cName = (o.clanId && o.clanId !== 'ronin') ? getClanFamilyName(o.clanId, year) : '浪人・未仕官';
            var provId = (o.clanId && o.clanId !== 'ronin' && (o.assignedProvId || o._residenceProvId)) ? (o.assignedProvId || o._residenceProvId) : (o.defaultProv || '');
            var provName = getOfficerProvName(o);
            var statusRank = getOfficerStatusRank(o);
            return {
              o: o,
              cName: cName,
              provId: provId,
              provName: provName,
              statusRank: statusRank
            };
          });

          if (searchQuery) {
            var q = searchQuery.trim().toLowerCase();
            rows = rows.filter(function (r) {
              var skills = (r.o.skill || '') + ' ' + (r.o.tactics || []).join(' ');
              return (r.o.name + ' ' + (r.o.ruby || '') + ' ' + r.cName + ' ' + r.provName + ' ' + skills).toLowerCase().indexOf(q) !== -1;
            });
          }

          rows.sort(function (a, b) {
            var diff = 0;
            if (sortKey === 'name') {
              diff = (a.o.ruby || a.o.name).localeCompare(b.o.ruby || b.o.name, 'ja');
            } else if (sortKey === 'status') {
              diff = a.statusRank - b.statusRank;
            } else if (sortKey === 'prov') {
              // 所在国：北から順（mapNo 順。同じ国は武将名五十音順）
              var latA = getProvNorthLat(a.provId);
              var latB = getProvNorthLat(b.provId);
              diff = latB - latA;
              if (Math.abs(diff) < 0.001) diff = (a.o.ruby || a.o.name).localeCompare(b.o.ruby || b.o.name, 'ja');
            } else if (sortKey === 'clan') {
              diff = a.cName.localeCompare(b.cName, 'ja');
            } else if (sortKey === 'age') {
              var bA = a.o.birthYear != null ? Number(a.o.birthYear) : (a.o.birth != null ? Number(a.o.birth) : null);
              var bB = b.o.birthYear != null ? Number(b.o.birthYear) : (b.o.birth != null ? Number(b.o.birth) : null);
              var ageA = bA != null ? (year - bA) : -999;
              var ageB = bB != null ? (year - bB) : -999;
              diff = ageA - ageB;
            }
            else if (sortKey === 'military') diff = (a.o.military || 0) - (b.o.military || 0);
            else if (sortKey === 'politic') diff = (a.o.politic || 0) - (b.o.politic || 0);
            else if (sortKey === 'intel') diff = (a.o.intel || 0) - (b.o.intel || 0);
            else if (sortKey === 'skill') {
              var sA = a.o.skill || (a.o.tactics ? a.o.tactics.join('・') : '');
              var sB = b.o.skill || (b.o.tactics ? b.o.tactics.join('・') : '');
              diff = sA.localeCompare(sB, 'ja');
            }
            return sortOrder === 'desc' ? -diff : diff;
          });

          updateSortIcons();

          var cardsEl = document.getElementById('offCardsContainer');
          if (rows.length === 0) {
            tbodyEl.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:30px; color:#887766;">該当する武将が見つかりません</td></tr>';
            if (cardsEl) cardsEl.innerHTML = '<div style="text-align:center; padding:30px; color:#887766;">該当する武将が見つかりません</div>';
            return;
          }

          // PCテーブル行
          tbodyEl.innerHTML = rows.map(function (r) {
            var o = r.o;
            var isRonin = (!o.clanId || o.clanId === 'ronin' || o.clanId === 'null');
            var bYear = o.birthYear != null ? Number(o.birthYear) : (o.birth != null ? Number(o.birth) : null);
            var age = (bYear != null && year >= bYear) ? (year - bYear) : null;
            var statusBadge = isRonin
              ? '<span class="role-badge role-ronin">🎋浪人</span>'
              : (o.isDaimyo
                ? '<span class="role-badge role-daimyo">👑当主</span>'
                : (o.assignedProvId ? '<span class="role-badge role-governor">🏯城主</span>' : '<span class="role-badge role-vassal">家臣</span>'));
            var skillsTxt = o.skill || (o.tactics && o.tactics.length ? o.tactics.slice(0, 3).join('・') : '—');
            return (
              '<tr class="table-row-hover" data-row-off="' + esc(o.id) + '">' +
                '<td style="padding:8px; font-weight:bold; color:#fff;">' + esc(o.name) + '</td>' +
                '<td style="padding:8px;">' + statusBadge + '</td>' +
                '<td style="padding:8px; color:var(--gold-pale);">' + esc(r.provName) + '</td>' +
                '<td style="padding:8px; color:var(--gold-bright); font-weight:bold;">' + esc(r.cName) + '</td>' +
                '<td style="padding:8px; text-align:right; color:#ccc;">' + (age != null ? age + '歳' : '—') + '</td>' +
                '<td style="padding:8px; text-align:right; color:#ff9999; font-weight:bold;">' + (o.military != null ? o.military : '—') + '</td>' +
                '<td style="padding:8px; text-align:right; color:#99ccff; font-weight:bold;">' + (o.intel != null ? o.intel : '—') + '</td>' +
                '<td style="padding:8px; text-align:right; color:#99ff99; font-weight:bold;">' + (o.politic != null ? o.politic : '—') + '</td>' +
                '<td style="padding:8px; font-size:10pt; color:var(--gold-pale);">' + esc(skillsTxt) + '</td>' +
              '</tr>'
            );
          }).join('');

          // スマホ用カード行
          if (cardsEl) {
            cardsEl.innerHTML = rows.map(function (r) {
              var o = r.o;
              var isRonin = (!o.clanId || o.clanId === 'ronin' || o.clanId === 'null');
              var bYear = o.birthYear != null ? Number(o.birthYear) : (o.birth != null ? Number(o.birth) : null);
              var age = (bYear != null && year >= bYear) ? (year - bYear) : null;
              var statusBadge = isRonin
                ? '<span class="role-badge role-ronin" title="浪人">浪</span>'
                : (o.isDaimyo
                  ? '<span class="role-badge role-daimyo" title="当主">👑</span>'
                  : (o.assignedProvId ? '<span class="role-badge role-governor" title="城主">🏯</span>' : ''));
              var skillsTxt = o.skill || (o.tactics && o.tactics.length ? o.tactics.slice(0, 3).join('・') : '');
              return (
                '<div class="off-card" data-row-off="' + esc(o.id) + '">' +
                  '<div class="card-head-row">' +
                    '<div class="card-title-group">' +
                      '<span class="card-title-main">' + esc(o.name) + '</span>' +
                      '<span class="card-badge-clan" style="color:var(--gold-bright); font-weight:bold;">' + esc(r.cName) + '</span>' +
                      '<span class="card-badge-region">📍 ' + esc(r.provName) + '</span>' +
                    '</div>' +
                    '<div>' + statusBadge + '</div>' +
                  '</div>' +
                  '<div class="card-stats-row">' +
                    '<span class="stat-tag mil">武 ' + (o.military != null ? o.military : (o.war != null ? o.war : '—')) + '</span>' +
                    '<span class="stat-tag pol">政 ' + (o.politic != null ? o.politic : (o.politics != null ? o.politics : '—')) + '</span>' +
                    '<span class="stat-tag int">知 ' + (o.intel != null ? o.intel : (o.stratagem != null ? o.stratagem : '—')) + '</span>' +
                    '<span class="card-stat-pill"><span>⏳ 年齢</span> <strong>' + (age != null ? age + '歳' : '—') + '</strong></span>' +
                    (skillsTxt ? '<span class="card-stat-pill" style="color:var(--gold-bright);"><span>✨ 特技</span> <strong>' + esc(skillsTxt) + '</strong></span>' : '') +
                  '</div>' +
                '</div>'
              );
            }).join('');
          }

          modal.querySelectorAll('[data-row-off]').forEach(function (el) {
            el.onclick = function () {
              var oid = el.getAttribute('data-row-off');
              if (oid) openOfficerBioModal(oid);
            };
          });
        }

        if (tabMy) tabMy.onclick = function () { currentTab = 'my'; renderList(); };
        if (tabRonin) tabRonin.onclick = function () { currentTab = 'ronin'; renderList(); };
        if (tabAll) tabAll.onclick = function () { currentTab = 'all'; renderList(); };

        var sInput = document.getElementById('offListSearchInput');
        var isComposing = false;
        var searchDebounceTimer = null;
        function doSearch() {
          searchQuery = sInput.value;
          renderList();
        }

        sInput.addEventListener('compositionstart', function () { isComposing = true; });
        sInput.addEventListener('compositionend', function () {
          isComposing = false;
          clearTimeout(searchDebounceTimer);
          doSearch();
        });
        sInput.addEventListener('input', function (e) {
          if (isComposing || (e && e.isComposing)) return;
          clearTimeout(searchDebounceTimer);
          searchDebounceTimer = setTimeout(doSearch, 150);
        });

        modal.querySelectorAll('[data-sort]').forEach(function (thEl) {
          thEl.onclick = function () {
            var k = thEl.getAttribute('data-sort');
            if (sortKey === k) sortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
            else { sortKey = k; sortOrder = (k === 'name' || k === 'clan' || k === 'prov' || k === 'status' || k === 'age' || k === 'skill') ? 'asc' : 'desc'; }
            renderList();
          };
        });

        renderList();
      }

      // ==================== ゲーム本編の「武将名鑑・大名名鑑 (Encyclopedia.js)」完全同一実装 ====================
      var GENDAI_BIRTH = 1890;
      var ERA_ALIAS = {
        nanbokucho: 'muromachi', nanboku: 'muromachi', azuchimomoyama: 'azuchi',
        azuchi_momoyama: 'azuchi', edo_early: 'edo', edo_mid: 'edo',
        edo_late: 'edo', meiji: 'bakumatsu'
      };
      var SORT_IC = { year: '⏳', total: 'Σ', military: '⚔', politic: '🌾', intel: '📜', max: '🗾', offs: '👥', count: '🎬', name: 'あ' };

      var DB = null;
      function buildMeikanDB() {
        if (DB) return DB;
        var officers = State.officers;
        var scenarios = State.scenarios;
        var provinces = State.provinces;
        var clansRaw = State.clans;
        var provName = Object.fromEntries(provinces.map(function (x) { return [x.id, x.name]; }));
        var govAll = State.governorsByScen || {};
        var capBase = State.clanCapitals || {};
        var provCastle = Object.fromEntries(provinces.map(function (x) { return [x.id, x.castle]; }));
        var lordOf = new Map();

        for (var sIdx = 0; sIdx < scenarios.length; sIdx++) {
          var sc = scenarios[sIdx];
          var aff = sc.officerAffiliations || {};
          var owners = sc.owners || {};
          var caps = sc.capitals || {};
          var ownedBy = {};
          Object.entries(owners).forEach(function (kv) {
            if (kv[1]) (ownedBy[kv[1]] = ownedBy[kv[1]] || []).push(kv[0]);
          });
          var capOf = {};
          Object.entries(ownedBy).forEach(function (kv) {
            var cid = kv[0], list = kv[1];
            var cand = [caps[cid], capBase[cid]].find(function (x) { return x && list.indexOf(x) !== -1; });
            var dm = Object.entries(aff).find(function (e) { return e[1] && e[1].clanId === cid && e[1].isDaimyo; });
            capOf[cid] = cand || (dm && list.indexOf(dm[1].defaultProv) !== -1 ? dm[1].defaultProv : (list.length === 1 ? list[0] : null));
          });
          var gov = {}, used = new Set();
          var setGov = function (pid, oid) {
            gov[pid] = oid;
            used.add(oid);
            lordOf.set(sc.id + '|' + oid, pid);
          };
          Object.entries(capOf).forEach(function (kv) {
            var cid = kv[0], pid = kv[1];
            if (!pid) return;
            var dm = Object.entries(aff).find(function (e) { return e[1] && e[1].clanId === cid && e[1].isDaimyo && !used.has(e[0]); });
            if (dm) setGov(pid, dm[0]);
          });
          var hist = govAll[String(sc.id)] || {};
          Object.entries(owners).forEach(function (kv) {
            var pid = kv[0], cid = kv[1];
            if (!cid || gov[pid] || capOf[cid] === pid || !hist[pid]) return;
            var t = hist[pid];
            var oid = aff[t] ? t : (Object.keys(aff).find(function (k) { return k === t; }) || (officers.find(function (x) { return x.id === t || x.name === t; }) || {}).id);
            if (oid && !used.has(oid) && !(aff[oid] && aff[oid].isDaimyo && aff[oid].clanId !== cid)) setGov(pid, oid);
          });
          var histIds = new Set(Object.values(hist));
          Object.entries(owners).forEach(function (kv) {
            var pid = kv[0], cid = kv[1];
            if (!cid || gov[pid] || capOf[cid] === pid) return;
            var m = Object.entries(aff).find(function (e) {
              var oid = e[0], a = e[1];
              return a && a.defaultProv === pid && a.clanId === cid && !a.isDaimyo && !used.has(oid)
                && !(oid.indexOf('off_jd_') === 0 && !histIds.has(oid)) && oid.indexOf('off_onin2_') !== 0 && oid !== 'off_dm_amago_1560';
            });
            if (m) setGov(pid, m[0]);
          });
        }

        var lordCastle = function (sc, oid) {
          var pid = lordOf.get(sc.id + '|' + oid);
          return pid ? ((sc.castles || {})[pid] || provCastle[pid] || '城') : null;
        };

        var provRegion = Object.fromEntries(provinces.map(function (x) { return [x.id, x.region]; }));
        var appear = new Map();
        var clanScen = new Map();
        var masterById = State.officerById;

        for (var i = 0; i < scenarios.length; i++) {
          var scItem = scenarios[i];
          var affObj = scItem.officerAffiliations || {};
          Object.entries(affObj).forEach(function (kv) {
            var oid = kv[0], a = kv[1];
            if (!appear.has(oid)) appear.set(oid, []);
            var m = masterById.get(oid);
            var prov = (a && a.defaultProv) || (m && (officerProvAtYear(m, Number(scItem.year)) || m.defaultProv)) || '';
            var cId = typeof a === 'string' ? a : (a && a.clanId);
            appear.get(oid).push({ sc: scItem, oid: oid, clanId: cId, prov: prov, isDaimyo: !!(a && a.isDaimyo) });
          });
          var byClan = {};
          Object.entries(scItem.owners || {}).forEach(function (kv) {
            if (kv[1]) (byClan[kv[1]] = byClan[kv[1]] || []).push(kv[0]);
          });
          Object.entries(byClan).forEach(function (kv) {
            var cid = kv[0], provs = kv[1];
            if (!provs.length) return;
            if (!clanScen.has(cid)) clanScen.set(cid, []);
            clanScen.get(cid).push({ sc: scItem, provs: provs });
          });
        }

        var clanName = function (id) { return (clansRaw[id] && clansRaw[id].family) || id || '浪人'; };
        var offs = officers.map(function (x) {
          var ap = appear.get(x.id) || [];
          var era = (x.birthYear != null && x.birthYear >= GENDAI_BIRTH) ? 'gendai'
            : ERA_ALIAS[x.era] || (ERAS.some(function (e) { return e.key === x.era; }) ? x.era : null)
            || (x.birthYear != null ? getEraKeyByYear(x.deathYear != null ? Math.round((x.birthYear + x.deathYear) / 2) : x.birthYear + 30) : (ap[0] ? getEraKeyByYear(Number(ap[0].sc.year)) : null));
          var clanSet = new Set([x.clanId].concat(ap.map(function (a) { return a.clanId; })).filter(Boolean));
          var provSet = new Set([x.defaultProv, x.assignedProvId].concat(ap.map(function (a) { return a.prov; })).filter(Boolean));
          return {
            o: x,
            era: era,
            ap: ap,
            clanSet: clanSet,
            provSet: provSet,
            scSet: new Set(ap.map(function (a) { return a.sc.id; })),
            key: String(x.name || '').toLowerCase(),
            total: (x.military || 0) + (x.intel || 0) + (x.politic || 0)
          };
        });

        var clanList = Object.entries(clansRaw).map(function (kv) {
          var id = kv[0], c = kv[1];
          var sc = (clanScen.get(id) || []).sort(function (a, b) { return Number(a.sc.year) - Number(b.sc.year); });
          var eras = new Set(sc.map(function (s) { return getEraKeyByYear(Number(s.sc.year)); }));
          var regions = new Set();
          var provSet = new Set();
          sc.forEach(function (s) {
            s.provs.forEach(function (p) {
              provSet.add(p);
              if (provRegion[p]) regions.add(provRegion[p]);
            });
          });
          var maxProv = sc.reduce(function (m, s) { return Math.max(m, s.provs.length); }, 0);
          return {
            id: id, c: c, sc: sc, eras: eras, regions: regions, provSet: provSet, maxProv: maxProv,
            key: ((c.family || '') + ' ' + id + ' ' + Object.values(c.leaders || {}).join(' ')).toLowerCase()
          };
        });

        var offCnt = new Map();
        offs.forEach(function (r) {
          r.clanSet.forEach(function (c) { offCnt.set(c, (offCnt.get(c) || 0) + 1); });
        });
        clanList.forEach(function (c) { c.offCount = offCnt.get(c.id) || 0; });
        var clanListShown = clanList.filter(function (c) { return c.offCount > 0; });

        DB = {
          officers: offs,
          scenarios: scenarios,
          provinces: provinces,
          clans: clansRaw,
          clanList: clanListShown,
          provName: provName,
          provRegion: provRegion,
          clanName: clanName,
          lordCastle: lordCastle,
          regions: Array.from(new Set(provinces.map(function (p) { return p.region; })))
        };
        return DB;
      }

      function mkKamonHTML(clanId, size) {
        var sz = size || 40;
        var c = DB && DB.clans[clanId];
        var color = (c && c.color) || '#555';
        var ids = [c && c.kamon ? c.kamon.replace(/^#/, '') : '', 'kamon-' + clanId].filter(Boolean);
        var found = ids.find(function (id) { return document.getElementById(id); });
        if (found) return '<svg class="mk-kamon" width="' + sz + '" height="' + sz + '" viewBox="0 0 32 32"><use href="#' + found + '"/></svg>';
        var ch = ((c && c.family) || '?').charAt(0);
        return '<span class="mk-kamon mk-kamon-fb" style="width:' + sz + 'px;height:' + sz + 'px;background:' + color + ';font-size:' + Math.round(sz * 0.5) + 'px">' + esc(ch) + '</span>';
      }

      var MINI = null;
      function miniMapHTML(pid) {
        if (!pid || !DB.provName[pid]) return '';
        if (!MINI) {
          MINI = {
            vb: '25 85 950 510',
            d: Object.fromEntries(DB.provinces.map(function (p) { return [p.id, p.d || p.svgPath || '']; }))
          };
        }
        var base = Object.entries(MINI.d).filter(function (kv) { return kv[0] !== pid; }).map(function (kv) { return '<path d="' + esc(kv[1]) + '"/>'; }).join('');
        return '<div class="mk-minimap" title="本拠：' + esc(DB.provName[pid]) + '"><svg viewBox="' + MINI.vb + '" preserveAspectRatio="xMidYMid meet"><g class="mk-mm-base">' + base + '</g><path class="mk-mm-hi" d="' + esc(MINI.d[pid]) + '"/></svg></div>';
      }

      // 仮想スクロールリスト（VList：ResizeObserver未対応ブラウザ向けフォールバック付き）
      function VList(el, rowH, renderRow, onPick) {
        var self = this;
        this.el = el;
        this.rowH = rowH;
        this.renderRow = renderRow;
        this.onPick = onPick;
        this.items = [];
        this.sel = null;
        el.innerHTML = '<div class="mk-vspace"></div><div class="mk-vrows"></div>';
        this.space = el.firstChild;
        this.rows = el.lastChild;
        el.addEventListener('scroll', function () { self.draw(); }, { passive: true });
        this.rows.addEventListener('click', function (e) {
          var r = e.target.closest('[data-i]');
          if (r) self.onPick(self.items[Number(r.dataset.i)], Number(r.dataset.i));
        });
        if (typeof ResizeObserver !== 'undefined') {
          this.ro = new ResizeObserver(function () { self.draw(); });
          this.ro.observe(el);
        }
      }
      VList.prototype.set = function (items) {
        this.items = items;
        this.space.style.height = (items.length * this.rowH) + 'px';
        this.el.scrollTop = 0;
        this.draw();
      };
      VList.prototype.draw = function () {
        var st = this.el.scrollTop, h = this.el.clientHeight || 600;
        var a = Math.max(0, Math.floor(st / this.rowH) - 6);
        var b = Math.min(this.items.length, Math.ceil((st + h) / this.rowH) + 6);
        var html = '';
        for (var i = a; i < b; i++) {
          html += '<div class="mk-row ' + (this.items[i] === this.sel ? 'sel' : '') + '" data-i="' + i + '" style="top:' + (i * this.rowH) + 'px;height:' + (this.rowH - 6) + 'px">' + this.renderRow(this.items[i]) + '</div>';
        }
        this.rows.innerHTML = html;
      };
      VList.prototype.destroy = function () {
        if (this.ro) this.ro.disconnect();
      };

      var SORT_SHORT = { total: '能力', military: '武', politic: '内', intel: '知', max: '版図' }; // スマホ用の短縮表記
      function sortBarHTML(keys) {
        return '<div class="mk-f mk-f-sort"><span>並び順</span><div class="mk-sortbar">' + keys.map(function (kv) {
          var k = kv[0], l = kv[1];
          var ic = (k === 'year' && keys[0][1] === '登場年') ? '📅' : (SORT_IC[k] || '・');
          var lbl = SORT_SHORT[k] ? '<span class="sb-pc">' + l + '</span><span class="sb-sp">' + SORT_SHORT[k] + '</span>' : l;
          return '<button type="button" class="mk-sb" data-k="' + k + '" title="' + l + '"><b class="mk-sb-ic">' + ic + '</b><span class="mk-sb-l">' + lbl + '</span><i></i></button>';
        }).join('') + '</div></div>';
      }

      function bindSortButtons(body, st, cb) {
        var btns = Array.from(body.querySelectorAll('.mk-sb'));
        function sync() {
          btns.forEach(function (b) {
            var on = b.dataset.k === st.k;
            b.classList.toggle('on', on);
            b.querySelector('i').textContent = on ? (st.asc ? '▲' : '▼') : '';
          });
        }
        btns.forEach(function (b) {
          b.onclick = function () {
            if (b.dataset.k === st.k) st.asc = !st.asc;
            else { st.k = b.dataset.k; st.asc = ['year', 'name'].indexOf(st.k) !== -1; }
            sync();
            cb();
          };
        });
        sync();
      }

      function setSelectOptions(sel, headHTML, bodyHTML) {
        var cur = sel.value;
        sel.innerHTML = headHTML + bodyHTML;
        var exists = Array.from(sel.options).some(function (o) { return o.value === cur; });
        sel.value = exists ? cur : '';
      }

      function optHTML(v, l) {
        return '<option value="' + esc(v) + '">' + esc(l) + '</option>';
      }

      function scenarioOptionsHTML(era) {
        return DB.scenarios.filter(function (s) {
          return !era || getEraKeyByYear(Number(s.year)) === era;
        }).map(function (s) {
          return optHTML(s.id, fmtYear(Number(s.year)) + '年 ' + s.title);
        }).join('');
      }

      function provOptionsHTML(reg) {
        var by = {};
        DB.provinces.filter(function (p) { return !reg || p.region === reg; }).forEach(function (p) {
          (by[p.region] = by[p.region] || []).push(p);
        });
        return Object.entries(by).map(function (kv) {
          return '<optgroup label="' + esc(kv[0]) + '">' + kv[1].map(function (p) { return optHTML(p.id, p.name); }).join('') + '</optgroup>';
        }).join('');
      }

      var mkOverlay = null, mkCurrent = null;

      function showMkDetail(body, on) {
        body.classList.toggle('mk-detail-open', on);
        if (mkOverlay) mkOverlay.classList.toggle('mk-in-detail', on);
      }

      function closeEncyclopedia() {
        if (mkCurrent && mkCurrent.destroy) mkCurrent.destroy();
        mkCurrent = null;
        if (mkOverlay) {
          var o = mkOverlay;
          mkOverlay = null;
          o.classList.remove('show');
          setTimeout(function () { o.remove(); }, 180);
        }
      }

      async function openEncyclopedia(kind, focusId) {
        if (!State.officersLoaded || !State.scenariosFullLoaded) {
          closeEncyclopedia();
          mkOverlay = document.createElement('div');
          mkOverlay.className = 'mk-overlay';
          mkOverlay.innerHTML =
            '<div class="mk-card" role="dialog" aria-modal="true">' +
              '<div class="mk-head">' +
                '<div class="mk-title"><span class="mk-title-icon">' + (kind === 'officer' ? '📜' : '🏯') + '</span>' +
                  '<span>' + (kind === 'officer' ? '武将名鑑' : '大名名鑑') + '</span></div>' +
                '<button type="button" class="mk-close" title="閉じる (Esc)">✕</button>' +
              '</div>' +
              '<div class="mk-body" style="padding:24px; color:var(--text-sub); font-size:12pt;">データをバックグラウンドで読み込み中…</div>' +
            '</div>';
          document.body.appendChild(mkOverlay);
          requestAnimationFrame(function () { if (mkOverlay) mkOverlay.classList.add('show'); });
          mkOverlay.addEventListener('mousedown', function (e) { if (e.target === mkOverlay) closeEncyclopedia(); });
          mkOverlay.querySelector('.mk-close').onclick = closeEncyclopedia;
          var pendingOverlay = mkOverlay;
          await bgAllReadyPromise;
          if (!mkOverlay || mkOverlay !== pendingOverlay) return;
        }
        buildMeikanDB();
        closeEncyclopedia();
        mkOverlay = document.createElement('div');
        mkOverlay.className = 'mk-overlay';
        mkOverlay.innerHTML =
          '<div class="mk-card" role="dialog" aria-modal="true">' +
            '<div class="mk-head">' +
              '<div class="mk-title"><span class="mk-title-icon">' + (kind === 'officer' ? '📜' : '🏯') + '</span>' +
                '<span>' + (kind === 'officer' ? '武将名鑑' : '大名名鑑') + '</span>' +
                '<small>' + (kind === 'officer' ? '— 古今の英傑列伝 —' : '— 群雄割拠・支配域の変遷 —') + '</small></div>' +
              '<div class="mk-tabs">' +
                '<button type="button" class="mk-tab ' + (kind === 'officer' ? 'on' : '') + '" data-k="officer"><span class="mk-tab-pc">📜 武将名鑑</span><span class="mk-tab-sp">📜 武将</span></button>' +
                '<button type="button" class="mk-tab ' + (kind === 'clan' ? 'on' : '') + '" data-k="clan"><span class="mk-tab-pc">🏯 大名名鑑</span><span class="mk-tab-sp">🏯 大名</span></button>' +
              '</div>' +
              '<button type="button" class="mk-back" aria-label="一覧へ戻る">◀</button>' +
              '<button type="button" class="mk-close" title="閉じる (Esc)">✕</button>' +
            '</div>' +
            '<div class="mk-body"></div>' +
          '</div>';

        document.body.appendChild(mkOverlay);
        requestAnimationFrame(function () { if (mkOverlay) mkOverlay.classList.add('show'); });

        // 枠外クリックでもとの画面に戻る
        mkOverlay.addEventListener('mousedown', function (e) { if (e.target === mkOverlay) closeEncyclopedia(); });
        mkOverlay.querySelector('.mk-close').onclick = closeEncyclopedia;
        mkOverlay.querySelector('.mk-back').onclick = function () {
          var b = mkOverlay.querySelector('.mk-body');
          if (mkCurrent && mkCurrent.stop) mkCurrent.stop();
          showMkDetail(b, false);
        };
        mkOverlay.querySelectorAll('.mk-tab').forEach(function (b) {
          b.onclick = function () { if (b.dataset.k !== kind) openEncyclopedia(b.dataset.k); };
        });

        var body = mkOverlay.querySelector('.mk-body');
        mkCurrent = kind === 'officer' ? new OfficerMeikanView(body, focusId) : new ClanMeikanView(body, focusId);
      }

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && mkOverlay) {
          e.stopPropagation();
          closeEncyclopedia();
        }
      }, true);

      // 武将名鑑ビュー（ゲーム本編 OfficerView と完全同一）
      function OfficerMeikanView(body, focusId) {
        var self = this;
        this.body = body;
        var clanOpts = DB.clanList.slice().sort(function (a, b) {
          return a.c.family.localeCompare(b.c.family, 'ja');
        }).map(function (c) { return optHTML(c.id, c.c.family); }).join('');

        body.innerHTML =
          '<div class="mk-filters">' +
            '<label class="mk-f mk-f-search"><span>名前検索</span><input type="search" class="mk-q" placeholder="武将名（例：信長）"></label>' +
            '<label class="mk-f mk-f-hide-sp"><span>大名家</span><select class="mk-clan"><option value="">すべての大名家</option>' + clanOpts + '</select></label>' +
            '<label class="mk-f"><span>年代</span><select class="mk-era"><option value="">すべての時代</option>' + ERAS.map(function (e) { return optHTML(e.key, e.label); }).join('') + '</select></label>' +
            '<label class="mk-f mk-f-hide-sp"><span>シナリオ</span><select class="mk-scen"><option value="">指定なし</option>' + scenarioOptionsHTML() + '</select></label>' +
            '<label class="mk-f"><span>国</span><select class="mk-prov"><option value="">すべての国</option>' + provOptionsHTML() + '</select></label>' +
            sortBarHTML([['year', '年齢'], ['total', '能力合計'], ['military', '武勇'], ['politic', '内政'], ['intel', '知略']]) +
            '<button type="button" class="mk-reset">条件解除</button>' +
          '</div>' +
          '<div class="mk-eras">' + [''].concat(ERAS.map(function (e) { return e.key; })).map(function (k) {
            return '<button type="button" class="mk-chip ' + (k === '' ? 'on' : '') + '" data-era="' + k + '">' + (k ? '<span class="era-txt-pc">' + getEraLabel(k) + '</span><span class="era-txt-sp">' + ({sengoku:'戦国',azuchi:'安土',bakumatsu:'近代'}[k] || getEraLabel(k)) + '</span>' : '<span class="era-txt-pc">全時代</span><span class="era-txt-sp">全て</span>') + '</button>';
          }).join('') + '</div>' +
          '<div class="mk-main">' +
            '<div class="mk-listwrap"><div class="mk-count"></div><div class="mk-list"></div></div>' +
            '<div class="mk-detail"><div class="mk-empty">左の一覧から武将を選ぶと、<br>能力・列伝・登場シナリオが表示されます。</div></div>' +
          '</div>';

        var $ = function (s) { return body.querySelector(s); };
        this.$ = $;
        this.list = new VList($('.mk-list'), 70, function (r) { return self.row(r); }, function (r) { self.pick(r); });
        var upd = function () { self.filter(); };
        var cascade = function () { setSelectOptions($('.mk-scen'), '<option value="">指定なし</option>', scenarioOptionsHTML($('.mk-era').value)); };
        $('.mk-q').addEventListener('input', debounce(upd, 140));
        this.sort = { k: 'year', asc: true };
        bindSortButtons(body, this.sort, upd);
        ['.mk-clan', '.mk-scen', '.mk-prov'].forEach(function (s) { $(s).addEventListener('change', upd); });
        $('.mk-era').addEventListener('change', function () { self.syncChips(); cascade(); upd(); });
        body.querySelectorAll('.mk-chip').forEach(function (c) {
          c.onclick = function () {
            var clicked = c.dataset.era;
            $('.mk-era').value = ($('.mk-era').value === clicked && clicked !== '') ? '' : clicked;
            self.syncChips();
            cascade();
            upd();
          };
        });
        $('.mk-reset').onclick = function () {
          $('.mk-q').value = '';
          ['.mk-clan', '.mk-era', '.mk-scen', '.mk-prov'].forEach(function (s) { $(s).value = ''; });
          self.syncChips();
          cascade();
          upd();
        };
        this.filter();
        if (focusId) {
          var found = DB.officers.find(function (r) { return r.o.id === focusId; });
          if (found) this.pick(found);
        }
      }
      OfficerMeikanView.prototype.syncChips = function () {
        var v = this.$('.mk-era').value;
        this.body.querySelectorAll('.mk-chip').forEach(function (c) { c.classList.toggle('on', c.dataset.era === v); });
      };
      OfficerMeikanView.prototype.filter = function () {
        var $ = this.$;
        var q = $('.mk-q').value.trim().toLowerCase(), era = $('.mk-era').value,
            scen = $('.mk-scen').value, prov = $('.mk-prov').value;
        var sc = scen ? DB.scenarios.find(function (s) { return String(s.id) === String(scen); }) : null;
        var sy = sc ? Number(sc.year) : null;
        var terms = q.split(/\s+/).filter(Boolean);
        var base = DB.officers.filter(function (r) {
          if (terms.length && !terms.every(function (t) { return r.key.indexOf(t) !== -1; })) return false;
          if (era && r.era !== era) return false;
          if (prov && !r.provSet.has(prov)) return false;
          if (sc) {
            var o = r.o;
            var alive = o.birthYear != null && o.birthYear + 12 <= sy && (o.deathYear == null || o.deathYear >= sy);
            if (o.nonAppearing && !r.scSet.has(String(sc.id))) return false;
            if (Array.isArray(sc.excludeOfficers) && sc.excludeOfficers.indexOf(o.id) !== -1) return false;
            if (o.lateDebut && sy < 1878) return false;
            if (o.debutYear != null && Number.isFinite(Number(o.debutYear)) && sy < Number(o.debutYear) && !r.scSet.has(String(sc.id))) return false;
            if (sc.fieldLandedOnly && !r.scSet.has(String(sc.id))) return false;
            if (!r.scSet.has(scen) && !alive) return false;
          }
          return true;
        });
        var present = new Set();
        base.forEach(function (r) { r.clanSet.forEach(function (c) { present.add(c); }); });
        var clanOpts = DB.clanList.filter(function (c) { return present.has(c.id); }).sort(function (a, b) {
          return a.c.family.localeCompare(b.c.family, 'ja');
        }).map(function (c) { return optHTML(c.id, c.c.family); }).join('');
        if (clanOpts !== this.lastClanOpts) {
          this.lastClanOpts = clanOpts;
          setSelectOptions($('.mk-clan'), '<option value="">すべての大名家</option>', clanOpts);
        }
        var clan = $('.mk-clan').value;
        var res = clan ? base.filter(function (r) { return r.clanSet.has(clan); }) : base.slice();
        var k = this.sort.k, asc = this.sort.asc;
        var val = function (r) { return k === 'year' ? r.o.birthYear : k === 'total' ? r.total : r.o[k]; };
        res.sort(function (a, b) {
          var x = val(a), y = val(b);
          if (x == null) return y == null ? 0 : 1;
          if (y == null) return -1;
          return asc ? x - y : y - x;
        });
        this.scenCtx = sc;
        $('.mk-count').innerHTML = '該当 <b>' + res.length.toLocaleString() + '</b> 名 <span>/ 全' + DB.officers.length.toLocaleString() + '名</span>';
        this.list.set(res);
      };
      OfficerMeikanView.prototype.row = function (r) {
        var o = r.o;
        var cid = o.clanId;
        if (this.scenCtx) {
          var a = r.ap.find(function (x) { return x.sc.id === this.scenCtx.id; });
          if (a) cid = a.clanId;
        }
        if (!cid || cid === 'ronin') cid = getOfficerDisplayClanForBio(o.id);
        var col = (DB.clans[cid] && DB.clans[cid].color) || '#666';
        return '<div class="mk-row-bar" style="background:' + col + '"></div>' +
          '<div class="mk-row-kamon">' + mkKamonHTML(cid, 34) + '</div>' +
          '<div class="mk-row-main"><div class="mk-row-name">' + esc(o.name) + (o.isDaimyo ? '<em class="mk-badge">当主</em>' : '') + '</div>' +
            '<div class="mk-row-sub">' + esc(DB.clanName(cid)) + '・' + esc(DB.provName[o.defaultProv] || '') + '</div></div>' +
          '<div class="mk-row-side"><span class="mk-era-tag era-' + r.era + '">' + getEraLabel(r.era) + '</span>' + this.sideVal(r) + '</div>';
      };
      OfficerMeikanView.prototype.sideVal = function (r) {
        var k = this.sort.k, o = r.o;
        if (k === 'year') return '<span class="mk-row-total"><small class="mk-vl">生年</small>' + (o.birthYear != null ? esc(fmtYear(o.birthYear)) + '<small class="mk-unit">年</small>' : '—') + '</span>';
        var L = { total: '合計', military: '武勇', politic: '内政', intel: '知略' }[k];
        return '<span class="mk-row-total"><small class="mk-vl">' + L + '</small>' + (k === 'total' ? r.total : (o[k] ?? 0)) + '</span>';
      };
      OfficerMeikanView.prototype.homeProv = function (r) {
        var o = r.o;
        var cands = [o.defaultProv, o.assignedProvId].concat(r.ap.map(function (a) { return a.prov; }));
        return cands.find(function (p) { return p && DB.provName[p]; }) || null;
      };
      OfficerMeikanView.prototype.pick = function (r) {
        this.list.sel = r;
        this.list.draw();
        showMkDetail(this.body, true);
        var o = r.o;
        var dispClanId = getOfficerDisplayClanForBio(o.id);
        var c = DB.clans[dispClanId];
        var col = (c && c.color) || '#8c734b';
        var stats = [['武勇', 'military', '⚔'], ['内政', 'politic', '🌾'], ['知略', 'intel', '📜']];
        var bars = stats.map(function (st) {
          var l = st[0], k = st[1], ic = st[2];
          var v = o[k] ?? 0;
          var bg = v >= 90 ? 'linear-gradient(90deg,#d4af37,#ffd700)' : v >= 70 ? 'linear-gradient(90deg,#8e5b1f,#d4af37)' : 'linear-gradient(90deg,#4a3a28,#8c734b)';
          return '<div class="mk-stat"><span>' + ic + ' ' + l + '</span><div class="mk-bar"><i style="width:' + Math.min(100, v) + '%;background:' + bg + '"></i></div><b class="' + (v >= 90 ? 'hi' : '') + '">' + v + '</b></div>';
        }).join('');
        var ap = r.ap.slice().sort(function (a, b) { return Number(a.sc.year) - Number(b.sc.year); });
        var apHTML = ap.length ? ap.map(function (a) {
          var isRoninAp = (!a.clanId || a.clanId === 'ronin');
          var lc = isRoninAp ? null : DB.lordCastle(a.sc, a.oid);
          var cCol = (DB.clans[a.clanId] && DB.clans[a.clanId].color) || '#666';
          return '<div class="mk-ap"><span class="mk-ap-y">' + fmtYear(Number(a.sc.year)) + '</span><span class="mk-ap-t">' + esc(a.sc.title) + '</span>' +
            '<span class="mk-ap-c" style="border-color:' + cCol + '">' + esc(DB.clanName(a.clanId)) + (!isRoninAp && a.isDaimyo ? '（当主）' : '') + (lc ? '・城主（' + esc(lc) + '）' : '') + '</span>' +
            '<span class="mk-ap-p">' + esc(DB.provName[a.prov] || a.prov || '') + '</span></div>';
        }).join('') : (o.nonAppearing
          ? '<div class="mk-note">史実シナリオの配置対象外（未登場）です。</div>'
          : '<div class="mk-note">シナリオ固有の配属記録なし。本籍「' + esc(DB.provName[o.defaultProv] || '不明') + '」・' + esc(DB.clanName(dispClanId)) + '所属として、生没年に応じ登場します。</div>');
        var life = (o.birthYear != null || o.deathYear != null)
          ? fmtYear(o.birthYear) + '年 〜 ' + fmtYear(o.deathYear) + '年' + (o.birthYear != null && o.deathYear != null ? '（享年' + (o.deathYear - o.birthYear + 1) + '）' : '')
          : '生没年不詳';
        var d = this.$('.mk-detail');
        d.innerHTML =
          '<div class="mk-dcard" style="--clan:' + col + '">' +
            '<div class="mk-dhead">' +
              '<div class="mk-dkamon">' + mkKamonHTML(dispClanId, 72) + '</div>' +
              '<div class="mk-dname">' + esc(o.name) +
                '<div class="mk-dmeta"><span class="mk-pill" style="background:' + col + '">' + esc(DB.clanName(dispClanId)) + '</span>' +
                '<span class="mk-pill ghost">' + getEraLabel(r.era) + '</span>' + (o.isDaimyo ? '<span class="mk-pill gold">大名家当主</span>' : '') +
                '<span class="mk-pill ghost">本拠 ' + esc(DB.provName[o.defaultProv] || '—') + '</span></div>' +
                '<div class="mk-life">⏳ ' + life + '</div></div>' +
              miniMapHTML(this.homeProv(r)) +
            '</div>' +
            '<div class="mk-dgrid">' +
              '<div class="mk-panel"><h4>能力</h4><div class="mk-statwrap"><div class="mk-bars">' + bars + '</div><div class="mk-total"><span>総合</span><b>' + r.total + '</b><small>／300</small></div></div></div>' +
              '<div class="mk-panel"><h4>特技</h4><div class="mk-skill">✦ ' + esc(o.skill || 'なし') + '</div></div>' +
            '</div>' +
            '<div class="mk-panel"><h4>列伝</h4><p class="mk-lore">' + esc(cleanLoreText(o.lore)) + '</p></div>' +
            '<div class="mk-panel"><h4>登場シナリオ <small>' + ap.length + '件</small></h4><div class="mk-aps">' + apHTML + '</div></div>' +
          '</div>';
        d.scrollTop = 0;
      };
      OfficerMeikanView.prototype.destroy = function () {
        this.list.destroy();
      };

      // 大名名鑑ビュー（ゲーム本編 ClanView と完全同一）
      function ClanMeikanView(body, focusId) {
        var self = this;
        this.body = body;
        body.innerHTML =
          '<div class="mk-filters">' +
            '<label class="mk-f mk-f-search"><span>家名検索</span><input type="search" class="mk-q" placeholder="家名・当主名（例：織田、信長）"></label>' +
            '<label class="mk-f"><span>年代</span><select class="mk-era"><option value="">すべての時代</option>' + ERAS.filter(function (e) { return !e.officerOnly; }).map(function (e) { return optHTML(e.key, e.label); }).join('') + '</select></label>' +
            '<label class="mk-f mk-f-hide-sp"><span>シナリオ</span><select class="mk-scen"><option value="">指定なし</option>' + scenarioOptionsHTML() + '</select></label>' +
            '<label class="mk-f mk-f-hide-sp"><span>地方</span><select class="mk-reg"><option value="">すべての地方</option>' + DB.regions.map(function (r) { return optHTML(r, r); }).join('') + '</select></label>' +
            '<label class="mk-f"><span>国</span><select class="mk-prov"><option value="">すべての国</option>' + provOptionsHTML() + '</select></label>' +
            sortBarHTML([['max', '最大版図'], ['year', '登場年'], ['offs', '武将数'], ['count', '登場数'], ['name', '家名']]) +
            '<label class="mk-f mk-f-chk"><input type="checkbox" class="mk-only" checked><span>シナリオ登場家のみ</span></label>' +
          '</div>' +
          '<div class="mk-main">' +
            '<div class="mk-listwrap"><div class="mk-count"></div><div class="mk-list"></div></div>' +
            '<div class="mk-detail"><div class="mk-empty">左の一覧から大名家を選ぶと、<br>家紋・当主・シナリオごとの支配域の変遷が地図で表示されます。</div></div>' +
          '</div>';

        var $ = function (s) { return body.querySelector(s); };
        this.$ = $;
        this.list = new VList($('.mk-list'), 70, function (r) { return self.row(r); }, function (r) { self.pick(r); });
        $('.mk-q').addEventListener('input', debounce(function () { self.filter(); }, 140));
        this.sort = { k: 'max', asc: false };
        bindSortButtons(body, this.sort, function () { self.filter(); });
        ['.mk-scen', '.mk-prov', '.mk-only'].forEach(function (s) { $(s).addEventListener('change', function () { self.filter(); }); });
        $('.mk-era').addEventListener('change', function () {
          setSelectOptions($('.mk-scen'), '<option value="">指定なし</option>', scenarioOptionsHTML($('.mk-era').value));
          self.filter();
        });
        $('.mk-reg').addEventListener('change', function () {
          setSelectOptions($('.mk-prov'), '<option value="">すべての国</option>', provOptionsHTML($('.mk-reg').value));
          self.filter();
        });
        this.filter();
        if (focusId) {
          var found = DB.clanList.find(function (c) { return c.id === focusId; });
          if (found) this.pick(found);
        }
      }
      ClanMeikanView.prototype.filter = function () {
        var $ = this.$, q = $('.mk-q').value.trim().toLowerCase(), era = $('.mk-era').value,
            scen = $('.mk-scen').value, reg = $('.mk-reg').value, prov = $('.mk-prov').value,
            only = $('.mk-only').checked;
        var res = DB.clanList.filter(function (c) {
          if (only && !c.sc.length) return false;
          if (q && !q.split(/\s+/).every(function (t) { return c.key.indexOf(t) !== -1; })) return false;
          if (era && !c.eras.has(era)) return false;
          if (scen && !c.sc.some(function (s) { return String(s.sc.id) === String(scen); })) return false;
          if (reg && !c.regions.has(reg)) return false;
          if (prov && !c.provSet.has(prov)) return false;
          return true;
        });
        var fy = function (c) { return c.sc.length ? Number(c.sc[0].sc.year) : 99999; };
        var k = this.sort.k, asc = this.sort.asc, d = asc ? 1 : -1;
        var v = function (c) { return k === 'max' ? c.maxProv : k === 'offs' ? c.offCount : k === 'count' ? c.sc.length : fy(c); };
        res.sort(k === 'name'
          ? function (a, b) { return d * a.c.family.localeCompare(b.c.family, 'ja'); }
          : function (a, b) { return d * (v(a) - v(b)) || b.maxProv - a.maxProv; });
        $('.mk-count').innerHTML = '該当 <b>' + res.length + '</b> 家 <span>/ 全' + DB.clanList.length + '家</span>';
        this.list.set(res);
      };
      ClanMeikanView.prototype.row = function (c) {
        var first = c.sc[0], last = c.sc[c.sc.length - 1];
        return '<div class="mk-row-bar" style="background:' + (c.c.color || '#666') + '"></div>' +
          '<div class="mk-row-kamon">' + mkKamonHTML(c.id, 34) + '</div>' +
          '<div class="mk-row-main"><div class="mk-row-name">' + esc(c.c.family) + '</div>' +
          '<div class="mk-row-sub">' + (first ? fmtYear(Number(first.sc.year)) + '〜' + fmtYear(Number(last.sc.year)) + '年' : 'シナリオ未登場') + '</div></div>' +
          '<div class="mk-row-side">' + this.sideVal(c) + '</div>';
      };
      ClanMeikanView.prototype.sideVal = function (c) {
        var k = this.sort.k, f = c.sc[0];
        var info = k === 'year' ? ['登場', f ? fmtYear(Number(f.sc.year)) : '—', f ? '年' : '']
          : k === 'offs' ? ['武将', c.offCount, '名']
          : k === 'count' ? ['登場', c.sc.length, '回']
          : k === 'name' ? ['版図', c.maxProv, '州']
          : ['最大版図', c.maxProv, '州'];
        return '<span class="mk-row-total"><small class="mk-vl">' + info[0] + '</small>' + esc(info[1]) + '<small class="mk-unit">' + info[2] + '</small></span>';
      };
      ClanMeikanView.prototype.pick = function (c) {
        var self = this;
        this.list.sel = c;
        this.list.draw();
        this.stop();
        showMkDetail(this.body, true);
        var col = c.c.color || '#8c734b', L = c.c.leaders || {};
        var leaders = Object.entries(L).filter(function (kv) { return kv[0] !== 'default'; }).map(function (kv) {
          var sid = kv[0], n = kv[1];
          var found = c.sc.find(function (s) { return String(s.sc.id) === String(sid); });
          if (!found) return null;
          var sc = found.sc;
          return { y: Number(sc.year), t: sc.title, n: n };
        }).filter(Boolean).sort(function (a, b) { return a.y - b.y; });

        var d = this.$('.mk-detail');
        d.innerHTML =
          '<div class="mk-dcard" style="--clan:' + col + '">' +
            '<div class="mk-dhead">' +
              '<div class="mk-dkamon">' + mkKamonHTML(c.id, 72) + '</div>' +
              '<div class="mk-dname">' + esc(c.c.family) +
                '<div class="mk-dmeta">' +
                (L.default ? '<span class="mk-pill gold">当主 ' + esc(L.default) + '</span>' : '') +
                '<span class="mk-pill ghost">' + c.sc.length + 'シナリオ登場</span><span class="mk-pill ghost">最大 ' + c.maxProv + '州</span></div></div>' +
            '</div>' +
            (c.sc.length ? (
              '<div class="mk-panel mk-mappanel"><h4>支配域の変遷</h4>' +
                '<div class="mk-tl-head"><span class="mk-tl-year"></span><span class="mk-tl-title"></span><span class="mk-tl-count"></span></div>' +
                '<div class="mk-map"></div>' +
                '<div class="mk-tl-ctrl">' +
                  '<button type="button" class="mk-tl-prev" title="前のシナリオ">◀</button>' +
                  '<button type="button" class="mk-tl-play" title="再生">▶ 再生</button>' +
                  '<button type="button" class="mk-tl-next" title="次のシナリオ">▶</button>' +
                  '<input type="range" class="mk-tl-range scenario-slider" min="0" max="' + (c.sc.length - 1) + '" value="0" step="1">' +
                '</div>' +
                '<div class="mk-tl-ticks">' + c.sc.map(function (s, i) {
                  return '<button type="button" data-i="' + i + '" title="' + esc(s.sc.title) + '">' + fmtYear(Number(s.sc.year)) + '</button>';
                }).join('') + '</div>' +
                '<div class="mk-tl-provs"></div></div>'
            ) : '<div class="mk-panel"><div class="mk-note">この家はシナリオの初期配置に登場しません。</div></div>') +
            '<div class="mk-dgrid">' +
              '<div class="mk-panel"><h4>家伝</h4><p class="mk-lore">' + esc(cleanLoreText(c.c.desc || '—')) + '</p></div>' +
              '<div class="mk-panel"><h4>固有戦法</h4><div class="mk-skill">⚔ ' + esc(c.c.tactic || 'なし') + '</div><p class="mk-note">' + esc(c.c.tacticDesc || '') + '</p></div>' +
            '</div>' +
            (leaders.length ? '<div class="mk-panel"><h4>歴代当主（登場シナリオ別）</h4><div class="mk-aps">' + leaders.map(function (l) {
              return '<div class="mk-ap"><span class="mk-ap-y">' + fmtYear(l.y) + '</span><span class="mk-ap-t">' + esc(l.t) + '</span><span class="mk-ap-c" style="border-color:' + col + '">' + esc(l.n) + '</span></div>';
            }).join('') + '</div></div>' : '') +
          '</div>';
        d.scrollTop = 0;
        if (!c.sc.length) return;
        this.clan = c;
        this.buildMap(d.querySelector('.mk-map'));
        var $d = function (s) { return d.querySelector(s); };
        $d('.mk-tl-range').oninput = function (e) { self.step(Number(e.target.value)); };
        $d('.mk-tl-prev').onclick = function () { self.stop(); self.step(Math.max(0, self.idx - 1)); };
        $d('.mk-tl-next').onclick = function () { self.stop(); self.step(Math.min(c.sc.length - 1, self.idx + 1)); };
        $d('.mk-tl-play').onclick = function () { if (self.timer) self.stop(); else self.play(); };
        d.querySelectorAll('.mk-tl-ticks button').forEach(function (b) {
          b.onclick = function () { self.stop(); self.step(Number(b.dataset.i)); };
        });
        this.step(0);
      };
      ClanMeikanView.prototype.buildMap = function (el) {
        var NS = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('class', 'mk-svgmap');
        svg.setAttribute('viewBox', '25 85 950 510');
        svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        svg.innerHTML = DB.provinces.map(function (p) {
          return '<path data-p="' + esc(p.id) + '" d="' + esc(p.d || p.svgPath || '') + '"><title>' + esc(p.name) + '</title></path>';
        }).join('');
        el.appendChild(svg);
        this.paths = Object.fromEntries(Array.from(svg.querySelectorAll('path')).map(function (p) { return [p.dataset.p, p]; }));
      };
      ClanMeikanView.prototype.step = function (i) {
        var c = this.clan, d = this.$('.mk-detail');
        if (!c || !d.querySelector('.mk-map')) return;
        this.idx = i;
        var s = c.sc[i], own = new Set(s.provs), col = c.c.color || '#d4af37', owners = s.sc.owners || {};
        Object.entries(this.paths).forEach(function (kv) {
          var pid = kv[0], p = kv[1];
          if (own.has(pid)) {
            p.style.fill = col;
            p.classList.add('own');
          } else {
            p.classList.remove('own');
            var oc = DB.clans[owners[pid]] && DB.clans[owners[pid]].color;
            p.style.fill = oc ? oc : '#2a221a';
          }
        });
        d.querySelector('.mk-tl-year').textContent = fmtYear(Number(s.sc.year)) + '年' + (s.sc.gengo ? '（' + s.sc.gengo + '）' : '');
        d.querySelector('.mk-tl-title').textContent = s.sc.title + (s.sc.subtitle ? ' — ' + s.sc.subtitle : '');
        d.querySelector('.mk-tl-count').innerHTML = '支配 <b>' + s.provs.length + '</b> 国';
        d.querySelector('.mk-tl-range').value = i;
        d.querySelectorAll('.mk-tl-ticks button').forEach(function (b) {
          b.classList.toggle('on', Number(b.dataset.i) === i);
        });
        d.querySelector('.mk-tl-provs').innerHTML = s.provs.map(function (p) {
          return '<span>' + esc(DB.provName[p] || p) + '</span>';
        }).join('');
      };
      ClanMeikanView.prototype.play = function () {
        var self = this;
        var c = this.clan;
        if (!c) return;
        if (this.idx >= c.sc.length - 1) this.step(0);
        var btn = this.$('.mk-tl-play');
        btn.textContent = '■ 停止';
        btn.classList.add('on');
        this.timer = setInterval(function () {
          if (self.idx >= c.sc.length - 1) { self.stop(); return; }
          self.step(self.idx + 1);
        }, 1400);
      };
      ClanMeikanView.prototype.stop = function () {
        clearInterval(this.timer);
        this.timer = null;
        var b = this.$ && this.$('.mk-tl-play');
        if (b) { b.textContent = '▶ 再生'; b.classList.remove('on'); }
      };
      ClanMeikanView.prototype.destroy = function () {
        this.stop();
        this.list.destroy();
      };

      window.SengokuEncyclopedia = { open: openEncyclopedia, close: closeEncyclopedia };

      // ==================== 上部メニュー＆モーダル初期化 ====================
      function openModal(id) {
        var el = document.getElementById(id);
        if (el) el.classList.remove('hidden');
      }

      function closeModal(id) {
        var el = document.getElementById(id);
        if (el) el.classList.add('hidden');
      }

      // ==================== 勢力図を画像（PNG）で保存（AtlasExport.js へ委譲） ====================
      function saveMapAsImage() {
        return exportAtlasMapAsImage(function () { return State.currentScenario; });
      }

      function initTopMenuModals() {
        var saveImgBtn = document.getElementById('btnSaveMapImage');
        if (saveImgBtn) saveImgBtn.onclick = saveMapAsImage;
        document.querySelectorAll('[data-close]').forEach(function (btn) {
          btn.onclick = function () { closeModal(btn.getAttribute('data-close')); };
        });
        document.querySelectorAll('.modal-backdrop').forEach(function (bd) {
          bd.addEventListener('mousedown', function (e) {
            if (e.target === bd) bd.classList.add('hidden');
          });
        });

        var scenBoxEl = document.getElementById('mapScenBox');
        if (scenBoxEl) {
          var scenMoreBtn = document.getElementById('scenMoreBtn');
          if (window.matchMedia('(min-width: 1101px)').matches) {
            scenBoxEl.classList.add('is-expanded');
            if (scenMoreBtn) scenMoreBtn.setAttribute('aria-expanded', 'true');
          }
          if (scenMoreBtn) {
            scenMoreBtn.onclick = function (e) {
              e.stopPropagation();
              var on = scenBoxEl.classList.toggle('is-expanded');
              scenMoreBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
            };
          }
        }
        // スマホ：大名家の説明は兵力右隣のピクトグラムで開閉（内容は再描画されるのでイベント委譲）
        var daimyoBoxEl = document.getElementById('mapDaimyoBox');
        if (daimyoBoxEl) {
          daimyoBoxEl.addEventListener('click', function (e) {
            var btn = e.target.closest('.daimyo-more-btn');
            if (!btn) return;
            e.stopPropagation();
            var on = daimyoBoxEl.classList.toggle('is-expanded');
            btn.setAttribute('aria-expanded', on ? 'true' : 'false');
          });
        }

        var closeDrawerBtn = document.getElementById('btnCloseAtlasDrawer');
        if (closeDrawerBtn) {
          closeDrawerBtn.onclick = function () { resetAllSelectionAndHighlight(); };
        }
        var peekDrawerBtn = document.getElementById('btnPeekAtlasDrawer');
        var drawerEl = document.getElementById('rightSidebar');
        if (peekDrawerBtn && drawerEl) {
          peekDrawerBtn.onclick = function () {
            var peeked = drawerEl.classList.toggle('is-peek');
            peekDrawerBtn.innerHTML = peeked ? '▲<span class="adb-lbl"> 展開</span>' : '▼<span class="adb-lbl"> 畳む</span>';
          };
        }
        var grabberEl = document.getElementById('atlasDrawerGrabber');
        if (grabberEl && drawerEl) {
          grabberEl.onclick = function () {
            var peeked = drawerEl.classList.toggle('is-peek');
            if (peekDrawerBtn) peekDrawerBtn.innerHTML = peeked ? '▲<span class="adb-lbl"> 展開</span>' : '▼<span class="adb-lbl"> 畳む</span>';
          };
        }
        document.getElementById('provinceListModalBtn').onclick = openProvinceListModal;
        document.getElementById('officerListModalBtn').onclick = openOfficerListModal;
        window.openProvinceListModal = openProvinceListModal;
        window.openOfficerListModal = openOfficerListModal;
        window.selectScenarioByFilteredIndex = selectScenarioByFilteredIndex;
        window.selectProvinceOnMap = selectProvinceOnMap;
        window.resetAllSelectionAndHighlight = resetAllSelectionAndHighlight;
        window.openEncyclopedia = openEncyclopedia;
        window.closeEncyclopedia = closeEncyclopedia;
        if (document.getElementById('openClanMeikanBtn')) {
          document.getElementById('openClanMeikanBtn').onclick = function () { openEncyclopedia('clan', State.selectedClanId); };
        }
        if (document.getElementById('openOfficerMeikanBtn')) {
          document.getElementById('openOfficerMeikanBtn').onclick = function () { openEncyclopedia('officer'); };
        }
        var combinedBtn = document.getElementById('openCombinedMeikanBtn');
        if (combinedBtn) {
          combinedBtn.onclick = function () {
            openEncyclopedia(State.selectedClanId ? 'clan' : 'officer', State.selectedClanId);
          };
        }
        document.getElementById('btnOpenAbout').onclick = async function () {
          if (!State.officersLoaded || !State.scenariosFullLoaded) {
            document.getElementById('aboutModalBody').innerHTML = '<div style="padding:16px; color:var(--text-sub);">データをバックグラウンドで読み込み中…</div>';
            openModal('aboutModal');
            await bgAllReadyPromise;
            if (document.getElementById('aboutModal').classList.contains('hidden')) return;
          }
          document.getElementById('aboutModalBody').innerHTML =
            '<div style="margin-bottom:14px;">' +
              '<h3 class="modal-head-title-pc" style="color:var(--gold-bright); font-size:14pt; margin-bottom:6px;">🗾 日本史 勢力図・人物一覧 ～日本通史総覧～ について</h3>' +
              '<p>紀元前663年（神武東征）から1877年（西南戦争）までの全 <b>' + State.scenarios.length + ' シナリオ・全国 ' + State.provinces.length + ' 領国・全 ' + State.officers.length.toLocaleString() + ' 名の人物列伝</b>を閲覧できる日本通史総覧アーカイブです。</p>' +
              '<p style="margin-top:6px; font-size:11pt; opacity:0.9;">※ 各領国の石高は、慶長郷帳（1604～1610年）をもとに推計した値です。</p>' +
            '</div>' +
            '<div style="background:rgba(0,0,0,0.4); border:1px solid var(--border-gold); border-radius:8px; padding:12px 16px;">' +
              '<h4 style="color:var(--gold-bright); font-size:13pt; margin-bottom:6px;">📌 主な特徴と操作方法</h4>' +
              '<ul style="padding-left:20px; line-height:1.8;">' +
                '<li><b>大名支配領域のハイライト</b>：地図上の国をクリックすると、その国を治める大名の支配領域がハイライト表示され、他勢力はグレーアウトします。家紋は各大名の本国（本拠地）のみに表示されます。</li>' +
                '<li><b>時代別フィルタリングとスライダー連動</b>：下部の時代ボタン（例：江戸）を押すと、スライダーと西暦メモリがその時代のシナリオのみにフィルタリングされます。同じ時代ボタンをもう一度押すと全時代に切り替わりフィルタリングが解除されます。</li>' +
                '<li><b>大名名鑑・武将名鑑</b>：上部メニューからゲーム本編と同一の「大名名鑑」「武将名鑑」を開き、支配域の変遷マップや能力・列伝を詳しく閲覧できます。</li>' +
              '</ul>' +
            '</div>';
          openModal('aboutModal');
        };

        var btnContact = document.getElementById('btnContactForm');
        if (btnContact) {
          btnContact.onclick = function (e) {
            var scId = State.currentScenario && State.currentScenario.id ? State.currentScenario.id : '';
            if (scId) {
              btnContact.href = 'form.html?scenario=' + encodeURIComponent(scId);
            }
          };
        }
      }

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initAllData);
      } else {
        initAllData();
      }
    })();
