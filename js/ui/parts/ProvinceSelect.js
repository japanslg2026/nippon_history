/**
 * @file js/ui/parts/ProvinceSelect.js - UIManager から機能別に分割したメソッド群（7個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */
import { getClanAbility } from '../UIManagerShared.js?v=ha90f9487de';
export const ProvinceSelectMethods = {

  getCircledNumber(num) {
    const n = Math.floor(Number(num) || 0);
    if (n === 0) return '⓪';
    if (n >= 1 && n <= 20) return String.fromCharCode(0x2460 + n - 1);
    if (n >= 21 && n <= 35) return String.fromCharCode(0x3251 + n - 21);
    if (n >= 36 && n <= 50) return String.fromCharCode(0x32b1 + n - 36);
    return `(${n})`;
  },
  // スマホ委任プルダウン: 閉じている時はピクトグラムのみ表示
  syncMobileGovernIcon() {
    const sel = document.getElementById('mobileProvGovernSelect');
    const icon = document.getElementById('mobileProvGovernIcon');
    if (!sel || !icon) return;
    const icons = { direct: '👑', military: '⚔️', domestic: '🌾', balanced: '⚖️', logistics: '🚚' };
    icon.textContent = icons[sel.value] || icons.direct;
    const opt = sel.options[sel.selectedIndex];
    if (opt) sel.title = opt.textContent;
  },

  getGovernModeName(mode) {
    const map = {
      direct: '👑 直轄（手動指揮）',
      military: '⚔️ 軍事進攻型',
      domestic: '🌾 内政型',
      balanced: '⚖️ 均衡型',
      logistics: '🚚 兵站輸送'
    };
    return map[mode] || mode || '直轄';
  },

  clearProvinceSelection() {
    // 未選択時はドロワー（右端スライドパネル／スマホ下部ボトムシート）を閉じ、地図を広く見せる
    this.hideSelectionOutline = true;
    this.selectedProvId = null;

    const sidePanel = document.querySelector('.side-panel');
    if (sidePanel) sidePanel.classList.remove('is-open');
    const mainLayout = document.querySelector('.main-layout');
    if (mainLayout) mainLayout.classList.remove('drawer-open');

    const badge = document.getElementById('selectedProvBadge');
    if (badge) badge.textContent = '';

    const loreBtn = document.getElementById('btnMobileCastleLore');
    if (loreBtn) loreBtn.classList.add('is-hidden');

    const mobileGovWrap = document.getElementById('mobileGovernPolicyWrap');
    if (mobileGovWrap) {
      mobileGovWrap.classList.add('is-hidden');
      mobileGovWrap.style.display = 'none';
    }

    const detailBox = document.getElementById('provDetailBox');
    if (detailBox) {
      // 2026-11-09: 列島外クリック等で選択解除した際は案内文を出さない（PCは従来どおり）
      const isNarrow = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
      detailBox.innerHTML = isNarrow ? '' : '<p style="color:var(--text-muted); text-align:center; padding: 10px 0; font-size: 12pt;">地図上の領国をクリックしてください</p>';
    }

    if (typeof this.updateCommandButtons === 'function') {
      this.updateCommandButtons();
    }
    this.updateMapDisplay();
  },
  // 領国の選択と詳細ドロワー（領国・城郭解説 / 所在武将リスト / 出陣・内政コマンド）表示,
  selectProvince(provId, opts = {}) {
    if (!provId) {
      this.clearProvinceSelection();
      return;
    }

    // diplomacy perspective: 他勢力領をクリックしたら視点を切替
    if (this.mapHeatMode === 'diplomacy') {
      const clicked = (this.provinces || []).find(x => x.id === provId);
      if (clicked && clicked.ownerId) {
        this.mapPerspectiveClanId = clicked.ownerId;
      }
    }

    const reqHighlight = (opts && typeof opts.showHighlight === 'boolean')
      ? opts.showHighlight
      : !this.isSpectatorMode;
    const canShowHighlight = !!reqHighlight && !this.isSpectatorMode;
    this.hideSelectionOutline = !canShowHighlight;
    this.selectedProvId = provId;

    // ドロワー（国軍情・コマンド）は領国を選んだ時だけ開く。季節進行などの再描画や観戦中の自動選択では開かない（2026-11-10）
    const openDrawer = !opts.refresh && (!this.isSpectatorMode || !!opts.fromUser);
    if (openDrawer) {
      const sidePanel = document.querySelector('.side-panel');
      if (sidePanel) sidePanel.classList.add('is-open');
      const mainLayout = document.querySelector('.main-layout');
      if (mainLayout) mainLayout.classList.add('drawer-open');
    }
    const p = this.provinces.find(x => x.id === provId);
    if (!p) return;

    // 自国領土の全最前面押し出し・大名カラー輪郭ハイライト・選択中タイル最前面化を実行
    this.updateMapDisplay();

    if (this.isSpectatorMode && !this._inUpdateUI) {
      this.updateUI();
    }

    const curCastle = (this.currentScenario && this.currentScenario.castles && this.currentScenario.castles[p.id]) || p.castleName || p.castle || '居城';
    const badge = document.getElementById('selectedProvBadge');
    if (badge) {
      badge.textContent = `${p.name} (${curCastle})`;
      badge.style.color = p.ownerId === this.playerClanId ? 'var(--gold-bright)' : '#e0d8c3';
    }

    const loreBtn = document.getElementById('btnMobileCastleLore');
    if (loreBtn) {
      const loreText = p.castleLore || (window.HISTORICAL_CASTLE_LORES && window.HISTORICAL_CASTLE_LORES[curCastle]);
      if (loreText) {
        loreBtn.classList.remove('is-hidden');
        loreBtn.title = `${curCastle}の解説を見る`;
      } else {
        loreBtn.classList.add('is-hidden');
      }
    }

    const isMine = p.ownerId === this.playerClanId;
    const ownerName = this.getClanDisplayName(p.ownerId);

    const detailBox = document.getElementById('provDetailBox');
    if (detailBox) {
      const isBlank = !p.ownerId;
      const provOfficers = this.getOfficersInProvince(p.id);
      const ownerAb = isBlank ? null : getClanAbility(p.ownerId);
      const abStr = ownerAb ? `武${ownerAb.military} 内${ownerAb.politics} 謀${ownerAb.stratagem}` : '';
      const effStats = this.getEffectiveStats(p.id);

      let governorBadge = '';
      if (isBlank) {
        governorBadge = `
          <div style="margin:2px 0; background:rgba(127,140,141,0.15); border:1px solid #7f8c8d; border-radius:3px; padding:3px 8px; display:flex; justify-content:space-between; align-items:center; font-size:12pt; color:#bdc3c7;">
            <span style="font-weight:bold; color:#f5eedc;">🏕️ 領主不在（国人・土豪が自治中）</span>
            <span style="font-size:11pt; color:#ffd700;">※出陣・進軍で無血領有可能</span>
          </div>
        `;
      } else if (effStats.isCapital && effStats.isDaimyo) {
        governorBadge = `
          <div style="margin:2px 0; background:rgba(212,175,55,0.12); border:1px solid #b7950b; border-radius:3px; padding:2px 6px; display:flex; justify-content:space-between; align-items:center; font-size:12pt; white-space:nowrap; overflow:hidden;">
            <div style="display:flex; align-items:center; gap:5px; overflow:hidden;">
              <span style="color:var(--gold-bright); font-weight:bold;">👑 <span class="lbl-pc">本拠: </span>${effStats.name}</span>
              <span style="color:#f5eedc; font-size:12pt;" title="${this.describeLordAides(effStats)}">武<b style="color:#ff6b6b;">${effStats.military}</b>${this.lordAideMark(effStats, 'military')} 内<b style="color:#5dade2;">${effStats.politics}</b>${this.lordAideMark(effStats, 'politics')} 謀<b style="color:#a3e4d7;">${effStats.stratagem}</b>${this.lordAideMark(effStats, 'stratagem')}</span>
            </div>
            ${isMine ? `<button id="btnAppointGovernor" style="background:#b7950b; color:#fff; border:none; padding:1px 6px; border-radius:2px; cursor:pointer; font-size:12pt; font-weight:bold; white-space:nowrap;">交代</button>` : ''}
          </div>
        `;
      } else if (effStats.governor) {
        governorBadge = `
          <div style="margin:2px 0; background:rgba(39,174,96,0.12); border:1px solid #27ae60; border-radius:3px; padding:2px 6px; display:flex; justify-content:space-between; align-items:center; font-size:12pt; white-space:nowrap; overflow:hidden;">
            <div style="display:flex; align-items:center; gap:5px; overflow:hidden;">
              <span style="color:#2ecc71; font-weight:bold;">🏯 <span class="lbl-pc">城主: </span>${effStats.name}</span>

              <span style="color:#d5dbdb; font-size:12pt;" title="${this.describeLordAides(effStats)}">武<b style="color:#ff6b6b;">${effStats.military}</b>${this.lordAideMark(effStats, 'military')} 内<b style="color:#5dade2;">${effStats.politics}</b>${this.lordAideMark(effStats, 'politics')} 謀<b style="color:#a3e4d7;">${effStats.stratagem}</b>${this.lordAideMark(effStats, 'stratagem')}</span>
            </div>
            ${isMine ? `<button id="btnAppointGovernor" style="background:#34495e; color:#fff; border:1px solid #7f8c8d; padding:1px 6px; border-radius:2px; cursor:pointer; font-size:12pt; white-space:nowrap;">交代</button>` : ''}
          </div>
        `;
      } else {
        governorBadge = `
          <div style="margin:2px 0; background:rgba(230,126,34,0.12); border:1px solid #d35400; border-radius:3px; padding:2px 6px; display:flex; justify-content:space-between; align-items:center; font-size:12pt; white-space:nowrap; overflow:hidden;">
            <div style="display:flex; align-items:center; gap:5px; overflow:hidden;">
              <span style="color:#f39c12; font-weight:bold;">🏯 ${effStats.vacantBadge || '城代統治'}</span>
              <span style="color:#f5eedc; font-size:12pt;">武<b style="color:#ff6b6b;">${effStats.military}</b> 内<b style="color:#5dade2;">${effStats.politics}</b> 謀<b style="color:#a3e4d7;">${effStats.stratagem}</b></span>
            </div>
            ${isMine ? `<button id="btnAppointGovernor" style="background:#2980b9; color:#fff; border:1px solid #5dade2; padding:1px 6px; border-radius:2px; cursor:pointer; font-size:12pt; font-weight:bold; white-space:nowrap;">任命</button>` : ''}
          </div>
        `;
      }

      try { this.clampProvinceRice?.(p); this.clampProvinceCommerce?.(p); } catch (e) {} // 表示前に上限へ（2026-10-11 bk, bl）
      detailBox.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:3px; flex-wrap:wrap; gap:2px 6px;">
          <div style="display:flex; align-items:baseline; gap:5px; flex-wrap:wrap;">
            ${isBlank ? `
              <span style="font-size: 12pt;">状態: <strong style="color:#bdc3c7; font-size:12.5pt;">空白地</strong> <span style="font-size: 11.5pt; color:#aaa;">(領主不在・無所属)</span></span>
            ` : `
              <span style="font-size: 12pt;">領主: <strong style="color:var(--gold); font-size:12.5pt;">${ownerName}</strong> <span style="font-size: 12pt; color:#ccc;">(${this.getClanFamilyName(p.ownerId)})</span></span>
            `}
            ${abStr ? `<span class="prov-owner-ab" style="font-size: 12pt; color:#f9e79f; font-weight:bold; background:rgba(0,0,0,0.45); padding:1px 6px; border-radius:3px; border:1px solid #7d6608; white-space:nowrap; letter-spacing:0.5px;">${abStr}</span>` : ''}
          </div>
          <button id="btnViewProvOfficers" class="btn-view-prov-officers" style="background:linear-gradient(180deg, #3d2c1d, #22160d); color:var(--gold-bright); border:1px solid #8e6d3a; border-radius:3px; padding:2px 8px; font-size:11.5pt; font-weight:bold; cursor:pointer; display:inline-flex; align-items:center; gap:5px; box-shadow:0 1px 3px rgba(0,0,0,0.5); white-space:nowrap; transition:all 0.15s ease;" title="${p.name}の在国武将を一覧表示">
            <span class="prov-officers-icon">👥</span><span class="prov-officers-text"> 武将</span>
            <span class="prov-officers-count" style="background:rgba(212,175,55,0.25); color:#ffd700; border-radius:8px; padding:0 5px; font-size:10.5pt; border:1px solid rgba(212,175,55,0.4);">${provOfficers.length}</span>
            <span class="prov-officers-mobile-count">${this.getCircledNumber(provOfficers.length)}</span>
          </button>
        </div>
        ${governorBadge}
        ${(() => {
          const era = (typeof getEraFlavor === 'function') ? getEraFlavor(this.year) : null;
          const troopsLbl = era ? era.troopsLabel : '駐留兵力';
          const troopsUnit = era ? era.troopsUnit : '人';
          const kokuLbl = era ? era.kokudakaLabel : '石高';
          const kokuValUnit = '万石';
          const goldValUnit = era ? era.goldUnit : '貫';

          // 兵力上限（初期兵力 + 石高×10%）および各ステータス上限判定
          const maxTroops = Math.round(typeof this.getProvinceTroopCap === 'function' ? this.getProvinceTroopCap(p) : ((Number(p.rice) || 0) * 12 + 2500));
          const isTroopsMax = (Number(p.troops) || 0) >= maxTroops;

          const maxDefense = typeof this.getProvinceMaxDefense === 'function'
            ? this.getProvinceMaxDefense(p)
            : (p.id === 'echigo' ? 200 : (p.id === 'sagami' ? 150 : 100));
          const isDefenseMax = (Number(p.defense) || 0) >= maxDefense;

          const maxRice = typeof this.getProvinceRiceCap === 'function' ? this.getProvinceRiceCap(p) : 0;
          const isRiceMax = maxRice > 0 && (Number(p.rice) || 0) >= maxRice;

          const maxCommerce = typeof this.getProvinceCommerceCap === 'function' ? this.getProvinceCommerceCap(p) : 0;
          const isCommerceMax = maxCommerce > 0 && (Number(p.commerce) || 0) >= maxCommerce;

          const maxMorale = 100;
          const isMoraleMax = (Number(p.morale) || 0) >= maxMorale;

          const curOrder = p.order !== undefined ? Number(p.order) : 85;
          const isOrderMax = curOrder >= 100;

          const maxStyle = 'color:#00e676; text-shadow:0 0 6px rgba(0,230,118,0.45);';

          return `
            <div class="prov-detail-grid">
              <div class="prov-stat-row"><span><span class="lbl-pc">${troopsLbl}</span><span class="lbl-sp">兵力</span></span><span class="val${isTroopsMax ? ' is-max' : ''}" style="${isTroopsMax ? maxStyle : ''}" title="${isTroopsMax ? `扶養兵力上限に到達 (${maxTroops.toLocaleString()} ${troopsUnit})` : `扶養兵力上限: ${maxTroops.toLocaleString()} ${troopsUnit}`}">${p.troops.toLocaleString()} ${troopsUnit}</span></div>
              <div class="prov-stat-row"><span><span class="lbl-pc">城郭防御</span><span class="lbl-sp">城防御</span></span><span class="val${isDefenseMax ? ' is-max' : ''}" style="${isDefenseMax ? maxStyle : ''}" title="${isDefenseMax ? `城郭防御上限 (${maxDefense})` : `防御上限: ${maxDefense}`}">${p.defense} / ${maxDefense}</span></div>
              <div class="prov-stat-row"><span>${kokuLbl}</span><span class="val${isRiceMax ? ' is-max' : ''}" style="${isRiceMax ? maxStyle : ''}" title="${isRiceMax ? `石高上限に到達 (${(maxRice / 10).toFixed(1)} ${kokuValUnit})` : (maxRice > 0 ? `石高上限: ${(maxRice / 10).toFixed(1)} ${kokuValUnit}` : '')}">${(Number(p.rice) / 10).toFixed(1)} ${kokuValUnit}</span></div>
              <div class="prov-stat-row"><span>商業 (金)</span><span class="val${isCommerceMax ? ' is-max' : ''}" style="${isCommerceMax ? maxStyle : ''}" title="${isCommerceMax ? `商業上限に到達 (${maxCommerce} ${goldValUnit})` : (maxCommerce > 0 ? `商業上限: ${maxCommerce} ${goldValUnit}` : '')}">${p.commerce} ${goldValUnit}</span></div>
              <div class="prov-stat-row"><span>軍勢士気</span><span class="val${isMoraleMax ? ' is-max' : ''}" style="${isMoraleMax ? maxStyle : ''}" title="${isMoraleMax ? '士気上限に到達 (100)' : '士気上限: 100'}">${p.morale}</span></div>
              <div class="prov-stat-row"><span>治安度</span><span class="val${isOrderMax ? ' is-max' : ''}" style="${isOrderMax ? maxStyle : ''}" title="${isOrderMax ? '治安度上限に到達 (100%)' : '治安度上限: 100%'}">${curOrder}%</span></div>
            </div>
          `;
        })()}
        ${isMine ? `
          <div class="prov-govern-policy-row" style="margin-top:2px; background:rgba(0,0,0,0.35); padding:2px 6px; border-radius:3px; border:1px solid #553e2a; display:flex; justify-content:space-between; align-items:center;">
            <span class="govern-policy-label" style="font-size: 12pt; color:var(--gold-bright); white-space:nowrap;">統治方針:</span>
            <select id="singleProvGovernSelect" style="background:#1c130d; color:#fff; border:1px solid #775533; padding:1px 4px; border-radius:3px; font-family:inherit; font-size: 12pt; height:24px;">
              <option value="direct" ${p.governance === 'direct' ? 'selected' : ''}>👑 直轄（手動指揮）</option>
              <option value="military" ${p.governance === 'military' ? 'selected' : ''}>⚔️ 軍事進攻型</option>
              <option value="domestic" ${p.governance === 'domestic' ? 'selected' : ''}>🌾 内政型</option>
              <option value="balanced" ${p.governance === 'balanced' ? 'selected' : ''}>⚖️ 均衡型</option>
              <option value="logistics" ${p.governance === 'logistics' ? 'selected' : ''}>🚚 兵站輸送</option>
            </select>
          </div>
        ` : ''}
        ${(() => {
          const loreTxt = p.castleLore || (window.HISTORICAL_CASTLE_LORES && window.HISTORICAL_CASTLE_LORES[curCastle]) || '';
          const gimmick = (window.CASTLE_GIMMICKS && window.CASTLE_GIMMICKS[p.id]) || null;
          let html = '';
          if (loreTxt || gimmick) {
            html += `<div class="castle-lore-box drawer-castle-lore">`;
            if (loreTxt) {
              html += `<div class="drawer-castle-lore-text">🏯 <strong>${curCastle}</strong>：${loreTxt}</div>`;
            }
            if (gimmick) {
              html += `<div class="drawer-castle-gimmick">${gimmick.icon || '🏯'} <strong>${gimmick.name}</strong>：${gimmick.desc}</div>`;
            }
            html += `</div>`;
          }
          const sortedOfficers = [...provOfficers].sort((a, b) => {
            const roleScore = (off) => {
              if (off.clanId === 'ronin') return 0;
              if (off.isDaimyo) return 3;
              if (off.id === p.governorId) return 2;
              return 1;
            };
            const d = roleScore(b) - roleScore(a);
            if (d !== 0) return d;
            return ((b.military || 0) + (b.politic || 0) + (b.intel || 0)) - ((a.military || 0) + (a.politic || 0) + (a.intel || 0));
          });
          // 右パネルの所在武将の表示は省略（在国武将一覧は領主欄の「武将」ボタンから。2026-11-07）
          return html;
        })()}
      `;

      // スマホ用委任プルダウンの同期・制御
      const mobileGovWrap = document.getElementById('mobileGovernPolicyWrap');
      const mobileGovSelect = document.getElementById('mobileProvGovernSelect');
      if (mobileGovWrap && mobileGovSelect) {
        if (isMine) {
          mobileGovWrap.classList.remove('is-hidden');
          mobileGovWrap.style.display = 'inline-flex';
          mobileGovSelect.value = p.governance || 'direct';
          this.syncMobileGovernIcon();
          mobileGovSelect.disabled = false;
          mobileGovSelect.onchange = (e) => {
            p.governance = e.target.value;
            const pcSelect = document.getElementById('singleProvGovernSelect');
            if (pcSelect) pcSelect.value = p.governance;
            this.syncMobileGovernIcon();
            this.log(`【統治方針】${p.name}の方針を「${this.getGovernModeName(p.governance)}」に変更しました。`);
            this.showOrderResult('📋 統治方針 変更', `${p.name}の方針を「${this.getGovernModeName(p.governance)}」に変更`, '#ffd700');
          };
        } else {
          mobileGovWrap.classList.add('is-hidden');
          mobileGovWrap.style.display = 'none';
        }
      }

      if (isMine) {
        document.getElementById('btnAppointGovernor')?.addEventListener('click', () => {
          this.openAppointGovernorModal(p.id);
        });
        document.getElementById('singleProvGovernSelect')?.addEventListener('change', (e) => {
          p.governance = e.target.value;
          const mobSelect = document.getElementById('mobileProvGovernSelect');
          if (mobSelect) mobSelect.value = p.governance;
          this.syncMobileGovernIcon();
          this.log(`【統治方針】${p.name}の方針を「${this.getGovernModeName(p.governance)}」に変更しました。`);
          this.showOrderResult('📋 統治方針 変更', `${p.name}の方針を「${this.getGovernModeName(p.governance)}」に変更`, '#ffd700');
        });
      }

      document.getElementById('btnViewProvOfficers')?.addEventListener('click', () => {
        this.openProvinceOfficersModal(p.id);
      });
      document.getElementById('btnOpenFullProvOfficers')?.addEventListener('click', () => {
        this.openProvinceOfficersModal(p.id);
      });
      detailBox.querySelectorAll('.drawer-officer-item').forEach(btn => {
        btn.addEventListener('click', () => {
          const oid = btn.getAttribute('data-off-id');
          const off = provOfficers.find(x => x.id === oid) || (this.activeOfficers || this.officers || []).find(x => x.id === oid);
          if (off && typeof this.showOfficerDetailModal === 'function') {
            this.showOfficerDetailModal(off);
          } else {
            this.openProvinceOfficersModal(p.id);
          }
        });
      });
    }

    this.updateCommandButtons();
  },

  openCastleLoreModal(provId) {
    this.pauseAutoPlayForScreen?.('城郭解説の表示');
    const p = (this.provinces || []).find(x => x.id === provId);
    if (!p) return;

    const modal = document.getElementById('castleLoreModal');
    if (!modal) return;

    const curCastle = (this.currentScenario && this.currentScenario.castles && this.currentScenario.castles[p.id]) || p.castleName || p.castle || '居城';
    const loreText = p.castleLore || (window.HISTORICAL_CASTLE_LORES && window.HISTORICAL_CASTLE_LORES[curCastle]) || `${curCastle}の城郭です。`;
    const isBlank = !p.ownerId;
    const ownerName = isBlank ? '空白地（領主不在）' : this.getClanDisplayName(p.ownerId);

    const titleEl = document.getElementById('castleLoreModalTitle');
    if (titleEl) titleEl.textContent = `城郭解説：${curCastle}`;

    const placeEl = document.getElementById('castleLoreModalPlace');
    if (placeEl) placeEl.textContent = `${p.name}国（${curCastle}）`;

    const ownerEl = document.getElementById('castleLoreModalOwner');
    if (ownerEl) {
      ownerEl.textContent = isBlank ? ownerName : `領主: ${ownerName}`;
      ownerEl.style.color = p.ownerId === this.playerClanId ? 'var(--gold-bright)' : '#e0d8c3';
    }

    const contentEl = document.getElementById('castleLoreModalContent');
    if (contentEl) {
      // [32位] 名城固有の攻城戦ギミック連動表示
      const gimmick = window.CASTLE_GIMMICKS && window.CASTLE_GIMMICKS[p.id];
      if (gimmick) {
        contentEl.innerHTML = `
          <div style="margin-bottom:10px;">${loreText}</div>
          <div style="background:linear-gradient(90deg, rgba(80,25,20,0.85), rgba(40,15,10,0.9)); border:1px solid #d4af37; border-radius:4px; padding:8px 12px; font-size:11.5pt; color:#ffd700;">
            <div style="font-weight:bold; font-size:12pt; margin-bottom:4px; display:flex; align-items:center; gap:6px;">
              <span>🏰 名城固有特性：</span><span style="color:#fff;">【${gimmick.title}】</span>
            </div>
            <div style="color:#e0d0b0; font-size:11pt; line-height:1.4;">${gimmick.desc}</div>
            <div style="margin-top:6px; font-size:10.5pt; color:#ffb74d; border-top:1px dashed #664422; padding-top:4px;">
              攻城戦補正：城郭耐久上限 +${gimmick.defenseAdd} ｜ 強襲防御倍率 +${Math.round((gimmick.assaultDefenseMult - 1) * 100)}% ｜ ${gimmick.starveResist ? '兵糧攻め耐性' : '堅城防壁'}
            </div>
          </div>
        `;
      } else {
        contentEl.textContent = loreText;
      }
    }

    const statsEl = document.getElementById('castleLoreModalStats');
    if (statsEl) {
      statsEl.innerHTML = `
        <span style="display:inline-flex; align-items:center; gap:3px;">🛡️ 城防: <strong style="color:var(--gold-bright);">${p.defense}</strong>/${p.id === 'echigo' ? 200 : (p.id === 'sagami' ? 150 : 100)}</span>
        <span style="display:inline-flex; align-items:center; gap:3px;">👥 兵力: <strong style="color:#eee;">${p.troops.toLocaleString()}</strong>人</span>
        <span style="display:inline-flex; align-items:center; gap:3px;">🌾 石高: <strong style="color:#ffcc66;">${(Number(p.rice) / 10).toFixed(1)}</strong>万石</span>
        <span style="display:inline-flex; align-items:center; gap:3px;">💰 商業: <strong style="color:#ffd700;">${p.commerce}</strong>貫</span>
      `;
    }

    modal.classList.remove('hidden');
    try { this.audio.playDecision?.(); } catch (e) {}
  },

  closeCastleLoreModal() {
    const modal = document.getElementById('castleLoreModal');
    if (modal && !modal.classList.contains('hidden')) {
      modal.classList.add('hidden');
      try { this.audio.playCancel?.(); } catch (e) {}
    }
  },
};
