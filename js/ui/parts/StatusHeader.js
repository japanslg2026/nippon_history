/**
 * @file js/ui/parts/StatusHeader.js - UIManager から機能別に分割したメソッド群（4個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */

import { formatHistoricalYear, getClanAbility } from '../UIManagerShared.js?v=ha90f9487de';

export const StatusHeaderMethods = {



  updateDiffBadge() {

    const badge = document.getElementById('diffBadgeDisplay');

    if (!badge) return;

    const diff = this.currentDifficulty || 'relaxed';

    const config = {

      relaxed:{ text: '【初級】', color: '#8de4a7', border: '#39a85d', bg: 'rgba(57,168,93,0.25)' },

      easy:   { text: '【中級】', color: '#f39c12', border: '#d68910', bg: 'rgba(243,156,18,0.25)' },

      normal: { text: '【上級】', color: '#e67e22', border: '#d35400', bg: 'rgba(230,126,34,0.25)' }

    };

    const c = config[diff] || config.relaxed;

    badge.textContent = c.text;

    badge.style.color = c.color;

    badge.style.borderColor = c.border;

    badge.style.background = c.bg;

  },



  // ============================================================================

  // ヘッダー・ステータス更新

  // ============================================================================,



  // 観戦モード時のヘッダーボタン表示制御（一行増やさず「見守り」と「停止・途中参加」を相互切替）

  updateSpectatorHeaderUI() {

    const isSpectator = !!this.isSpectatorMode;

    document.body.classList.toggle('spectator-mode', isSpectator);



    const toggleBtn = document.getElementById('spectatorToggleBtn');

    const pauseBtn = document.getElementById('spectatorAutoPlayPauseBtn');

    const joinBtn = document.getElementById('spectatorSelectDaimyoBtn');

    const banner = document.getElementById('spectatorBanner');



    // 観戦バナーの一行表示は行わず常に非表示

    if (banner) banner.style.display = 'none';



    if (toggleBtn) {

      toggleBtn.classList.toggle('hidden', isSpectator);

    }

    if (pauseBtn) {

      pauseBtn.classList.toggle('hidden', !isSpectator);

    }

    if (joinBtn) {

      joinBtn.classList.toggle('hidden', !isSpectator);

    }

  },



  updateStatusHeader() {

    this.updateDiffBadge();

    this.updateSpectatorHeaderUI();

    const seasonDisp = document.getElementById('seasonDisplay');

    if (seasonDisp) {

      seasonDisp.innerHTML = `<i data-lucide="calendar" style="width:16px; height:16px;"></i><span class="season-year-text">${(typeof window.formatYearWithEraHtml === 'function' ? window.formatYearWithEraHtml(this.year) : formatHistoricalYear(this.year))}年 ${this.seasonNames[this.seasonIdx]}</span>`;

      if (window.lucide) lucide.createIcons();

    }



    const weatherDisp = document.getElementById('weatherDisplay');

    if (weatherDisp) {

      // [23位] 天候アイコンとツールチップ解説

      const weatherIcons = {

        '晴天': '☀️',

        '曇天': '☁️',

        '恵みの雨': '🌧️',

        '豪雨': '⛈️',

        '大雪': '🌨️',

        '吹雪': '❄️'

      };

      const wIcon = weatherIcons[this.currentWeather] || '🌤️';

      weatherDisp.innerHTML = `${wIcon} ${this.currentWeather}`;



      const wEffect = (window.WEATHER_EFFECTS && window.WEATHER_EFFECTS[this.currentWeather]) || {

        gunPowerMult: 1.0,

        chargePowerMult: 1.0,

        marchRiceMult: 1.0,

        desc: '通常状態。すべての兵科・行軍が標準通り機能します。'

      };



      const tooltipText = `【天候：${this.currentWeather}】\n${wEffect.desc}\n・鉄砲射撃威力: ${Math.round(wEffect.gunPowerMult * 100)}%\n・騎馬突撃威力: ${Math.round(wEffect.chargePowerMult * 100)}%\n・行軍兵糧消費: ${wEffect.marchRiceMult}倍${wEffect.restrictColdRegions ? '\n※北陸・東北・奥羽・甲信への出陣不可' : ''}`;

      weatherDisp.title = tooltipText;

      weatherDisp.style.cursor = 'help';

    }



    if (this.isSpectatorMode) {

      // 選択中の領国を取得（無ければ存続大名の領国から自動フォールバック）

      let p = this.selectedProvId ? (this.provinces || []).find(x => x.id === this.selectedProvId) : null;

      if (!p) {

        const activeProvs = (this.provinces || []).filter(x => x.ownerId && x.ownerId !== 'independent' && x.ownerId !== 'court');

        if (activeProvs.length > 0) {

          const counts = {};

          activeProvs.forEach(x => counts[x.ownerId] = (counts[x.ownerId] || 0) + 1);

          const topClan = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];

          p = activeProvs.find(x => x.ownerId === topClan) || activeProvs[0];

          if (p) this.selectedProvId = p.id;

        }

      }



      const daimyoEl = document.getElementById('statDaimyo');

      const clanEl = document.getElementById('statClan');

      const badgeEl = document.getElementById('statPersonalityBadge');

      const milEl = document.getElementById('statMil');

      const polEl = document.getElementById('statPol');

      const stratEl = document.getElementById('statStrat');

      const goldEl = document.getElementById('statGold');

      const riceEl = document.getElementById('statRice');

      const provsEl = document.getElementById('statProvinces');

      const progEl = document.getElementById('statProgression');

      const probEl = document.getElementById('statProbability');

      const probBar = document.getElementById('statProbBar');

      const probDesc = document.getElementById('statProbDesc');

      const troopsEl = document.getElementById('statTroops');

      const apEl = document.getElementById('statAp');

      const apTokens = document.getElementById('apTokensContainer');

      const headKamon = document.getElementById('headerKamonSvg');
      const totalCount = (this.provinces && this.provinces.length > 0) ? this.provinces.length : ((window.PROVINCES_DATA && window.PROVINCES_DATA.length) || 77);

      const targetClanId = p?.ownerId;

      if (targetClanId && targetClanId !== 'independent' && targetClanId !== 'court') {
        // 大名家の場合
        const clanProvs = (this.provinces || []).filter(x => x.ownerId === targetClanId);
        const ability = (typeof getClanAbility === 'function' ? getClanAbility(targetClanId) : null) || { military: 70, politics: 70, stratagem: 70, personality: 'balanced' };
        const livingLord = (this.activeOfficers || []).find(o => o.clanId === targetClanId && o.isDaimyo && !o.isDead);
        const daimyoName = livingLord ? livingLord.name : this.getClanDisplayName(targetClanId);
        const dynamicClan = this.getClanFamilyName(targetClanId);

        if (daimyoEl) daimyoEl.textContent = daimyoName;
        if (clanEl) clanEl.textContent = dynamicClan;

        // 家紋
        const kamonId = this.getClanKamonId(targetClanId);
        if (headKamon) {
          headKamon.innerHTML = `<use href="#${kamonId}" x="0" y="0" width="32" height="32"/>`;
        }

        // 性格バッジ
        const pers = ability.personality || 'balanced';
        const personLabel = pers === 'aggressive' ? '攻勢型'
                          : pers === 'domestic'   ? '内政型'
                          : 'バランス型';
        const personColor = pers === 'aggressive' ? '#ff8888'
                          : pers === 'domestic'   ? '#88ff88'
                          : '#88ccff';
        const personBg = pers === 'aggressive' ? 'rgba(255,107,107,0.18)'
                       : pers === 'domestic'   ? 'rgba(46,204,113,0.18)'
                       : 'rgba(52,152,219,0.18)';
        if (badgeEl) {
          badgeEl.textContent = `👀 ${personLabel}`;
          badgeEl.style.color = personColor;
          badgeEl.style.background = personBg;
          badgeEl.style.borderColor = personColor;
        }

        // 能力値（武・内・知）
        const stats = livingLord?.stats || ability;
        const milVal = stats.military ?? livingLord?.military ?? ability.military ?? 70;
        const polVal = stats.politics ?? stats.politic ?? livingLord?.politics ?? ability.politics ?? 70;
        const strVal = stats.stratagem ?? stats.intel ?? stats.intellect ?? livingLord?.stratagem ?? ability.stratagem ?? 70;
        if (milEl) milEl.textContent = milVal;
        if (polEl) polEl.textContent = polVal;
        if (stratEl) stratEl.textContent = strVal;

        // 覇道進捗（波動進捗）
        const prob = Math.min(100, Math.round((clanProvs.length / Math.max(1, totalCount)) * 100));
        if (probEl) probEl.textContent = `${prob}%`;
        if (probBar) probBar.style.width = `${prob}%`;
        if (probDesc) {
          const kanjiDigits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
          const tenth = Math.min(10, Math.floor(prob / 10));
          const kanjiTenth = kanjiDigits[tenth] || `${tenth}`;
          probDesc.textContent = prob === 100 ? '天下統一達成 覇道成る' : `天下統一進捗 ${kanjiTenth}割`;
        }

        // 支配領域
        if (provsEl) provsEl.textContent = `${clanProvs.length} / ${totalCount} 州`;
        if (progEl) progEl.textContent = `天下統一まで ${Math.max(0, totalCount - clanProvs.length)}州`;

        // 軍略点・評定枚数（軍令権）
        const clanMaxAp = Math.min(5, Math.max(3, 3 + Math.floor(clanProvs.length / 15)));
        const clanAp = clanMaxAp;
        if (apEl) apEl.textContent = `${clanAp} / ${clanMaxAp}`;
        if (apTokens) {
          apTokens.innerHTML = '';
          for (let i = 0; i < clanMaxAp; i++) {
            const t = document.createElement('div');
            t.className = `ap-token ${i < clanAp ? 'active' : ''}`;
            apTokens.appendChild(t);
          }
        }

        // 備蓄点（金・米）
        let clanGold = 0;
        let clanRice = 0;
        if (typeof this.aiEcon === 'function') {
          const econ = this.aiEcon(targetClanId);
          if (econ) {
            clanGold = Math.max(0, Math.round(econ.gold || 0));
            clanRice = Math.max(0, Math.round(econ.rice || 0));
          }
        }
        if (clanGold === 0 && clanRice === 0) {
          clanGold = clanProvs.reduce((s, x) => s + (Number(x.commerce) || 0), 0);
          clanRice = clanProvs.reduce((s, x) => s + (Number(x.rice) || 0), 0);
        }
        if (goldEl) goldEl.textContent = clanGold.toLocaleString();
        if (riceEl) riceEl.textContent = clanRice.toLocaleString();

        // 総動員兵力
        let totalTroops = 0;
        clanProvs.forEach(x => totalTroops += (Number(x.troops) || 0));
        if (troopsEl) troopsEl.textContent = totalTroops.toLocaleString();

      } else if (p) {
        // 空白地・自治領・朝廷領の場合
        const isCourt = targetClanId === 'court';
        const title = isCourt ? '朝廷領' : `${p.name} 国人衆`;
        const clanTitle = isCourt ? '禁裏・朝廷' : '中立・自治領';
        if (daimyoEl) daimyoEl.textContent = title;
        if (clanEl) clanEl.textContent = clanTitle;
        if (headKamon) {
          headKamon.innerHTML = `<use href="#kamon-default" x="0" y="0" width="32" height="32"/>`;
        }
        if (badgeEl) {
          badgeEl.textContent = isCourt ? '👑 朝廷' : '🏕️ 自治中';
          badgeEl.style.color = '#bdc3c7';
          badgeEl.style.background = 'rgba(127,140,141,0.18)';
          badgeEl.style.borderColor = '#bdc3c7';
        }
        if (milEl) milEl.textContent = p.defense || 50;
        if (polEl) polEl.textContent = p.commerce || 50;
        if (stratEl) stratEl.textContent = p.morale || 50;

        if (probEl) probEl.textContent = '0%';
        if (probBar) probBar.style.width = '0%';
        if (probDesc) probDesc.textContent = '局地割拠';

        if (provsEl) provsEl.textContent = `1 / ${totalCount} 州`;
        if (progEl) progEl.textContent = '天下統一対象外';

        if (apEl) apEl.textContent = '- / -';
        if (apTokens) apTokens.innerHTML = '';

        if (goldEl) goldEl.textContent = (Number(p.commerce) || 0).toLocaleString();
        if (riceEl) riceEl.textContent = (Number(p.rice) || 0).toLocaleString();
        if (troopsEl) troopsEl.textContent = (Number(p.troops) || 0).toLocaleString();
      } else {
        // 万一の未選択・極限状況
        if (daimyoEl) daimyoEl.textContent = '天下観戦中';
        if (clanEl) clanEl.textContent = '成り行き見守り';
        if (badgeEl) {
          badgeEl.textContent = '👀 観戦中';
          badgeEl.style.color = '#ffd700';
          badgeEl.style.background = 'rgba(255, 215, 0, 0.18)';
          badgeEl.style.borderColor = '#ffd700';
        }
        if (milEl) milEl.textContent = '-';
        if (polEl) polEl.textContent = '-';
        if (stratEl) stratEl.textContent = '-';
        if (goldEl) goldEl.textContent = '---';
        if (riceEl) riceEl.textContent = '---';
        const activeClans = new Set((this.provinces || []).map(x => x.ownerId).filter(id => id && id !== 'independent' && id !== 'court'));
        if (provsEl) provsEl.textContent = `残存 ${activeClans.size} 勢力`;
        if (progEl) progEl.textContent = '全土争乱中';
        if (probEl) probEl.textContent = '0%';
        if (probBar) probBar.style.width = '0%';
        if (probDesc) probDesc.textContent = 'AI群雄割拠';
        if (troopsEl) troopsEl.textContent = '---';
        if (apEl) apEl.textContent = '---';
        if (apTokens) apTokens.innerHTML = '';
      }

      if (window.lucide && typeof lucide.createIcons === 'function') {
        lucide.createIcons();
      }

      return;
    }

    const daimyoEl = document.getElementById('statDaimyo');
    const livingPlayerDaimyo = (this.activeOfficers || []).find(o => o.clanId === this.playerClanId && o.isDaimyo && !o.isDead);
    if (livingPlayerDaimyo && this.playerDaimyo && livingPlayerDaimyo.name && this.playerDaimyo.name !== livingPlayerDaimyo.name) {
      this.playerDaimyo.name = livingPlayerDaimyo.name;
      this.playerDaimyo.officerId = livingPlayerDaimyo.id;
    }
    if (daimyoEl && this.playerDaimyo) daimyoEl.textContent = this.playerDaimyo.name;

    const ability = getClanAbility(this.playerClanId);
    const stats = this.playerDaimyo?.stats || ability;
    const milVal = stats.military ?? ability.military ?? 70;
    const polVal = stats.politics ?? stats.politic ?? ability.politics ?? 70;
    const strVal = stats.stratagem ?? stats.intel ?? stats.intellect ?? ability.stratagem ?? 70;

    const personLabel = (this.playerDaimyo?.personality || ability.personality) === 'aggressive' ? '攻勢型'
                      : (this.playerDaimyo?.personality || ability.personality) === 'domestic'   ? '内政型'
                      : 'バランス型';
    const personColor = (this.playerDaimyo?.personality || ability.personality) === 'aggressive' ? '#ff8888'
                      : (this.playerDaimyo?.personality || ability.personality) === 'domestic'   ? '#88ff88'
                      : '#88ccff';
    const personBg = (this.playerDaimyo?.personality || ability.personality) === 'aggressive' ? 'rgba(255,107,107,0.18)'
                   : (this.playerDaimyo?.personality || ability.personality) === 'domestic'   ? 'rgba(46,204,113,0.18)'
                   : 'rgba(52,152,219,0.18)';

    const clanEl = document.getElementById('statClan');
    const dynamicClan = this.getClanFamilyName(this.playerClanId);
    if (clanEl) clanEl.textContent = dynamicClan;
    if (this.playerDaimyo) this.playerDaimyo.clan = dynamicClan;

    const badgeEl = document.getElementById('statPersonalityBadge');
    if (badgeEl) {
      badgeEl.textContent = personLabel;
      badgeEl.style.color = personColor;
      badgeEl.style.background = personBg;
      badgeEl.style.borderColor = personColor;
    }

    const milEl = document.getElementById('statMil');
    if (milEl) milEl.textContent = milVal;
    const polEl = document.getElementById('statPol');
    if (polEl) polEl.textContent = polVal;
    const stratEl = document.getElementById('statStrat');
    if (stratEl) stratEl.textContent = strVal;

    const era = (typeof getEraFlavor === 'function') ? getEraFlavor(this.year) : null;

    const goldEl = document.getElementById('statGold');
    if (goldEl) goldEl.textContent = this.gold.toLocaleString();

    const riceEl = document.getElementById('statRice');
    if (riceEl) riceEl.textContent = this.rice.toLocaleString();

    const myProvs = this.provinces.filter(p => p.ownerId === this.playerClanId);
    const totalCount = (this.provinces && this.provinces.length > 0) ? this.provinces.length : ((window.PROVINCES_DATA && window.PROVINCES_DATA.length) || 77);
    const provsEl = document.getElementById('statProvinces');
    if (provsEl) provsEl.textContent = `${myProvs.length} / ${totalCount} 州`;

    const progEl = document.getElementById('statProgression');
    if (progEl) progEl.textContent = `天下統一まで ${Math.max(0, totalCount - myProvs.length)}州`;

    const prob = Math.min(100, Math.round((myProvs.length / Math.max(1, totalCount)) * 100));
    const probEl = document.getElementById('statProbability');
    if (probEl) probEl.textContent = `${prob}%`;
    const probBar = document.getElementById('statProbBar');
    if (probBar) probBar.style.width = `${prob}%`;

    const probDesc = document.getElementById('statProbDesc');
    if (probDesc) {
      const kanjiDigits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
      const tenth = Math.min(10, Math.floor(prob / 10));
      const kanjiTenth = kanjiDigits[tenth] || `${tenth}`;
      probDesc.textContent = prob === 100 ? '天下統一達成 覇道成る' : `天下統一進捗 ${kanjiTenth}割`;
    }

    let totalTroops = 0;
    myProvs.forEach(p => totalTroops += p.troops);
    const troopsEl = document.getElementById('statTroops');
    if (troopsEl) troopsEl.textContent = totalTroops.toLocaleString();

    const apEl = document.getElementById('statAp');
    if (apEl) apEl.textContent = `${this.ap} / ${this.maxAp}`;

    const apTokens = document.getElementById('apTokensContainer');
    if (apTokens) {
      apTokens.innerHTML = '';
      for (let i = 0; i < this.maxAp; i++) {
        const t = document.createElement('div');
        t.className = `ap-token ${i < this.ap ? 'active' : ''}`;
        apTokens.appendChild(t);
      }
    }

    if (window.lucide && typeof lucide.createIcons === 'function') {
      lucide.createIcons();
    }

    const headKamon = document.getElementById('headerKamonSvg');
    if (headKamon && this.playerClanId) {
      headKamon.innerHTML = `<use href="#${this.getClanKamonId(this.playerClanId)}" x="0" y="0" width="32" height="32"/>`;
    }
  },

  // UIイベントバインディング
  // ============================================================================

  initUI() {
    // 戦況年代記モーダル開閉
    const openChronicle = () => {
      this.pauseAutoPlayForScreen?.('戦況年代記の表示');
      document.getElementById('chronicleModal')?.classList.remove('hidden');
      this.audio.playHyoshigi();
    };
    document.getElementById('headerChronicleWrap')?.addEventListener('click', openChronicle);
    document.getElementById('headerChronicleBtnMobile')?.addEventListener('click', openChronicle);
    document.getElementById('closeChronicleModalBtn')?.addEventListener('click', () => {
      document.getElementById('chronicleModal')?.classList.add('hidden');
    });
    document.getElementById('closeChronicleModalBtn2')?.addEventListener('click', () => {
      document.getElementById('chronicleModal')?.classList.add('hidden');
    });

    // 厳選5大コマンドボタン
    document.getElementById('cmdDomestic')?.addEventListener('click', () => this.executeDomestic());
    document.getElementById('cmdMilitary')?.addEventListener('click', () => this.executeMilitary());
    document.getElementById('cmdStratagem')?.addEventListener('click', () => this.executeStratagem());
    document.getElementById('cmdRecruit')?.addEventListener('click', () => this.openRecruitRoninModal());
    document.getElementById('cmdAttack')?.addEventListener('click', () => this.openDeployModal());
    document.getElementById('cmdTransfer')?.addEventListener('click', () => this.openTransferModal());
    document.getElementById('nextTurnBtn')?.addEventListener('click', () => {
      if (this.isAutoPlay) {
        this.stopAutoPlay('手動停止');
      }
      this.nextSeason();
    });

    // オートプレーモード設定
    document.getElementById('autoPlayToggleBtn')?.addEventListener('click', () => {
      this.toggleAutoPlay();
    });
    const autoSpeedSlider = document.getElementById('autoPlaySpeedSlider');
    if (autoSpeedSlider) {
      autoSpeedSlider.addEventListener('input', (e) => {
        this.updateAutoPlaySpeed(e.target.value);
      });
    }

    // 観戦モード（成り行きを見守る）設定
    document.getElementById('startSpectatorBtn')?.addEventListener('click', () => {
      this.startSpectatorMode();
    });
    document.getElementById('spectatorToggleBtn')?.addEventListener('click', () => {
      this.toggleSpectatorMode();
    });
    document.getElementById('spectatorSelectDaimyoBtn')?.addEventListener('click', () => {
      this.openSpectatorDaimyoModal();
    });
    document.getElementById('spectatorAutoPlayPauseBtn')?.addEventListener('click', () => {
      this.toggleAutoPlay();
    });
    document.getElementById('closeSpectatorDaimyoModalBtn')?.addEventListener('click', () => {
      document.getElementById('spectatorDaimyoModal')?.classList.add('hidden');
    });
    document.getElementById('closeSpectatorDaimyoModalBtn2')?.addEventListener('click', () => {
      document.getElementById('spectatorDaimyoModal')?.classList.add('hidden');
    });

    // 出陣モーダル
    document.getElementById('deployCancelBtn')?.addEventListener('click', () => {
      document.getElementById('deployModal')?.classList.add('hidden');
    });
    document.getElementById('deployConfirmBtn')?.addEventListener('click', () => this.confirmDeploy());

    // 陣形選択
    document.querySelectorAll('#formationOptionGroup .diff-option-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#formationOptionGroup .diff-option-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.selectedFormationKey = btn.dataset.form;
        this.refreshDeployFormationIntel();
      });
    });

    // 地図ヒートマップ切替
    document.querySelectorAll('#mapHeatFilter .map-heat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setMapHeatMode(btn.dataset.heat);
      });
    });

    // 兵力移動モーダル
    document.getElementById('transferCancelBtn')?.addEventListener('click', () => {
      document.getElementById('transferModal')?.classList.add('hidden');
    });
    document.getElementById('transferConfirmBtn')?.addEventListener('click', () => this.confirmTransfer());

    // 合戦行動ボタン (一騎討ち廃止)
    document.getElementById('bCmdAssault')?.addEventListener('click', () => this.handleBattleAction('assault'));
    document.getElementById('bCmdShoot')?.addEventListener('click', () => this.handleBattleAction('shoot'));
    document.getElementById('bCmdDefend')?.addEventListener('click', () => this.handleBattleAction('defend'));
    document.getElementById('bCmdTactic')?.addEventListener('click', () => this.handleBattleAction('tactic'));
    document.getElementById('bCmdRetreat')?.addEventListener('click', () => this.handleBattleAction('retreat'));

    // 攻城戦行動ボタン (完全強化)
    document.getElementById('siegeBtnAssault')?.addEventListener('click', () => this.handleSiegeAction('assault'));
    document.getElementById('siegeBtnShoot')?.addEventListener('click', () => this.handleSiegeAction('shoot'));
    document.getElementById('siegeBtnSurround')?.addEventListener('click', () => this.handleSiegeAction('surround'));
    document.getElementById('siegeBtnPersuade')?.addEventListener('click', () => this.handleSiegeAction('persuade'));
    document.getElementById('siegeBtnRetreat')?.addEventListener('click', () => this.handleSiegeAction('retreat'));

    // 勢力一覧モーダル
    document.getElementById('factionListModalBtn')?.addEventListener('click', () => this.openFactionListModal());

    // 領国一覧モーダル
    document.getElementById('provinceListModalBtn')?.addEventListener('click', () => this.openProvinceListModal());

    // 武将一覧モーダル
    document.getElementById('officerListModalBtn')?.addEventListener('click', () => this.openOfficerListModal());

    // 城郭解説モーダル（スマホ用ピクトグラムボタン連動）
    document.getElementById('btnMobileCastleLore')?.addEventListener('click', () => {
      if (this.selectedProvId) {
        this.openCastleLoreModal(this.selectedProvId);
      }
    });
    document.getElementById('closeCastleLoreModalBtn')?.addEventListener('click', () => {
      this.closeCastleLoreModal();
    });
    document.getElementById('closeCastleLoreModalBtn2')?.addEventListener('click', () => {
      this.closeCastleLoreModal();
    });
    document.getElementById('castleLoreModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'castleLoreModal') {
        this.closeCastleLoreModal();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const loreModal = document.getElementById('castleLoreModal');
        if (loreModal && !loreModal.classList.contains('hidden')) {
          this.closeCastleLoreModal();
        }
      }
    });

    // 領国一括委任モーダル
    document.getElementById('governModalBtn')?.addEventListener('click', () => this.openGovernModal());
    document.getElementById('closeGovernModalBtn')?.addEventListener('click', () => {
      document.getElementById('governModal')?.classList.add('hidden');
      if (this.selectedProvId) this.selectProvince(this.selectedProvId);
    });

    // 委任プリセット
    document.getElementById('btnPresetDomestic')?.addEventListener('click', () => this.applyPresetGovernance('rear_domestic'));
    document.getElementById('btnPresetLogistics')?.addEventListener('click', () => this.applyPresetGovernance('rear_logistics'));
    document.getElementById('btnPresetMilitary')?.addEventListener('click', () => this.applyPresetGovernance('front_military'));
    document.getElementById('btnPresetDirect')?.addEventListener('click', () => this.applyPresetGovernance('all_direct'));

    // 委任一括適用
    document.getElementById('applyDirectBatch')?.addEventListener('click', () => this.applyBatchGovernance('direct'));
    document.getElementById('applyMilitaryBatch')?.addEventListener('click', () => this.applyBatchGovernance('military'));
    document.getElementById('applyDomesticBatch')?.addEventListener('click', () => this.applyBatchGovernance('domestic'));
    document.getElementById('applyBalancedBatch')?.addEventListener('click', () => this.applyBatchGovernance('balanced'));
    document.getElementById('applyLogisticsBatch')?.addEventListener('click', () => this.applyBatchGovernance('logistics'));

    // 全選択チェックボックス
    document.getElementById('selectAllProvsCheckbox')?.addEventListener('change', (e) => {
      document.querySelectorAll('.govern-select-cb').forEach(cb => cb.checked = e.target.checked);
    });

    // 征夷大将軍宣下モーダルボタン
    document.getElementById('shogunAcceptEndingBtn')?.addEventListener('click', () => {
      document.getElementById('shogunModal')?.classList.add('hidden');
      if (this.isShogunEndingAllowed && !this.isShogunEndingAllowed()) return;
      this.shogunAppointed = true;
      this.triggerVictory(true); // 将軍就任エンディング
    });
    document.getElementById('shogunContinueConquestBtn')?.addEventListener('click', () => {
      document.getElementById('shogunModal')?.classList.add('hidden');
      this.shogunAppointed = true;
      this.audio.playHoragai();
      const totalCount = (this.provinces && this.provinces.length > 0) ? this.provinces.length : ((window.PROVINCES_DATA && window.PROVINCES_DATA.length) || 77);
      const toKanjiFn = (typeof toKanjiNumber === 'function') ? toKanjiNumber : (window.toKanjiNumber || (n => `${n}`));
      const kanjiTotal = toKanjiFn(totalCount);
      this.log(`👑【征夷大将軍宣下】朝廷より征夷大将軍に任ぜられました！残る群雄を平定し日本全${kanjiTotal}州（全${totalCount}州）完全統一へ進軍します！`, 'important');
      Swal.fire({
        icon: 'success',
        title: '👑 征夷大将軍 拝命！',
        text: `大将軍の武威を轟かせ、残る群雄を平定し日本全${kanjiTotal}州（全${totalCount}州）の完全統一へ邁進します！`,
        background: '#241710',
        color: '#ffd700'
      });
      this.updateUI();
      this.resumeAutoPlayAfterEvent?.(); // 宣下で一時停止したオート進行を再開（2026-10-11 cc）
    });


    // [81位] 天下統一・証書画像保存 & 𝕏ポストボタン

    document.getElementById('victoryCertificateBtn')?.addEventListener('click', () => {

      this.downloadVictoryCertificate?.();

    });

    document.getElementById('victoryShareBtn')?.addEventListener('click', () => {

      this.shareVictoryOnX?.();

    });



    // 天下統一・エンドロール再鑑賞ボタン

    document.getElementById('victoryWatchRollBtn')?.addEventListener('click', () => {

      document.getElementById('victoryModal')?.classList.add('hidden');

      this.startEndingRoll(this._isShogunRoute);

    });



    // 天下統一・滅亡再戦ボタン

    document.getElementById('victoryRestartBtn')?.addEventListener('click', () => location.reload());

    document.getElementById('defeatRestartBtn')?.addEventListener('click', () => location.reload());

    document.getElementById('defeatSpectateBtn')?.addEventListener('click', () => {

      this.continueDefeatAsSpectator();

    });



    // [42位] 前線／後方位置変化時の統治方針自動切替セレクト

    const autoFrontierSel = document.getElementById('selectAutoFrontierPolicy');

    if (autoFrontierSel) {

      autoFrontierSel.value = this.autoFrontierPolicy || 'logistics';

      autoFrontierSel.addEventListener('change', (e) => {

        this.autoFrontierPolicy = e.target.value;

        const textMap = { logistics: '兵站輸送型へ自動切替', domestic: '内政型へ自動切替', none: '自動切替なし' };

        this.showOrderResult?.('📋 統治自動転換設定', `後方領地を【${textMap[e.target.value] || e.target.value}】に設定`, '#ffd700');

        this.checkAutoFrontierPolicySwitch?.();

      });

    }



    // [70位] 難易度ボタンのホバー/クリック時のAI補正値ガイド動的更新

    const diffDescriptions = {

      relaxed: '💡 <strong>【初級・安泰の世】</strong> 大名ごとの基準値に金+1,200／兵糧+1,500。自勢力の兵糧収入二倍、敵方AIの兵力増加を25%抑えます。ゆったり遊べる難易度です。',

      easy: '💡 <strong>【中級・天下泰平】</strong> 大名ごとの基準値に金+650／兵糧+850。遊びやすさを重視した難易度です。',

      normal: '💡 <strong>【上級・群雄割拠】</strong> 大名ごとの基準値に金+150／兵糧+200。歯ごたえのある難易度です。'

    };

    document.querySelectorAll('.diff-option-btn').forEach(btn => {

      const diffKey = btn.dataset.diff;

      if (diffDescriptions[diffKey]) {

        btn.addEventListener('mouseenter', () => {

          const guideEl = document.getElementById('diffDetailText');

          if (guideEl) guideEl.innerHTML = diffDescriptions[diffKey];

        });

      }

    });



    // [24位] モーダル背景（overlay）クリックで閉じる一括処理

    const closeableModals = [

      'chronicleModal',

      'castleLoreModal',

      'governModal',

      'provinceListModal',

      'officerListModal',

      'musicJukeboxModal',

      'transferModal',

      'appointModal',

      'allianceModal',

      'rewardModal',

      'scenarioIntroModal',

      'strategyGuideModal',

      'ruleModal',

      'helpModal',

      'formationModal'

    ];

    closeableModals.forEach(mId => {

      const modalEl = document.getElementById(mId);

      if (modalEl) {

        modalEl.addEventListener('click', (e) => {

          if (e.target === modalEl) {

            modalEl.classList.add('hidden');

            try { this.audio?.playCancel?.(); } catch (err) {}

          }

        });

      }

    });



    const syncMainSoundUI = (isMuted) => {
      const soundBtn = document.getElementById('soundToggleBtn');
      const soundText = document.getElementById('soundText');
      const soundIcon = document.getElementById('soundIcon');
      if (soundText) soundText.textContent = isMuted ? '音: OFF' : '音: ON';
      if (soundIcon) soundIcon.textContent = isMuted ? '🔇' : '🔊';
      if (soundBtn) {
        soundBtn.title = isMuted ? '音声を再生 (現在消音中)' : '音声を消音 (現在再生中)';
        soundBtn.classList.toggle('is-muted', isMuted);
      }
    };

    document.getElementById('soundToggleBtn')?.addEventListener('click', () => {
      this.music.init();
      let isMuted;
      if (typeof window !== 'undefined' && window.SengokuSoundSync) {
        isMuted = window.SengokuSoundSync.toggle();
      } else if (typeof this.music.toggleAllMuted === 'function') {
        isMuted = this.music.toggleAllMuted();
      } else {
        isMuted = this.music.toggleMute();
        this.music.isBgmMuted = isMuted;
        try { localStorage.setItem('sengoku_bgm_muted', isMuted ? '1' : '0'); } catch (_) {}
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('sengoku-sound-mute-changed', { detail: { isMuted } }));
        }
      }
      syncMainSoundUI(isMuted);

      const slider = document.getElementById('volumeSlider');
      if (slider && !isMuted && parseFloat(slider.value) === 0) {
        slider.value = 0.7;
        this.music.setVolume(0.7);
      }

      // 消音解除時：もし曲が止まっていたら、ゲーム中の季節曲（または大名専用曲）を再生再開
      if (!isMuted && (!this.music.timerId || this.music.currentTrack === 'op')) {
        try {
          if (this.currentScenarioId) {
            const trk = (typeof this.getSeasonTrackKey === 'function') ? this.getSeasonTrackKey() : 'spring';
            this.music.playTrack(trk, false);
          }
        } catch (_) {}
      }
    });

    document.getElementById('volumeSlider')?.addEventListener('input', (e) => {
      this.music.init();
      const val = parseFloat(e.target.value);
      if (val === 0) {
        if (typeof window !== 'undefined' && window.SengokuSoundSync) {
          window.SengokuSoundSync.setMuted(true);
        } else if (typeof this.music.setAllMuted === 'function') {
          this.music.setAllMuted(true);
        } else {
          this.music.setMute(true);
          this.music.isBgmMuted = true;
          try { localStorage.setItem('sengoku_bgm_muted', '1'); } catch (_) {}
          window.dispatchEvent(new CustomEvent('sengoku-sound-mute-changed', { detail: { isMuted: true } }));
        }
        syncMainSoundUI(true);
      } else {
        const isCurrentlyMuted = !!(this.music.isMuted || this.music.isBgmMuted);
        if (isCurrentlyMuted) {
          if (typeof window !== 'undefined' && window.SengokuSoundSync) {
            window.SengokuSoundSync.setMuted(false);
          } else if (typeof this.music.setAllMuted === 'function') {
            this.music.setAllMuted(false);
          } else {
            this.music.setMute(false);
            this.music.isBgmMuted = false;
            try { localStorage.setItem('sengoku_bgm_muted', '0'); } catch (_) {}
            window.dispatchEvent(new CustomEvent('sengoku-sound-mute-changed', { detail: { isMuted: false } }));
          }
          syncMainSoundUI(false);
          if (!this.music.timerId || this.music.currentTrack === 'op') {
            try {
              if (this.currentScenarioId) {
                const trk = (typeof this.getSeasonTrackKey === 'function') ? this.getSeasonTrackKey() : 'spring';
                this.music.playTrack(trk, false);
              }
            } catch (_) {}
          }
        }
        this.music.setVolume(val);
      }
    });

    window.addEventListener('sengoku-sound-mute-changed', (e) => {
      syncMainSoundUI(!!e.detail?.isMuted);
    });
    const initMuted = (typeof window !== 'undefined' && window.SengokuSoundSync)
      ? window.SengokuSoundSync.isMuted
      : (this.music ? (!!this.music.isBgmMuted || !!this.music.isMuted) : false);
    syncMainSoundUI(initMuted);



    // 戦況記録・再開 (複数スロット＆JSON入出力) UI初期化

    this.initSaveLoadUI();



    // 戦国管弦楽 響宴録 UI初期化

    this.initMusicJukeboxUI();

  },
};
