/**
 * @file js/ui/parts/OfficerModals.js - UIManager から機能別に分割したメソッド群（4個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */
import { escapeHtml } from '../../core/Html.js?v=hcbd6e6f6af';
import { formatHistoricalYear } from '../UIManagerShared.js?v=hcbd6e6f6af';
export const OfficerModalsMethods = {

  showOfficerDetailModal(offOrId) {
    this.pauseAutoPlayForScreen?.('武将詳細の表示');
    if (!offOrId) return;
    const targetId = typeof offOrId === 'string' ? ((window.OFFICER_ID_ALIASES && window.OFFICER_ID_ALIASES[offOrId]) || offOrId) : null;
    const requestedOff = typeof offOrId === 'string'
      ? (this.activeOfficers || []).find(o => o.id === targetId || o.id === offOrId) || (this.officers || []).find(o => o.id === targetId || o.id === offOrId) || (window.OFFICERS_MASTER || []).find(o => o.id === targetId || o.id === offOrId) || { name: offOrId }
      : offOrId;
    // 名鑑などがマスター武将を渡してきても、年代別改名済みの現役名簿を優先する。
    const off = requestedOff && requestedOff.id
      ? (this.activeOfficers || []).find(o => o.id === requestedOff.id) || requestedOff
      : requestedOff;

    let modal = document.getElementById('officerDetailModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'officerDetailModal';
      modal.className = 'custom-modal';
      modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.78); z-index:100005; display:flex; justify-content:center; align-items:center;';
      document.body.appendChild(modal);
    }

    const assignedProv = (off.assignedProvId && off.clanId !== 'ronin') ? this.provinces.find(x => x.id === off.assignedProvId && (off.isDaimyo || x.governorId === off.id)) : null;
    const isMyClan = off.clanId === this.playerClanId;
    const isRonin = off.clanId === 'ronin';
    const clanName = isRonin ? '浪人' : this.getClanFamilyName(off.clanId);
    // 所属先は家名だけを示す。身分は左側の独立したバッジで確認できる。
    const detailClanText = clanName;
    const age = this.year - (off.birthYear || 1530);
    const comment = this.getOfficerComment(off);

    let roleBadge = '';
    if (isRonin) {
      roleBadge = '<span style="background:#7f8c8d; color:#fff; padding:3px 12px; border-radius:4px; font-size:12pt;">浪人</span>';
    } else if (off.isDaimyo) {
      roleBadge = '<span style="background:#b7950b; color:#fff; padding:3px 12px; border-radius:4px; font-size:12pt; font-weight:bold;">当主</span>';
    } else if (assignedProv) {
      roleBadge = '<span style="background:#27ae60; color:#fff; padding:3px 12px; border-radius:4px; font-size:12pt;">城主</span>';
    } else {
      roleBadge = '<span style="background:#2980b9; color:#fff; padding:3px 12px; border-radius:4px; font-size:12pt;">家臣</span>';
    }

    modal.innerHTML = `
      <div style="background:#1c130d; border:2px solid var(--gold); border-radius:8px; width:calc(92vw / var(--ui-zoom, 1)); max-width:660px; max-height:calc(88vh / var(--ui-zoom, 1)); display:flex; flex-direction:column; box-shadow:0 0 50px rgba(0,0,0,0.95); color:#f5eedc; font-family:'Noto Serif JP',serif; animation:modalPopIn 0.18s ease-out;">
        <!-- ヘッダー -->
        <div style="padding:14px 22px; border-bottom:1px solid #5a4638; background:linear-gradient(180deg, #2b1d14 0%, #1a110a 100%); display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:15pt; color:var(--gold-bright); font-weight:bold;">❖ 武将詳細・名将列伝 ❖</span>
          </div>
          <button id="closeOfficerDetailBtn" style="background:transparent; border:none; color:#ddd; font-size:20pt; cursor:pointer; padding:0 6px;">✕</button>
        </div>

        <!-- 本文スクロール領域 -->
        <div style="padding:20px 24px; overflow-y:auto; flex:1;">
          <!-- 武将名 & 身分 & 所属 -->
          <div style="display:flex; justify-content:space-between; align-items:baseline; margin-bottom:14px; border-bottom:1px solid #4a3b2c; padding-bottom:10px;">
            <div style="display:flex; align-items:center; gap:12px;">
              <span id="officerDetailName" style="font-size:19pt; font-weight:bold; color:#ffffff; letter-spacing:1px;">${off.name}</span>
              ${roleBadge}
            </div>
            <div style="font-size:12pt;">
              <span style="color:#aaa;">所属: </span>
              <strong style="color:${isRonin ? '#bdc3c7' : (isMyClan ? '#2ecc71' : 'var(--gold)')}; font-size:12.5pt;">${detailClanText}</strong>
            </div>
          </div>

          <!-- 生没年 & 所在・旧国名 & 特技 -->
          <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:18px; background:rgba(0,0,0,0.35); padding:10px 14px; border-radius:5px; border:1px solid #3d2d20;">
            <div style="display:flex; align-items:center; gap:16px; flex-wrap:wrap; font-size:12pt; color:#ccc;">
              <div>
                生没年: <strong style="color:#ffffff;">${off.birthYear != null ? formatHistoricalYear(off.birthYear) + '年' : '?'} 〜 ${off.deathYear != null ? formatHistoricalYear(off.deathYear) + '年' : '?'}</strong>
                <span style="color:#aaa; margin-left:6px;">(現在 ${age}歳)</span>
              </div>
              <div>
                所在: <strong style="color:var(--gold-bright);">${this.getOfficerLocationInfo(off).provName}国</strong>
                <span style="color:#aaa; font-size:11pt; margin-left:2px;">(${this.getOfficerLocationInfo(off).label})</span>
              </div>
              ${(() => { const op = this.officerOriginProv ? this.officerOriginProv(off) : off.defaultProv; return op ? `<div style="font-size:12pt; color:#ccc;">出身: <strong>${this.getProvinceJapaneseName(op)}</strong></div>` : ''; })()}
            </div>
            <div style="font-size:12pt;">
              <span style="color:#ffeaa7; background:rgba(183,149,11,0.25); border:1px solid #b7950b; padding:3px 10px; border-radius:4px; font-weight:bold; font-size:12pt;">
                特技: ${off.skill || '名将の資質'}
              </span>
            </div>
          </div>

          <!-- 能力値カード -->
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px; margin-bottom:20px; text-align:center;">
            <div style="background:rgba(231,76,60,0.14); border:1px solid #c0392b; padding:10px 8px; border-radius:6px;">
              <div style="font-size:12pt; color:#ff7675; font-weight:bold;">武勇</div>
              <div style="font-size:19pt; font-weight:bold; color:#ff7675; margin-top:3px;">${off.military}</div>
            </div>
            <div style="background:rgba(52,152,219,0.14); border:1px solid #2980b9; padding:10px 8px; border-radius:6px;">
              <div style="font-size:12pt; color:#74b9ff; font-weight:bold;">内政</div>
              <div style="font-size:19pt; font-weight:bold; color:#74b9ff; margin-top:3px;">${off.politic || off.politics}</div>
            </div>
            <div style="background:rgba(46,204,113,0.14); border:1px solid #27ae60; padding:10px 8px; border-radius:6px;">
              <div style="font-size:12pt; color:#55efc4; font-weight:bold;">知略</div>
              <div style="font-size:19pt; font-weight:bold; color:#55efc4; margin-top:3px;">${off.intel || off.stratagem}</div>
            </div>
          </div>

          <!-- 人物列伝本文 -->
          <div>
            <div style="font-size:13pt; color:var(--gold); font-weight:bold; margin-bottom:8px; display:flex; align-items:center; gap:8px;">
              <span>📖</span><span>人物列伝・歴史事績</span>
            </div>
            <div id="officerDetailLoreBox" style="background:rgba(0,0,0,0.5); border:1px solid #5a4638; border-radius:6px; padding:16px 18px; font-size:13pt; color:#f0e6d2; line-height:1.85; letter-spacing:0.4px; word-break:break-all;">
              ${off.lore ? this.cleanOfficerLore(off.lore) : '（歴史の波間に埋もれし伝記。記録された詳細な事績はありません）'}
            </div>
          </div>
        </div>

        <!-- フッター -->
        <div style="padding:12px 24px; border-top:1px solid #443322; background:rgba(0,0,0,0.35); display:flex; justify-content:flex-end;">
          <button id="closeOfficerDetailBtnBottom" style="background:#555; color:#fff; border:none; padding:7px 24px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold; transition:0.15s;">閉じる</button>
        </div>
      </div>
    `;

    modal.style.display = 'flex';
    this.audio.playHyoshigi();
    if (!off.lore && typeof window !== 'undefined' && window.DataLoader?.ensureOfficerLore) {
      window.DataLoader.ensureOfficerLore().then((ok) => {
        if (!ok || !off.lore) return;
        const box = document.getElementById('officerDetailLoreBox');
        if (box && modal.style.display !== 'none') {
          box.innerHTML = this.cleanOfficerLore(off.lore);
        }
      }).catch(() => {});
    }

    const closeModal = () => { modal.style.display = 'none'; };
    document.getElementById('closeOfficerDetailBtn')?.addEventListener('click', closeModal);
    document.getElementById('closeOfficerDetailBtnBottom')?.addEventListener('click', closeModal);

    // モーダル背景クリックで閉じる
    modal.onclick = (e) => {
      if (e.target === modal) closeModal();
    };
  },

  // 城主任命モーダル（表形式・ソート対応・幅広ダイアログ・文字サイズ12pt以上）,

  openAppointGovernorModal(provId) {
    this.pauseAutoPlayForScreen?.('城主任命画面の表示');
    const p = this.provinces.find(x => x.id === provId);
    if (!p || p.ownerId !== this.playerClanId) return;

    let modal = document.getElementById('governorAppointModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'governorAppointModal';
      modal.className = 'custom-modal';
      modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); z-index:99999; display:flex; justify-content:center; align-items:center;';
      document.body.appendChild(modal);
    }

    let sortKey = 'role'; // 'role', 'name', 'age', 'military', 'politic', 'intel', 'comment'
    let sortOrder = 'desc'; // 'asc' or 'desc'
    let searchQuery = '';

    const render = () => {
      // 自家の全武将（現在生存中の武将）
      const myOfficers = (this.activeOfficers || this.officers || []).filter(o => o.clanId === this.playerClanId && !o.isDead);
      const currentGov = p.governorId ? myOfficers.find(o => o.id === p.governorId) : null;

      let list = [...myOfficers];

      if (searchQuery) {
        const q = searchQuery.trim().toLowerCase();
        list = list.filter(o => {
          const comment = this.getOfficerComment(o).toLowerCase();
          return (o.name && o.name.toLowerCase().includes(q)) || comment.includes(q);
        });
      }

      // ソート処理
      list.sort((a, b) => {
        let diff = 0;
        if (sortKey === 'role') {
          // 当主(3) > 現職城主(2.5) > 他城主(2) > 待機中(1)
          const getRoleScore = (off) => {
            if (off.isDaimyo) return 3;
            if (off.id === p.governorId) return 2.5;
            if (off.assignedProvId) return 2;
            return 1;
          };
          diff = getRoleScore(a) - getRoleScore(b);
          if (diff === 0) diff = (a.military || 0) - (b.military || 0);
        } else if (sortKey === 'name') {
          diff = (a.name || '').localeCompare(b.name || '', 'ja');
        } else if (sortKey === 'age') {
          const ageA = this.year - (a.birthYear || 1530);
          const ageB = this.year - (b.birthYear || 1530);
          diff = ageA - ageB;
        } else if (sortKey === 'military') {
          diff = (a.military || 0) - (b.military || 0);
        } else if (sortKey === 'politic') {
          diff = (a.politic || 0) - (b.politic || 0);
        } else if (sortKey === 'base') {
          const getBaseName = (off) => {
            if (off.assignedProvId) {
              const pr = this.provinces.find(x => x.id === off.assignedProvId);
              return pr ? pr.name : '';
            }
            if (off.isDaimyo) {
              const home = this.getDaimyoHomeProvince(off);
              return home ? home.name : '';
            }
            return '';
          };
          diff = getBaseName(a).localeCompare(getBaseName(b), 'ja');
        } else if (sortKey === 'intel') {
          diff = (a.intel || 0) - (b.intel || 0);
        } else if (sortKey === 'comment') {
          diff = this.getOfficerComment(a).localeCompare(this.getOfficerComment(b), 'ja');
        }
        return sortOrder === 'desc' ? -diff : diff;
      });

      const getSortIcon = (key) => {
        if (sortKey !== key) return '<span style="color:#776655; font-size:11pt; margin-left:4px;">↕</span>';
        return sortOrder === 'asc' 
          ? '<span style="color:var(--gold-bright); font-size:12pt; margin-left:4px;">▲</span>' 
          : '<span style="color:var(--gold-bright); font-size:12pt; margin-left:4px;">▼</span>';
      };

      modal.innerHTML = `
        <div class="custom-modal-content appoint-modal-content" style="background:#1b140e; border:2px solid var(--gold); border-radius:8px; width:calc(95vw / var(--ui-zoom, 1)); max-width:1180px; height:calc(88vh / var(--ui-zoom, 1)); display:flex; flex-direction:column; box-shadow:0 0 45px rgba(0,0,0,0.95); color:#f5eedc; font-family:'Noto Serif JP',serif;">
          <!-- ヘッダー -->
          <div class="modal-header-bar appoint-header-bar" style="padding:12px 22px; border-bottom:1px solid #5a4638; background:linear-gradient(180deg, #2b1d14 0%, #1a110a 100%); display:flex; justify-content:space-between; align-items:center;">
            <div>
              <h3 class="modal-title-text" style="margin:0; font-size:15pt; color:var(--gold-bright);">❖ ${p.name}国 (${p.castleName || p.castle}) 城代・城主任命 ❖</h3>
              <span class="modal-subtitle-text" style="font-size:12pt; color:#ccc;">武将行をクリックすると直ちに城主任命。各列ヘッダークリックで並び替え。城主不在時は城代が統治（能力${Math.round((p.jodaiRatio || 0.55)*100)}%）。</span>
            </div>
            <button id="closeGovModalBtn" style="background:transparent; border:none; color:#ddd; font-size:20pt; cursor:pointer; padding:0 8px;">✕</button>
          </div>

          <!-- 現在の統治状況バー & 検索 -->
          <div class="modal-control-bar appoint-control-bar" style="padding:10px 20px; background:rgba(0,0,0,0.35); border-bottom:1px dashed #5a4638; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px;">
            <div class="appoint-current-status" style="display:flex; align-items:center; gap:14px;">
              <div>
                <span style="color:#aaa; font-size:12pt;">現在の統治: </span>
                ${currentGov ? (currentGov.isDaimyo ? `<strong style="color:var(--gold-bright); font-size:13pt;">👑 本拠: ${currentGov.name}</strong> <span style="font-size:12pt; color:#ddd;">${this.formatLordStatsInline(p.id, currentGov)}</span>` : `<strong style="color:#2ecc71; font-size:13pt;">🏯 城主: ${currentGov.name}</strong> <span style="font-size:12pt; color:#ddd;">${this.formatLordStatsInline(p.id, currentGov)}</span>`) : `<strong style="color:#e67e22; font-size:13pt;">🏯 ${this.getEffectiveStats(p.id).vacantBadge || '城代統治'}</strong>`}
              </div>
              ${currentGov ? `<button id="btnDismissGov" style="background:#78281f; color:#fff; border:1px solid #c0392b; padding:5px 14px; border-radius:4px; cursor:pointer; font-size:12pt; transition:0.2s;">城代に戻す (城主解任)</button>` : ''}
            </div>
            <div class="modal-search-wrap" style="display:flex; align-items:center; gap:8px;">
              <span class="modal-search-label" style="font-size:12pt; color:#aaa;">検索:</span>
              <input id="inputGovSearch" type="text" placeholder="武将名・特技..." value="${escapeHtml(searchQuery)}" style="background:#22160d; color:#fff; border:1px solid #775533; padding:5px 10px; border-radius:4px; font-size:12pt; width:180px;">
            </div>
          </div>

          <!-- スマホ用ソートバー (身分、名前、武勇、内政、知略、年齢) -->
          <div class="modal-mobile-sort-bar appoint-mobile-sort-bar">
            <span class="mobile-sort-label">並換:</span>
            <button class="mobile-sort-btn ${sortKey === 'role' ? 'active' : ''}" data-key="role">身分${sortKey === 'role' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'name' ? 'active' : ''}" data-key="name">名前${sortKey === 'name' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'military' ? 'active' : ''}" data-key="military">武勇${sortKey === 'military' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'politic' ? 'active' : ''}" data-key="politic">内政${sortKey === 'politic' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'intel' ? 'active' : ''}" data-key="intel">知略${sortKey === 'intel' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'age' ? 'active' : ''}" data-key="age">年齢${sortKey === 'age' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
          </div>

          <!-- テーブル一覧コンテナ -->
          <div class="modal-table-scroll appoint-table-scroll" style="flex:1; overflow-y:auto; padding:0 20px;">
            <table class="appoint-list-table" style="width:100%; border-collapse:collapse; text-align:left; font-size:12pt;">
              <thead>
                <tr style="position:sticky; top:0; background:#261a12; border-bottom:2px solid #775533; z-index:10; box-shadow:0 2px 4px rgba(0,0,0,0.5);">
                  <th class="sortable-gov-th appoint-th-name" data-key="name" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:160px; font-size:12pt;">名前 ${getSortIcon('name')}</th>
                  <th class="sortable-gov-th appoint-th-role" data-key="role" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:110px; text-align:center; font-size:12pt;">身分・配置 ${getSortIcon('role')}</th>
                  <th class="sortable-gov-th appoint-th-base" data-key="base" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:135px; text-align:center; font-size:12pt;">拠点 ${getSortIcon('base')}</th>
                  <th class="sortable-gov-th appoint-th-age" data-key="age" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:80px; text-align:center; font-size:12pt;">年齢 ${getSortIcon('age')}</th>
                  <th class="sortable-gov-th appoint-th-mil" data-key="military" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:85px; text-align:center; font-size:12pt;">武勇 ${getSortIcon('military')}</th>
                  <th class="sortable-gov-th appoint-th-pol" data-key="politic" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:85px; text-align:center; font-size:12pt;">内政 ${getSortIcon('politic')}</th>
                  <th class="sortable-gov-th appoint-th-int" data-key="intel" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:85px; text-align:center; font-size:12pt;">知略 ${getSortIcon('intel')}</th>
                  <th class="appoint-th-action" style="padding:11px 12px; color:var(--gold); width:125px; text-align:center; font-size:12pt;">任命操作</th>
                </tr>
              </thead>
              <tbody>
                ${list.length === 0 ? `
                  <tr>
                    <td colspan="8" style="text-align:center; padding:30px; color:#888; font-size:12pt;">該当する武将は見つかりませんでした。</td>
                  </tr>
                ` : ''}
                ${list.map((off, idx) => {
                  const isAssignedHere = off.clanId !== 'ronin' && off.id === p.governorId;
                  const assignedProv = (off.assignedProvId && off.clanId !== 'ronin') ? this.provinces.find(x => x.id === off.assignedProvId && (off.isDaimyo || x.governorId === off.id)) : null;
                  const age = this.year - (off.birthYear || 1530);

                  let roleBadge = '';
                  if (off.isDaimyo) {
                    roleBadge = '<span style="background:#b7950b; color:#fff; padding:2px 8px; border-radius:3px; font-weight:bold; font-size:12pt;">👑 当主</span>';
                  } else if (isAssignedHere) {
                    roleBadge = '<span style="background:#27ae60; color:#fff; padding:2px 8px; border-radius:3px; font-weight:bold; font-size:12pt;">🏯 当国城主</span>';
                  } else if (assignedProv) {
                    roleBadge = '<span style="background:#5d6d7e; color:#fff; padding:2px 8px; border-radius:3px; font-size:12pt; font-weight:bold;">🏯 城主</span>';
                  } else {
                    roleBadge = '<span style="background:#2980b9; color:#fff; padding:2px 8px; border-radius:3px; font-size:12pt;">待機中</span>';
                  }

                  let baseDisplay = '-';
                  if (assignedProv) {
                    baseDisplay = `<span style="color:#2ecc71; font-weight:bold;">${assignedProv.name}</span><span style="color:#aaa; font-size:11pt; margin-left:3px;">(${assignedProv.castleName || assignedProv.castle})</span>`;
                  } else if (off.isDaimyo) {
                    const capProv = this.getDaimyoHomeProvince(off);
                    baseDisplay = capProv 
                      ? `<span style="color:var(--gold-bright); font-weight:bold;">${capProv.name}</span><span style="color:#aaa; font-size:11pt; margin-left:3px;">(居城)</span>` 
                      : `<span style="color:#888;">所領なし</span>`;
                  } else {
                    baseDisplay = '<span style="color:#5dade2;">本国待機</span>';
                  }

                  const rowBg = isAssignedHere 
                    ? 'rgba(39, 174, 96, 0.16)' 
                    : (idx % 2 === 0 ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.18)');

                  return `
                    <tr class="appoint-table-row" data-off-id="${off.id}" title="${isAssignedHere ? '現在任命中' : `クリックして${off.name}を城主任命`}" style="background:${rowBg}; border-bottom:1px solid #3d2d20; cursor:pointer; font-size:12pt; transition:background 0.15s;" onmouseover="this.style.background='rgba(215, 175, 100, 0.12)'" onmouseout="this.style.background='${rowBg}'">
                      <td class="appoint-td-name" style="padding:10px 12px; font-weight:bold; color:#ffffff; white-space:nowrap; font-size:12.5pt;">
                        ${off.name}
                      </td>
                      <td class="appoint-td-role" style="padding:10px 12px; text-align:center; white-space:nowrap;">
                        ${roleBadge}
                      </td>
                      <td class="appoint-td-base" style="padding:10px 12px; text-align:center; white-space:nowrap; font-size:12pt;">
                        ${baseDisplay}
                      </td>
                      <td class="appoint-td-age" style="padding:10px 10px; text-align:center; color:#ddd; white-space:nowrap; font-size:12pt;">
                        ${age}歳
                      </td>
                      <td class="appoint-td-mil" style="padding:10px 10px; text-align:center; white-space:nowrap;">
                        <b style="color:#ff6b6b; font-size:12.5pt;">${off.military}</b>
                      </td>
                      <td class="appoint-td-pol" style="padding:10px 10px; text-align:center; white-space:nowrap;">
                        <b style="color:#5dade2; font-size:12.5pt;">${off.politic}</b>
                      </td>
                      <td class="appoint-td-int" style="padding:10px 10px; text-align:center; white-space:nowrap;">
                        <b style="color:#a3e4d7; font-size:12.5pt;">${off.intel}</b>
                      </td>
                      <td class="appoint-td-mobile-card" style="display:none;">
                        <!-- 1行目: 武将名・年齢 (左) ＆ 能力値 (右) -->
                        <div class="appoint-mcard-row1">
                          <div class="appoint-mcard-left">
                            <strong class="appoint-mcard-name">${off.name}</strong>
                            <span class="appoint-mcard-age">${age}歳</span>
                          </div>
                          <div class="appoint-mcard-stats">
                            <span class="stat-mil">武<b>${off.military}</b></span>
                            <span class="stat-pol">内<b>${off.politic}</b></span>
                            <span class="stat-int">智<b>${off.intel}</b></span>
                          </div>
                        </div>
                        <!-- 2行目: 身分・拠点 (左) ＆ 任命ボタン (右) -->
                        <div class="appoint-mcard-row2">
                          <div class="appoint-mcard-meta">
                            <span class="appoint-mcard-role">${roleBadge}</span>
                            <span class="appoint-mcard-base">🏯${baseDisplay}</span>
                          </div>
                          <div class="appoint-mcard-action">
                            ${isAssignedHere ? `
                              <span style="color:#2ecc71; font-weight:bold; font-size:9pt;">任命中</span>
                            ` : `
                              <button class="btn-select-gov" data-off-id="${off.id}" style="background:#1b4f72; color:#fff; border:1px solid #3498db; padding:2px 8px; border-radius:3px; cursor:pointer; font-size:8.5pt; font-weight:bold;">任命</button>
                            `}
                          </div>
                        </div>
                      </td>
                      <td class="appoint-td-action" style="padding:10px 12px; text-align:center; white-space:nowrap;">
                        ${isAssignedHere ? `
                          <span style="color:#2ecc71; font-weight:bold; font-size:12pt;">任命中</span>
                        ` : `
                          <button class="btn-select-gov" data-off-id="${off.id}" style="background:#1b4f72; color:#fff; border:1px solid #3498db; padding:5px 12px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold; transition:all 0.15s;">城主任命</button>
                        `}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <!-- フッター -->
          <div class="modal-footer-bar appoint-footer-bar" style="padding:12px 20px; border-top:1px solid #443322; background:rgba(0,0,0,0.4); display:flex; justify-content:space-between; align-items:center;">
            <span class="modal-footer-info" style="font-size:12pt; color:#aaa;">表示中: ${list.length}名 (現在年: ${formatHistoricalYear(this.year)}年) 💡武将行をクリックで直ちに城主任命</span>
            <div class="appoint-footer-btn-group" style="display:flex; gap:8px;">
              <button id="openBatchGovFromSingle" class="btn-batch-gov" style="background:#1b4f72; color:#fff; border:1px solid #3498db; padding:7px 16px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold; white-space:nowrap;">
                <span class="btn-label-full">城主を一括任命</span>
                <span class="btn-label-short">一括任命</span>
              </button>
              <button id="closeGovModalBtnBottom" class="modal-footer-close-btn" style="background:#555; color:#fff; border:none; padding:7px 22px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold; white-space:nowrap;">
                <span class="btn-label-full">閉じる</span>
                <span class="btn-label-short">閉じる</span>
              </button>
            </div>
          </div>
        </div>
      `;

      modal.style.display = 'flex';

      const closeModal = () => { modal.style.display = 'none'; };
      document.getElementById('closeGovModalBtn')?.addEventListener('click', closeModal);
      document.getElementById('closeGovModalBtnBottom')?.addEventListener('click', closeModal);
      document.getElementById('openBatchGovFromSingle')?.addEventListener('click', () => {
        closeModal();
        this.openBatchGovernorModal();
      });

      // ヘッダークリックソート
      modal.querySelectorAll('.sortable-gov-th').forEach(th => {
        th.addEventListener('click', () => {
          const key = th.dataset.key;
          if (sortKey === key) {
            sortOrder = (sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            sortKey = key;
            sortOrder = (key === 'name' || key === 'base' ? 'asc' : 'desc');
          }
          render();
        });
      });

      // スマホ用ソートボタンクリック
      modal.querySelectorAll('.appoint-mobile-sort-bar .mobile-sort-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.key;
          if (sortKey === key) {
            sortOrder = (sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            sortKey = key;
            sortOrder = (key === 'name' || key === 'base' ? 'asc' : 'desc');
          }
          render();
        });
      });

      // 解任ボタン
      document.getElementById('btnDismissGov')?.addEventListener('click', () => {
        if (currentGov) {
          currentGov.assignedProvId = null;
        }
        p.governorId = null;
        const isCap = this.isCapitalProvince(p.id, p.ownerId);
        if (isCap) {
          this.log(`【城主解任】${p.name}の城主を解任し、大名本拠地親政（能力100%発揮）としました。`);
        } else {
          this.log(`【城主解任】${p.name}の城主を解任し、城代統治（大名能力の${Math.round((p.jodaiRatio || 0.55)*100)}%発揮）としました。`);
        }
        this.audio.playHyoshigi();
        closeModal();
        this.updateUI({ provId: p.id });
      });

      // 武将を城主任命する共通処理
      const appointOfficer = (offId) => {
        const newGov = myOfficers.find(o => o.id === offId);
        if (!newGov) return;
        if (newGov.id === p.governorId) {
          closeModal();
          return;
        }
        this.commitGovernorAppointment(p.id, offId);
        closeModal();
        this.updateUI({ provId: p.id });
      };

      // 行クリックで直接その武将を城主任命（列伝は表示しない）
      modal.querySelectorAll('.appoint-table-row').forEach(row => {
        row.addEventListener('click', (e) => {
          const offId = row.dataset.offId;
          appointOfficer(offId);
        });
      });

      // 検索入力
      const searchInp = document.getElementById('inputGovSearch');
      if (searchInp) {
        const applySearch = (value) => {
          searchQuery = value;
          render();
          const newInp = document.getElementById('inputGovSearch');
          if (newInp) {
            newInp.focus();
            newInp.selectionStart = newInp.selectionEnd = newInp.value.length;
          }
        };
        searchInp.addEventListener('input', (e) => {
          if (e.isComposing || e.inputType === 'insertCompositionText') return;
          applySearch(e.target.value);
        });
        searchInp.addEventListener('compositionend', (e) => {
          applySearch(e.target.value);
        });
      }

      // 任命ボタン（行クリックと同一の任命処理を実行）
      modal.querySelectorAll('.btn-select-gov').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const offId = e.currentTarget.dataset.offId;
          appointOfficer(offId);
        });
      });
    };

    render();
  },

  // 城主一人を任命する。silent のときはログと音を出さない（一括任命用）,

  openBatchGovernorModal() {
    this.pauseAutoPlayForScreen?.('一括城主任命画面の表示');
    const mine = (this.provinces || []).filter(p => p.ownerId === this.playerClanId);
    if (mine.length === 0) {
      this.showOrderResult('⚠ 領国なし', '城主を任命できる自領がありません。', '#e67e22');
      return;
    }

    let modal = document.getElementById('batchGovernorModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'batchGovernorModal';
      modal.className = 'custom-modal';
      modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); z-index:100000; display:flex; justify-content:center; align-items:center;';
      document.body.appendChild(modal);
    }

    const officers = () => (this.activeOfficers || []).filter(o => o.clanId === this.playerClanId && !o.isDead);
    const draft = new Map();
    mine.forEach(p => draft.set(p.id, p.governorId || ''));

    const officerScore = (o) => (Number(o.politic) || 0) * 2 + (Number(o.intel) || 0) + (Number(o.military) || 0);

    const fillVacant = () => {
      const used = new Set();
      mine.forEach(p => {
        const id = draft.get(p.id);
        if (id) used.add(id);
      });

      let pool = officers().filter(o => !o.isDaimyo && !used.has(o.id));
      const vacant = mine.filter(p => !draft.get(p.id) && !this.isCapitalProvince(p.id, this.playerClanId));
      const remainingVacant = [];
      vacant.forEach(p => {
        const homeOfficers = pool.filter(o => o.defaultProv === p.id);
        if (homeOfficers.length > 0) {
          homeOfficers.sort((a, b) => officerScore(b) - officerScore(a));
          const best = homeOfficers[0];
          draft.set(p.id, best.id);
          used.add(best.id);
          pool = pool.filter(o => o.id !== best.id);
        } else {
          remainingVacant.push(p);
        }
      });

      const combat = (o) => (Number(o.military) || 0) * 2 + (Number(o.intel) || 0) + (Number(o.politic) || 0);
      const civil = (o) => (Number(o.politic) || 0) * 2 + (Number(o.intel) || 0) + (Number(o.military) || 0);
      const fronts = remainingVacant.filter(p => this.isClanFrontline(p))
        .sort((a, b) => this.frontlineWeight(b) - this.frontlineWeight(a));
      const rears = remainingVacant.filter(p => !this.isClanFrontline(p));
      pool.sort((a, b) => combat(b) - combat(a));
      fronts.forEach(p => {
        const next = pool.shift();
        if (!next) return;
        draft.set(p.id, next.id);
        used.add(next.id);
      });
      pool.sort((a, b) => civil(b) - civil(a));
      rears.forEach(p => {
        const next = pool.shift();
        if (!next) return;
        draft.set(p.id, next.id);
        used.add(next.id);
      });
    };

    mine.forEach(p => {
      if (!draft.get(p.id) && !this.isCapitalProvince(p.id, this.playerClanId)) {
        const used = new Set([...draft.values()].filter(Boolean));
        const homeOff = officers().find(o => !o.isDaimyo && !used.has(o.id) && o.defaultProv === p.id);
        if (homeOff) draft.set(p.id, homeOff.id);
      }
    });

    const render = () => {
      const offs = officers();
      const rows = mine.map(p => {
        const selected = draft.get(p.id) || '';
        const isCap = this.isCapitalProvince(p.id, this.playerClanId);
        const options = [`<option value="">城代のまま</option>`].concat(offs.map(o => {
          const age = this.year - (o.birthYear || 1530);
          const isHome = o.defaultProv === p.id;
          const homeBadge = isHome ? '★ゆかりの国 ' : '';
          const role = o.isDaimyo ? '当主' : (o.assignedProvId && o.assignedProvId !== p.id ? '他城' : '待機');
          return `<option value="${o.id}" ${selected === o.id ? 'selected' : ''}>${homeBadge}${o.name}（${role}・${age}歳 武${o.military} 内${o.politic} 謀${o.intel}）</option>`;
        })).join('');
        return `
          <tr style="border-bottom:1px solid #3d2d20;">
            <td style="padding:8px 10px; color:#fff; font-weight:bold; white-space:nowrap;">${this.getProvinceJapaneseName(p.id)} <span style="color:#aaa; font-weight:normal; font-size:11pt;">${p.castleName || p.castle || ''}</span> ${isCap ? '<span style="color:var(--gold-bright); font-size:11pt;">本拠</span>' : ''}</td>
            <td style="padding:8px 10px;">
              <select class="batch-gov-select" data-prov-id="${p.id}" style="width:100%; background:#22160d; color:#fff; border:1px solid #775533; padding:6px 8px; border-radius:4px; font-size:12pt;">
                ${options}
              </select>
            </td>
          </tr>`;
      }).join('');

      modal.innerHTML = `
        <div style="background:#1b140e; border:2px solid var(--gold); border-radius:8px; width:calc(95vw / var(--ui-zoom, 1)); max-width:920px; height:calc(86vh / var(--ui-zoom, 1)); display:flex; flex-direction:column; color:#f5eedc; font-family:'Noto Serif JP',serif;">
          <div style="padding:12px 20px; border-bottom:1px solid #5a4638; display:flex; justify-content:space-between; align-items:center; background:linear-gradient(180deg, #2b1d14 0%, #1a110a 100%);">
            <div>
              <h3 style="margin:0; font-size:15pt; color:var(--gold-bright);">❖ 城主一括任命 ❖</h3>
              <span style="font-size:12pt; color:#ccc;">各国の城主を選んで一度に任命します。自動任命はゆかりの地を優先し、強い武将を前線の城へ、残りの待機武将も空いた城へ配ります。本拠は対象外です。</span>
            </div>
            <button id="closeBatchGovBtn" style="background:transparent; border:none; color:#ddd; font-size:20pt; cursor:pointer;">✕</button>
          </div>
          <div style="flex:1; overflow-y:auto; padding:8px 16px;">
            <table style="width:100%; border-collapse:collapse; font-size:12pt;">
              <thead>
                <tr style="position:sticky; top:0; background:#261a12; color:var(--gold);">
                  <th style="text-align:left; padding:8px 10px; width:34%;">領国</th>
                  <th style="text-align:left; padding:8px 10px;">城主</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
          <div style="padding:12px 16px; border-top:1px solid #443322; display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <button id="batchGovAutoFill" style="background:#1b4f72; color:#fff; border:1px solid #3498db; padding:8px 14px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold;">空き城を自動任命</button>
            <div style="display:flex; gap:8px;">
              <button id="batchGovApply" style="background:linear-gradient(180deg, #d4af37, #b7950b); color:#111; border:none; padding:8px 18px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold;">この内容で一括任命</button>
              <button id="closeBatchGovBtnBottom" style="background:#555; color:#fff; border:none; padding:8px 16px; border-radius:4px; cursor:pointer; font-size:12pt;">閉じる</button>
            </div>
          </div>
        </div>`;

      const close = () => { modal.style.display = 'none'; };
      document.getElementById('closeBatchGovBtn')?.addEventListener('click', close);
      document.getElementById('closeBatchGovBtnBottom')?.addEventListener('click', close);
      modal.onclick = (e) => { if (e.target === modal) close(); };

      modal.querySelectorAll('.batch-gov-select').forEach(sel => {
        sel.addEventListener('change', () => {
          const provId = sel.dataset.provId;
          const val = sel.value;
          if (val) {
            mine.forEach(other => {
              if (other.id !== provId && draft.get(other.id) === val) draft.set(other.id, '');
            });
          }
          draft.set(provId, val);
          render();
        });
      });

      document.getElementById('batchGovAutoFill')?.addEventListener('click', () => {
        fillVacant();
        render();
      });

      document.getElementById('batchGovApply')?.addEventListener('click', () => {
        const daimyo = offs.find(o => o.isDaimyo);
        const ordered = mine.slice().sort((a, b) => {
          const aD = draft.get(a.id) && daimyo && draft.get(a.id) === daimyo.id ? 1 : 0;
          const bD = draft.get(b.id) && daimyo && draft.get(b.id) === daimyo.id ? 1 : 0;
          return aD - bD;
        });
        let changed = 0;
        ordered.forEach(p => {
          const want = draft.get(p.id) || '';
          if (!want) {
            if (this.clearCastleGovernor(p.id, { silent: true })) changed++;
          } else if (this.commitGovernorAppointment(p.id, want, { silent: true })) {
            changed++;
          }
        });
        this.log(`【城主一括任命】${changed}件の城主任命を更新しました。`, 'important');
        this.audio.playTaiko();
        this.showOrderResult('🏯 城主一括任命', `${changed}件の任命を更新しました`, '#2ecc71');
        const listOpen = document.getElementById('provinceListModal')?.style.display === 'flex';
        close();
        if (this.selectedProvId) this.updateUI({ provId: this.selectedProvId });
        if (listOpen) this.openProvinceListModal();
      });
    };

    render();
    modal.style.display = 'flex';
    this.audio.playHyoshigi();
    if (!off.lore && typeof window !== 'undefined' && window.DataLoader?.ensureOfficerLore) {
      window.DataLoader.ensureOfficerLore().then((ok) => {
        if (!ok || !off.lore) return;
        const box = document.getElementById('officerDetailLoreBox');
        if (box && modal.style.display !== 'none') {
          box.innerHTML = this.cleanOfficerLore(off.lore);
        }
      }).catch(() => {});
    }
  },

  // 武将一覧モーダル（表形式・ソート対応・幅広ダイアログ・文字サイズ12pt以上）,

  openOfficerListModal() {
    this.pauseAutoPlayForScreen?.('武将一覧の表示');
    this.reconcileDaimyoWithMap();
    let modal = document.getElementById('officerListModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'officerListModal';
      modal.className = 'custom-modal';
      modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); z-index:99999; display:flex; justify-content:center; align-items:center;';
      document.body.appendChild(modal);
    }

    let currentTab = 'my'; // 'my', 'all', or 'ronin'
    let sortKey = 'role'; // 'role', 'name', 'clan', 'age', 'military', 'politic', 'intel', 'comment'
    let sortOrder = 'desc'; // 'asc' or 'desc'
    let searchQuery = '';

    const render = () => {
      const allActive = (this.activeOfficers || this.officers || []).filter(o => !o.isDead);
      const myActive = allActive.filter(o => o.clanId === this.playerClanId);
      const roninActive = allActive.filter(o => o.clanId === 'ronin');

      let list = currentTab === 'my' ? [...myActive] : (currentTab === 'ronin' ? [...roninActive] : [...allActive]);

      if (searchQuery) {
        const q = searchQuery.trim().toLowerCase();
        list = list.filter(o => {
          const comment = this.getOfficerComment(o).toLowerCase();
          const clanName = `${this.getClanDisplayName(o.clanId) || ''} ${this.getClanFamilyName(o.clanId) || ''}`.toLowerCase();
          return (o.name && o.name.toLowerCase().includes(q)) || 
                 comment.includes(q) || 
                 clanName.includes(q);
        });
      }

      // ソート処理
      list.sort((a, b) => {
        let diff = 0;
        if (sortKey === 'role') {
          // 当主(3) > 城代(2) > 待機中(1) > 浪人(0)
          const getRoleScore = (off) => {
            if (off.clanId === 'ronin') return 0;
            if (off.isDaimyo) return 3;
            if (off.assignedProvId) return 2;
            return 1;
          };
          diff = getRoleScore(a) - getRoleScore(b);
          if (diff === 0) diff = (a.military || 0) - (b.military || 0);
        } else if (sortKey === 'base') {
          diff = this.provinceGeoRank(this.officerBaseProvinceId(a)) - this.provinceGeoRank(this.officerBaseProvinceId(b));
          if (diff === 0) diff = (a.name || '').localeCompare(b.name || '', 'ja');
        } else if (sortKey === 'name') {
          diff = (a.name || '').localeCompare(b.name || '', 'ja');
        } else if (sortKey === 'clan') {
          const clanA = a.clanId === 'ronin' ? '浪人' : (this.getClanDisplayName(a.clanId) || '');
          const clanB = b.clanId === 'ronin' ? '浪人' : (this.getClanDisplayName(b.clanId) || '');
          diff = clanA.localeCompare(clanB, 'ja');
        } else if (sortKey === 'age') {
          const ageA = this.year - (a.birthYear || 1530);
          const ageB = this.year - (b.birthYear || 1530);
          diff = ageA - ageB;
        } else if (sortKey === 'military') {
          diff = (a.military || 0) - (b.military || 0);
        } else if (sortKey === 'politic') {
          diff = (a.politic || 0) - (b.politic || 0);
        } else if (sortKey === 'intel') {
          diff = (a.intel || 0) - (b.intel || 0);
        } else if (sortKey === 'comment') {
          diff = this.getOfficerComment(a).localeCompare(this.getOfficerComment(b), 'ja');
        }
        return sortOrder === 'desc' ? -diff : diff;
      });

      const getSortIcon = (key) => {
        if (sortKey !== key) return '<span style="color:#776655; font-size:11pt; margin-left:4px;">↕</span>';
        return sortOrder === 'asc' 
          ? '<span style="color:var(--gold-bright); font-size:12pt; margin-left:4px;">▲</span>' 
          : '<span style="color:var(--gold-bright); font-size:12pt; margin-left:4px;">▼</span>';
      };

      modal.innerHTML = `
        <div class="custom-modal-content officer-modal-content" style="background:#1b140e; border:2px solid var(--gold); border-radius:8px; width:calc(95vw / var(--ui-zoom, 1)); max-width:1400px; height:calc(88vh / var(--ui-zoom, 1)); display:flex; flex-direction:column; box-shadow:0 0 45px rgba(0,0,0,0.95); color:#f5eedc; font-family:'Noto Serif JP',serif;">
          <!-- ヘッダー -->
          <div class="modal-header-bar" style="padding:12px 22px; border-bottom:1px solid #5a4638; background:linear-gradient(180deg, #2b1d14 0%, #1a110a 100%); display:flex; justify-content:space-between; align-items:center;">
            <div>
              <h3 class="modal-title-text" style="margin:0; font-size:15pt; color:var(--gold-bright);">❖ 参陣武将録・名将一覧 ❖</h3>
              <span class="modal-subtitle-text" style="font-size:12pt; color:#ccc;">自軍および天下に名轟く武将・浪人の身分・拠点・能力を閲覧できます。浪人は直接登用も可能です。</span>
            </div>
            <button id="closeOfficerModalBtn" style="background:transparent; border:none; color:#ddd; font-size:20pt; cursor:pointer; padding:0 8px;">✕</button>
          </div>

          <!-- コントロールバー（タブ、検索） -->
          <div class="modal-control-bar" style="padding:10px 20px; background:rgba(0,0,0,0.35); border-bottom:1px dashed #5a4638; display:flex; flex-wrap:wrap; gap:12px; justify-content:space-between; align-items:center;">
            <div class="modal-tabs-wrap" style="display:flex; gap:8px; flex-wrap:wrap;">
              <button id="tabMyOfficers" style="background:${currentTab === 'my' ? '#922b21' : '#2b1d14'}; color:#fff; border:1px solid ${currentTab === 'my' ? '#c0392b' : '#664422'}; padding:6px 16px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold; transition:0.2s;">
                我が軍の武将 (${myActive.length}名)
              </button>
              <button id="tabRoninOfficers" style="background:${currentTab === 'ronin' ? '#b7950b' : '#2b1d14'}; color:${currentTab === 'ronin' ? '#fff' : '#f1c40f'}; border:1px solid ${currentTab === 'ronin' ? '#d4af37' : '#886622'}; padding:6px 16px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold; transition:0.2s;">
                🤝 浪人・未仕官 (${roninActive.length}名)
              </button>
              <button id="tabAllOfficers" style="background:${currentTab === 'all' ? '#922b21' : '#2b1d14'}; color:#fff; border:1px solid ${currentTab === 'all' ? '#c0392b' : '#664422'}; padding:6px 16px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold; transition:0.2s;">
                天下の武将 (${allActive.length}名)
              </button>
            </div>

            <div class="modal-search-wrap" style="display:flex; align-items:center; gap:8px;">
              <span class="modal-search-label" style="font-size:12pt; color:#aaa;">検索:</span>
              <input id="inputOfficerSearch" type="text" placeholder="武将名・所属..." value="${escapeHtml(searchQuery)}" style="background:#22160d; color:#fff; border:1px solid #775533; padding:5px 10px; border-radius:4px; font-size:12pt; width:190px;">
            </div>
          </div>

          <!-- スマホ用ソートバー (身分、拠点、名前、所属、武勇、内政、知略、年齢) -->
          <div class="modal-mobile-sort-bar officer-mobile-sort-bar">
            <span class="mobile-sort-label">並換:</span>
            <button class="mobile-sort-btn ${sortKey === 'role' ? 'active' : ''}" data-key="role">身分${sortKey === 'role' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'base' ? 'active' : ''}" data-key="base">拠点${sortKey === 'base' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'name' ? 'active' : ''}" data-key="name">名前${sortKey === 'name' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'clan' ? 'active' : ''}" data-key="clan">所属${sortKey === 'clan' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'military' ? 'active' : ''}" data-key="military">武勇${sortKey === 'military' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'politic' ? 'active' : ''}" data-key="politic">内政${sortKey === 'politic' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'intel' ? 'active' : ''}" data-key="intel">知略${sortKey === 'intel' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'age' ? 'active' : ''}" data-key="age">年齢${sortKey === 'age' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
          </div>

          <!-- 武将テーブル一覧 -->
          <div class="modal-table-scroll officer-table-scroll" style="flex:1; overflow-y:auto; padding:0 20px;">
            <table class="officer-list-table" style="width:100%; border-collapse:collapse; text-align:left; font-size:12pt;">
              <thead>
                <tr style="position:sticky; top:0; background:#261a12; border-bottom:2px solid #775533; z-index:10; box-shadow:0 2px 4px rgba(0,0,0,0.5);">
                  <th class="sortable-off-th off-th-name" data-key="name" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:140px; font-size:12pt;">名前 ${getSortIcon('name')}</th>
                  <th class="sortable-off-th off-th-role" data-key="role" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:110px; text-align:center; font-size:12pt;">配置 ${getSortIcon('role')}</th>
                  <th class="sortable-off-th off-th-base" data-key="base" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:135px; text-align:center; font-size:12pt;">拠点 ${getSortIcon('base')}</th>
                  <th class="sortable-off-th off-th-clan" data-key="clan" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:130px; font-size:12pt;">所属 ${getSortIcon('clan')}</th>
                  <th class="sortable-off-th off-th-age" data-key="age" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:150px; text-align:center; font-size:12pt;">年齢・生没年 ${getSortIcon('age')}</th>
                  <th class="sortable-off-th off-th-mil" data-key="military" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:90px; text-align:center; font-size:12pt;">武勇 ${getSortIcon('military')}</th>
                  <th class="sortable-off-th off-th-pol" data-key="politic" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:90px; text-align:center; font-size:12pt;">内政 ${getSortIcon('politic')}</th>
                  <th class="sortable-off-th off-th-int" data-key="intel" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:90px; text-align:center; font-size:12pt;">知略 ${getSortIcon('intel')}</th>
                  <th class="off-th-action" style="padding:11px 10px; color:var(--gold); width:100px; text-align:center; font-size:12pt;">登用</th>
                </tr>
              </thead>
              <tbody>
                ${list.length === 0 ? `
                  <tr>
                    <td colspan="9" style="text-align:center; padding:30px; color:#888; font-size:12pt;">該当する武将は見つかりませんでした。</td>
                  </tr>
                ` : ''}
                ${list.map((off, idx) => {
                  const assignedProv = (off.assignedProvId && off.clanId !== 'ronin') ? this.provinces.find(x => x.id === off.assignedProvId && (off.isDaimyo || x.governorId === off.id)) : null;
                  const isMyClan = off.clanId === this.playerClanId;
                  const isRonin = off.clanId === 'ronin';
                  const homeProv = off.isDaimyo ? this.getDaimyoHomeProvince(off) : null;
                  const isMapDaimyo = !!homeProv;
                  const clanName = isRonin ? '浪人 (未仕官)' : this.getClanFamilyName(off.clanId);
                  const clanAffiliation = isRonin ? clanName : (isMapDaimyo ? `${clanName} (当主)` : `${clanName} 配下`);
                  const age = this.year - (off.birthYear || 1530);

                  let roleBadge = '';
                  if (isRonin) {
                    roleBadge = '<span style="background:#7f8c8d; color:#fff; padding:2px 8px; border-radius:3px; font-size:12pt;">浪人</span>';
                  } else if (isMapDaimyo) {
                    roleBadge = '<span style="background:#b7950b; color:#fff; padding:2px 8px; border-radius:3px; font-size:12pt; font-weight:bold;">👑 当主</span>';
                  } else if (assignedProv) {
                    roleBadge = '<span style="background:#27ae60; color:#fff; padding:2px 8px; border-radius:3px; font-size:12pt; font-weight:bold;">🏯 城主</span>';
                  } else {
                    roleBadge = '<span style="background:#2980b9; color:#fff; padding:2px 8px; border-radius:3px; font-size:12pt;">待機中</span>';
                  }

                  // 拠点
                  let baseDisplay = '-';
                  if (assignedProv) {
                    baseDisplay = `<span style="color:#2ecc71; font-weight:bold;">${assignedProv.name}</span><span style="color:#aaa; font-size:11pt; margin-left:3px;">(${assignedProv.castleName || assignedProv.castle})</span>`;
                  } else if (isMapDaimyo) {
                    baseDisplay = `<span style="color:var(--gold-bright); font-weight:bold;">${homeProv.name}</span><span style="color:#aaa; font-size:11pt; margin-left:3px;">(居城)</span>`;
                  } else if (isRonin) {
                    const defProvName = off.defaultProv ? this.getProvinceJapaneseName(off.defaultProv) : '';
                    const isDefProvMine = off.defaultProv && this.provinces.some(p => p.id === off.defaultProv && p.ownerId === this.playerClanId);
                    baseDisplay = defProvName 
                      ? `<span style="color:${isDefProvMine ? '#2ecc71' : '#bdc3c7'}; font-weight:${isDefProvMine ? 'bold' : 'normal'};">${defProvName}</span><span style="color:#888; font-size:11pt; margin-left:3px;">(${isDefProvMine ? '自領内' : '流浪'})</span>` 
                      : '<span style="color:#888;">諸国流浪</span>';
                  } else {
                    // 自領内にゆかりの地があればそこで待機、なければ主君の本拠
                    const baseProvId = this.officerBaseProvinceId(off);
                    const baseProv = baseProvId ? this.provinces.find(p => p.id === baseProvId) : null;
                    baseDisplay = baseProv 
                      ? `<span style="color:#5dade2;">${baseProv.name}</span><span style="color:#888; font-size:11pt; margin-left:3px;">(待機)</span>` 
                      : '<span style="color:#888;">本国待機</span>';
                  }

                  const rowBg = isMapDaimyo 
                    ? 'rgba(183, 149, 11, 0.12)' 
                    : (idx % 2 === 0 ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.18)');

                  const roninReach = isRonin ? this.getRoninServiceReach(off, this.playerClanId) : null;
                  const farNote = roninReach && roninReach.dist > 1
                    ? `<div style="font-size:10pt; color:${roninReach.lacksHeir ? '#f5b041' : '#85c1e9'}; margin-top:2px;">${roninReach.lacksHeir ? '遠国・跡継ぎ不在で上昇' : '遠国・登用可'}</div>`
                    : '';
                  const recruitBtn = isRonin
                    ? (roninReach.reachable
                      ? `<button class="btn-recruit-ronin-row" data-off-id="${off.id}" style="background:linear-gradient(180deg, #d4af37, #b7950b); color:#111; border:none; padding:3px 10px; border-radius:3px; font-weight:bold; font-size:11.5pt; cursor:pointer; box-shadow:0 1px 3px rgba(0,0,0,0.5);">🤝 登用</button>${farNote}`
                      : `<span style="color:#888; font-size:11.5pt;" title="所在が分からず登用できません">所在不明</span>`)
                    : (isMyClan ? '<span style="color:#2ecc71; font-size:11.5pt;">自軍配下</span>' : '<span style="color:#777; font-size:11.5pt;">他家所属</span>');

                  return `
                    <tr class="officer-table-row" data-off-id="${off.id}" title="クリックで人物列伝を表示" style="background:${rowBg}; border-bottom:1px solid #3d2d20; cursor:pointer; font-size:12pt; transition:background 0.15s;" onmouseover="this.style.background='rgba(215, 175, 100, 0.12)'" onmouseout="this.style.background='${rowBg}'">
                      <td class="off-td-name" style="padding:10px 12px; font-weight:bold; color:#ffffff; white-space:nowrap; font-size:12.5pt; text-decoration:none; border-bottom:none;">
                        ${off.name}
                      </td>
                      <td class="off-td-role" style="padding:10px 12px; text-align:center; white-space:nowrap;">
                        ${roleBadge}
                      </td>
                      <td class="off-td-base" style="padding:10px 12px; text-align:center; white-space:nowrap; font-size:12pt;">
                        ${baseDisplay}
                      </td>
                      <td class="off-td-clan" style="padding:10px 12px; white-space:nowrap;">
                        <span style="background:${isRonin ? 'rgba(127, 140, 141, 0.25)' : (isMyClan ? 'rgba(46, 204, 113, 0.2)' : 'rgba(255, 255, 255, 0.05)')}; color:${isRonin ? '#bdc3c7' : (isMyClan ? '#2ecc71' : '#e0d8c3')}; padding:3px 8px; border-radius:3px; border:1px solid ${isRonin ? '#7f8c8d' : (isMyClan ? '#27ae60' : '#5a4638')}; font-size:12pt;">
                          ${clanAffiliation}
                        </span>
                      </td>
                      <td class="off-td-age" style="padding:10px 12px; text-align:center; color:#ddd; white-space:nowrap; font-size:12pt;">
                        <strong style="color:#ffffff; font-size:12.5pt;">${age}歳</strong>
                        <span style="color:#aaa; font-size:12pt; margin-left:4px;">(${formatHistoricalYear(off.birthYear)}〜${formatHistoricalYear(off.deathYear)})</span>
                      </td>
                      <td class="off-td-mil" style="padding:10px 10px; text-align:center; white-space:nowrap;">
                        <b style="color:#ff6b6b; font-size:12.5pt;">${off.military}</b>
                      </td>
                      <td class="off-td-pol" style="padding:10px 10px; text-align:center; white-space:nowrap;">
                        <b style="color:#5dade2; font-size:12.5pt;">${off.politic}</b>
                      </td>
                      <td class="off-td-int" style="padding:10px 10px; text-align:center; white-space:nowrap;">
                        <b style="color:#a3e4d7; font-size:12.5pt;">${off.intel}</b>
                      </td>
                      <td class="off-td-mobile-card" style="display:none;">
                        <div class="off-mcard-row1">
                          <div class="off-mcard-left">
                            <strong class="off-mcard-name">${off.name}</strong>
                            <span class="off-mcard-age">${age}歳</span>
                          </div>
                          <div class="off-mcard-stats">
                            <span class="stat-mil">武<b>${off.military}</b></span>
                            <span class="stat-pol">内<b>${off.politic}</b></span>
                            <span class="stat-int">智<b>${off.intel}</b></span>
                          </div>
                        </div>
                        <div class="off-mcard-row2">
                          <div class="off-mcard-meta">
                            <span class="off-mcard-role">${roleBadge}</span>
                            <span class="off-mcard-base">🏯${baseDisplay}</span>
                            <span class="off-mcard-clan">${clanAffiliation}</span>
                          </div>
                          ${isRonin && roninReach && roninReach.reachable ? `<div class="off-mcard-action"><button class="btn-recruit-ronin-row" data-off-id="${off.id}" style="background:linear-gradient(180deg, #d4af37, #b7950b); color:#111; border:none; padding:1px 7px; border-radius:3px; font-weight:bold; font-size:8.5pt; cursor:pointer;">登用</button></div>` : ''}
                        </div>
                      </td>
                      <td class="off-td-action" style="padding:10px 8px; text-align:center; white-space:nowrap;">
                        ${recruitBtn}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <!-- フッター -->
          <div class="modal-footer-bar officer-footer-bar" style="padding:12px 20px; border-top:1px solid #443322; background:rgba(0,0,0,0.4); display:flex; justify-content:space-between; align-items:center;">
            <span class="modal-footer-info" style="font-size:12pt; color:#aaa;">表示中: ${list.length}名 (現在年: ${formatHistoricalYear(this.year)}年) 💡行クリックで人物列伝を表示 ｜ 遠国も登用可（遠いほど成功率は低下）。跡継ぎ不在時は確率が上がり、仕官も来ます</span>
            <button id="closeOfficerModalBtnBottom" class="modal-footer-close-btn" style="background:#555; color:#fff; border:none; padding:7px 14px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold;">閉</button>
          </div>
        </div>
      `;

      modal.style.display = 'flex';

      const closeModal = () => { modal.style.display = 'none'; };
      document.getElementById('closeOfficerModalBtn')?.addEventListener('click', closeModal);
      document.getElementById('closeOfficerModalBtnBottom')?.addEventListener('click', closeModal);

      document.getElementById('tabMyOfficers')?.addEventListener('click', () => { currentTab = 'my'; render(); });
      document.getElementById('tabRoninOfficers')?.addEventListener('click', () => { currentTab = 'ronin'; render(); });
      document.getElementById('tabAllOfficers')?.addEventListener('click', () => { currentTab = 'all'; render(); });

      // 浪人の直接登用ボタン
      modal.querySelectorAll('.btn-recruit-ronin-row').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const offId = btn.dataset.offId;
          this.recruitRonin(offId, () => {
            render();
          });
        });
      });

      // ヘッダークリックソート
      modal.querySelectorAll('.sortable-off-th').forEach(th => {
        th.addEventListener('click', () => {
          const key = th.dataset.key;
          if (sortKey === key) {
            sortOrder = (sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            sortKey = key;
            sortOrder = (key === 'name' || key === 'clan' || key === 'base' ? 'asc' : 'desc');
          }
          render();
        });
      });

      // スマホ用ソートボタンクリック
      modal.querySelectorAll('.officer-mobile-sort-bar .mobile-sort-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.key;
          if (sortKey === key) {
            sortOrder = (sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            sortKey = key;
            sortOrder = (key === 'name' || key === 'clan' || key === 'base' ? 'asc' : 'desc');
          }
          render();
        });
      });

      // 行クリックで武将詳細・列伝モーダル展開
      modal.querySelectorAll('.officer-table-row').forEach(row => {
        row.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          const offId = row.dataset.offId;
          const off = list.find(o => o.id === offId) 
                   || (this.activeOfficers || []).find(o => o.id === offId)
                   || (window.OFFICERS_MASTER || []).find(o => o.id === offId);
          if (off) {
            this.showOfficerDetailModal(off);
          }
        });
      });

      const searchInput = document.getElementById('inputOfficerSearch');
      if (searchInput) {
        const applySearch = (value) => {
          searchQuery = value;
          render();
          const newInp = document.getElementById('inputOfficerSearch');
          if (newInp) {
            newInp.focus();
            newInp.selectionStart = newInp.selectionEnd = newInp.value.length;
          }
        };
        searchInput.addEventListener('input', (e) => {
          if (e.isComposing || e.inputType === 'insertCompositionText') return;
          applySearch(e.target.value);
        });
        searchInput.addEventListener('compositionend', (e) => {
          applySearch(e.target.value);
        });
      }
    };

    render();
    this.audio.playHyoshigi();
  },
};
