/**
 * @file js/ui/parts/ListModals.js - UIManager から機能別に分割したメソッド群（3個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */
import { escapeHtml } from '../../core/Html.js?v=h5c9fe2cc8b';
import { formatHistoricalYear } from '../UIManagerShared.js?v=h5c9fe2cc8b';
export const ListModalsMethods = {

  // 領国一覧モーダル（武将一覧と同じ表形式・ソート・検索）,

  openProvinceListModal() {
    this.pauseAutoPlayForScreen?.('領国一覧の表示');
    if (this.isAutoPlay) this.stopAutoPlay('領国一覧表示のため');

    let modal = document.getElementById('provinceListModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'provinceListModal';
      modal.className = 'custom-modal';
      modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); z-index:99999; display:flex; justify-content:center; align-items:center;';
      document.body.appendChild(modal);
    }

    let currentTab = 'my'; // 'my', 'all', or 'blank'
    let sortKey = 'castle';
    let sortOrder = 'asc';
    let searchQuery = '';
    const geoIndex = (row) => this.provinceGeoRank(row.p && row.p.id);
    const kokuLabel = (typeof getEraFlavor === 'function' ? getEraFlavor(this.year)?.kokudakaLabel : null) || '石高';
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));

    const formatManKoku = (n) => {
      const v = Number(n) || 0;
      const man = v >= 5000 ? (v / 10000) : (v / 10);
      return `${man.toFixed(1)}万石`;
    };

    const render = () => {
      const allProvs = this.provinces || [];
      const myProvs = allProvs.filter(p => p.ownerId === this.playerClanId);
      const blankProvs = allProvs.filter(p => !p.ownerId);
      let source = currentTab === 'my' ? myProvs : (currentTab === 'blank' ? blankProvs : allProvs);

      const castleOf = (p) => (this.currentScenario && this.currentScenario.castles && this.currentScenario.castles[p.id]) || p.castleName || p.castle || '居城';

      let rows = source.map(p => {
        const isBlank = !p.ownerId;
        const isMine = p.ownerId === this.playerClanId;
        const eff = isBlank ? null : this.getEffectiveStats(p.id);
        const castle = castleOf(p);
        const ownerName = isBlank ? '空白地' : (this.getClanFamilyName(p.ownerId) || '無所属');
        let govName = isBlank ? '国人・土豪' : (eff?.name || '城代');
        let roleRank = 0;
        if (!isBlank && eff?.isCapital && eff?.isDaimyo) roleRank = 3;
        else if (!isBlank && eff?.governor) roleRank = 2;
        else if (!isBlank) roleRank = 1;
        const officer = (!isBlank && eff && !eff.isJodai && eff.governor) ? eff.governor : null;
        let military = isBlank ? null : Number(eff?.military ?? 0);
        let politics = isBlank ? null : Number(eff?.politics ?? 0);
        let stratagem = isBlank ? null : Number(eff?.stratagem ?? 0);
        return {
          p,
          isBlank,
          isMine,
          eff,
          castle,
          region: p.region || '諸国',
          ownerName,
          govName,
          roleRank,
          officer,
          military,
          politics,
          stratagem,
          kokudaka: Number(p.kokudaka) || 0,
          troops: Number(p.troops) || 0,
          defense: Number(p.defense) || 0,
          commerce: Number(p.commerce) || 0,
          morale: Number(p.morale) || 0,
          order: Number(p.order !== undefined ? p.order : 85) || 0,
          specialty: p.specialty || ''
        };
      });

      if (searchQuery) {
        const q = searchQuery.trim().toLowerCase();
        rows = rows.filter(r => {
          const policy = r.isBlank ? '' : this.getGovernModeName(r.p.governance);
          const blob = `${r.p.name || ''} ${r.castle} ${r.region} ${r.ownerName} ${r.govName} ${r.specialty} ${policy}`.toLowerCase();
          return blob.includes(q);
        });
      }

      rows.sort((a, b) => {
        let diff = 0;
        if (sortKey === 'name') diff = (a.p.name || '').localeCompare(b.p.name || '', 'ja');
        else if (sortKey === 'castle' || sortKey === 'region') diff = geoIndex(a) - geoIndex(b);

        else if (sortKey === 'owner') diff = a.ownerName.localeCompare(b.ownerName, 'ja');
        else if (sortKey === 'governor') {
          diff = a.roleRank - b.roleRank;
          if (diff === 0) diff = a.govName.localeCompare(b.govName, 'ja');
        } else if (sortKey === 'military') diff = (a.military ?? -1) - (b.military ?? -1);
        else if (sortKey === 'politics') diff = (a.politics ?? -1) - (b.politics ?? -1);
        else if (sortKey === 'stratagem') diff = (a.stratagem ?? -1) - (b.stratagem ?? -1);
        else if (sortKey === 'kokudaka') diff = a.kokudaka - b.kokudaka;
        else if (sortKey === 'troops') diff = a.troops - b.troops;
        else if (sortKey === 'defense') diff = a.defense - b.defense;
        else if (sortKey === 'commerce') diff = a.commerce - b.commerce;
        else if (sortKey === 'morale') diff = a.morale - b.morale;
        else if (sortKey === 'order') diff = a.order - b.order;
        const tie = (a.p.name || '').localeCompare(b.p.name || '', 'ja');
        const primary = sortOrder === 'desc' ? -diff : diff;
        return primary || tie;
      });

      const getSortIcon = (key) => {
        if (sortKey !== key) return '<span style="color:#776655; font-size:11pt; margin-left:4px;">↕</span>';
        return sortOrder === 'asc'
          ? '<span style="color:var(--gold-bright); font-size:12pt; margin-left:4px;">▲</span>'
          : '<span style="color:var(--gold-bright); font-size:12pt; margin-left:4px;">▼</span>';
      };

      const th = (key, label, extra) => `<th class="sortable-prov-th" data-key="${key}" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; font-size:12pt; white-space:nowrap; ${extra || ''}">${label} ${getSortIcon(key)}</th>`;

      const governorCell = (r, roleBadge) => `<td class="prov-td-gov" style="padding:8px 8px; white-space:nowrap;">${roleBadge}<b style="margin-left:6px; color:#fff;">${esc(r.govName)}</b></td>`;

      modal.innerHTML = `
        <div class="custom-modal-content province-modal-content" style="background:#1b140e; border:2px solid var(--gold); border-radius:8px; width:calc(96vw / var(--ui-zoom, 1)); max-width:1560px; height:calc(88vh / var(--ui-zoom, 1)); display:flex; flex-direction:column; box-shadow:0 0 45px rgba(0,0,0,0.95); color:#f5eedc; font-family:'Noto Serif JP',serif;">
          <div class="modal-header-bar" style="padding:12px 22px; border-bottom:1px solid #5a4638; background:linear-gradient(180deg, #2b1d14 0%, #1a110a 100%); display:flex; justify-content:space-between; align-items:center;">
            <div>
              <h3 class="modal-title-text" style="margin:0; font-size:15pt; color:var(--gold-bright);">❖ 領国録・城主と${kokuLabel} ❖</h3>
              <span class="modal-subtitle-text" style="font-size:12pt; color:#ccc;">城主と武勇・内政・智謀、兵力や${kokuLabel}を一覧できます。城主・当主の行をクリックすると、その武将の概要と列伝が開きます。城代や空白地の行は、地図でその領国を選びます。</span>
            </div>
            <button id="closeProvinceModalBtn" style="background:transparent; border:none; color:#ddd; font-size:20pt; cursor:pointer; padding:0 8px;">✕</button>
          </div>

          <div class="modal-control-bar" style="padding:10px 20px; background:rgba(0,0,0,0.35); border-bottom:1px dashed #5a4638; display:flex; flex-wrap:wrap; gap:12px; justify-content:space-between; align-items:center;">
            <div class="modal-tabs-wrap" style="display:flex; gap:8px; flex-wrap:wrap;">
              <button id="tabMyProvinces" style="background:${currentTab === 'my' ? '#922b21' : '#2b1d14'}; color:#fff; border:1px solid ${currentTab === 'my' ? '#c0392b' : '#664422'}; padding:6px 16px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold;">
                我が領国 (${myProvs.length}州)
              </button>
              <button id="tabAllProvinces" style="background:${currentTab === 'all' ? '#922b21' : '#2b1d14'}; color:#fff; border:1px solid ${currentTab === 'all' ? '#c0392b' : '#664422'}; padding:6px 16px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold;">
                天下の領国 (${allProvs.length}州)
              </button>
              <button id="tabBlankProvinces" style="background:${currentTab === 'blank' ? '#7f8c8d' : '#2b1d14'}; color:${currentTab === 'blank' ? '#fff' : '#bdc3c7'}; border:1px solid ${currentTab === 'blank' ? '#bdc3c7' : '#664422'}; padding:6px 16px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold;">
                空白地 (${blankProvs.length}州)
              </button>
              <button id="provListOpenBatchGov" title="自領の城主をまとめて任命" style="background:linear-gradient(180deg, #d4af37, #b7950b); color:#111; border:none; padding:6px 14px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold;">城主一括任命</button>
            </div>
            <div class="modal-search-wrap" style="display:flex; align-items:center; gap:8px;">
              <span class="modal-search-label" style="font-size:12pt; color:#aaa;">検索:</span>
              <input id="inputProvinceSearch" type="text" placeholder="国名・城・城主・領主..." value="${esc(searchQuery)}" style="background:#22160d; color:#fff; border:1px solid #775533; padding:5px 10px; border-radius:4px; font-size:12pt; width:210px;">
            </div>
          </div>

          <!-- スマホ用ソートバー (国名、拠点、城主、武勇、内政、智謀、兵力、石高) -->
          <div class="modal-mobile-sort-bar province-mobile-sort-bar">
            <span class="mobile-sort-label">並換:</span>
            <button class="mobile-sort-btn ${sortKey === 'name' ? 'active' : ''}" data-key="name">国名${sortKey === 'name' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'castle' ? 'active' : ''}" data-key="castle">拠点${sortKey === 'castle' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'governor' ? 'active' : ''}" data-key="governor">城主${sortKey === 'governor' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'military' ? 'active' : ''}" data-key="military">武勇${sortKey === 'military' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'politics' ? 'active' : ''}" data-key="politics">内政${sortKey === 'politics' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'stratagem' ? 'active' : ''}" data-key="stratagem">智謀${sortKey === 'stratagem' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'troops' ? 'active' : ''}" data-key="troops">兵力${sortKey === 'troops' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'kokudaka' ? 'active' : ''}" data-key="kokudaka">${kokuLabel}${sortKey === 'kokudaka' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
          </div>

          <div id="provinceListScroll" class="modal-table-scroll province-table-scroll" style="flex:1; overflow:auto; padding:0 12px 0 20px;">
            <table class="province-list-table" style="width:max-content; min-width:100%; border-collapse:collapse; text-align:left; font-size:12pt;">
              <thead>
                <tr style="position:sticky; top:0; background:#261a12; border-bottom:2px solid #775533; z-index:10; box-shadow:0 2px 4px rgba(0,0,0,0.5);">
                  ${th('name', '国名', '')}
                  ${th('castle', '城', 'min-width:14em;')}
                  ${th('region', '地方', 'text-align:center;')}
                  ${th('owner', '領主', '')}
                  ${th('governor', '城主', 'min-width:11em;')}
                  ${th('military', '武勇', 'text-align:center;')}
                  ${th('politics', '内政', 'text-align:center;')}
                  ${th('stratagem', '智謀', 'text-align:center;')}
                  ${th('troops', '兵力', 'text-align:right;')}
                  ${th('defense', '防御', 'text-align:center;')}
                  ${th('morale', '士気', 'text-align:center;')}
                  ${th('kokudaka', kokuLabel, 'text-align:right;')}
                  ${th('commerce', '商業', 'text-align:right;')}
                  ${th('order', '治安度', 'text-align:center;')}
                </tr>
              </thead>
              <tbody>
                ${rows.length === 0 ? `
                  <tr>
                    <td colspan="14" style="text-align:center; padding:30px; color:#888; font-size:12pt;">該当する領国は見つかりませんでした。</td>
                  </tr>
                ` : rows.map((r, idx) => {
                  const eff = r.eff;
                  let roleBadge = '';
                  if (r.isBlank) {
                    roleBadge = '<span style="background:#7f8c8d; color:#fff; padding:2px 8px; border-radius:3px; font-size:12pt;">空白</span>';
                  } else if (eff && eff.isCapital && eff.isDaimyo) {
                    roleBadge = '<span style="background:#b7950b; color:#fff; padding:2px 8px; border-radius:3px; font-size:12pt; font-weight:bold;">👑 本拠</span>';
                  } else if (eff && eff.governor) {
                    roleBadge = '<span style="background:#27ae60; color:#fff; padding:2px 8px; border-radius:3px; font-size:12pt; font-weight:bold;">🏯 城主</span>';
                  } else {
                    const rawBadge = String(eff?.vacantBadge || '城代');
                    const badgeText = rawBadge.startsWith('城代統治') ? '城代統治' : rawBadge;
                    const badge = esc(badgeText);
                    roleBadge = `<span style="background:#d35400; color:#fff; padding:2px 8px; border-radius:3px; font-size:12pt; font-weight:bold;">${badge}</span>`;
                  }
                  const statCell = (value, color, mark = '', cls = '') => value == null
                    ? `<td class="${cls}" style="padding:10px 8px; text-align:center; white-space:nowrap; color:#777;">—</td>`
                    : `<td class="${cls}" style="padding:10px 8px; text-align:center; white-space:nowrap;"><b style="color:${color}; font-size:12.5pt;">${value}</b>${mark}</td>`;
                  const isSelected = r.p.id === this.selectedProvId;
                  const rowBg = isSelected
                    ? 'rgba(215, 175, 100, 0.22)'
                    : (r.isMine && eff && eff.isCapital
                      ? 'rgba(183, 149, 11, 0.12)'
                      : (r.isBlank
                        ? 'rgba(127, 140, 141, 0.08)'
                        : (idx % 2 === 0 ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.18)')));
                  const ownerStyle = r.isBlank
                    ? 'background:rgba(127,140,141,0.25); color:#bdc3c7; border:1px solid #7f8c8d;'
                    : (r.isMine
                      ? 'background:rgba(46,204,113,0.2); color:#2ecc71; border:1px solid #27ae60;'
                      : 'background:rgba(255,255,255,0.05); color:#e0d8c3; border:1px solid #5a4638;');
                  const rowTitle = r.officer ? 'クリックで武将の概要と列伝を表示' : 'クリックで地図上の領国を選択';
                  return `
                    <tr class="province-table-row" role="button" tabindex="0" data-prov-id="${esc(r.p.id)}" data-off-id="${esc(r.officer ? r.officer.id : '')}" title="${rowTitle}" style="background:${rowBg}; border-bottom:1px solid #3d2d20; cursor:pointer; font-size:12pt;" onmouseover="this.style.background='rgba(215, 175, 100, 0.12)'" onmouseout="this.style.background='${rowBg}'">
                      <td class="prov-td-name" style="padding:10px 8px; font-weight:bold; color:#fff; white-space:nowrap; font-size:12.5pt;">
                        ${esc(r.p.name)} <span class="prov-mobile-castle-name" style="font-size:10pt; color:#ddd; font-weight:normal; margin-left:4px;">🏯${esc(r.castle)}</span>
                      </td>
                      <td class="prov-td-castle" style="padding:10px 8px; color:#f5eedc; white-space:nowrap; min-width:14em;" title="${esc(r.specialty)}">${esc(r.castle)}</td>
                      <td class="prov-td-region" style="padding:10px 8px; text-align:center; white-space:nowrap; color:#ccc;">${esc(r.region)}</td>
                      <td class="prov-td-owner" style="padding:10px 10px; white-space:nowrap;">
                        <span style="${ownerStyle} padding:3px 8px; border-radius:3px; font-size:12pt;">${esc(r.ownerName)}</span>
                      </td>
                      <td class="prov-td-mobile-card" style="display:none;">
                        <!-- 1行目: 国名・城名 (左) ＆ 所属大名家 (右) -->
                        <div class="prov-mcard-row1">
                          <div class="prov-mcard-left">
                            <strong class="prov-mcard-name">${esc(r.p.name)}</strong>
                            <span class="prov-mcard-castle">🏯${esc(r.castle)}</span>
                          </div>
                          <span class="prov-mcard-owner" style="${ownerStyle}">${esc(r.ownerName)}</span>
                        </div>
                        <!-- 2行目: 城主 (左) ＆ 能力値 (右) -->
                        <div class="prov-mcard-row2">
                          <div class="prov-mcard-gov">
                            <span class="prov-mcard-badge">${roleBadge}</span>
                            <strong class="prov-mcard-govname">${esc(r.govName)}</strong>
                          </div>
                          <div class="prov-mcard-stats">
                            <span class="stat-mil">武<b>${r.military ?? '—'}</b></span>
                            <span class="stat-pol">内<b>${r.politics ?? '—'}</b></span>
                            <span class="stat-strat">智<b>${r.stratagem ?? '—'}</b></span>
                          </div>
                        </div>
                        <!-- 3行目: 軍事・経済データ (横並び) -->
                        <div class="prov-mcard-row3">
                          <div class="prov-mcard-mil-data">
                            <span class="mdata-item">兵 <b>${r.troops.toLocaleString('ja-JP')}</b></span>
                            <span class="mdata-item">防御 <b>${r.defense}</b></span>
                            <span class="mdata-item">士気 <b>${r.morale}</b></span>
                          </div>
                          <div class="prov-mcard-eco-data">
                            <span class="mdata-item">石高 <b>${formatManKoku(r.kokudaka)}</b></span>
                            <span class="mdata-item">商 <b>${r.commerce.toLocaleString('ja-JP')}</b></span>
                            <span class="mdata-item">治 <b>${r.order}%</b></span>
                          </div>
                        </div>
                      </td>
                      ${governorCell(r, roleBadge)}
                      ${statCell(r.military, '#ff6b6b', this.lordAideMark(r.eff, 'military'), 'prov-td-mil')}
                      ${statCell(r.politics, '#5dade2', this.lordAideMark(r.eff, 'politics'), 'prov-td-pol')}
                      ${statCell(r.stratagem, '#a3e4d7', this.lordAideMark(r.eff, 'stratagem'), 'prov-td-strat')}
                      <td class="prov-td-troops" style="padding:10px 10px; text-align:right; white-space:nowrap;">${r.troops.toLocaleString('ja-JP')}<span style="color:#aaa; font-size:11pt;"> 人</span></td>
                      <td class="prov-td-defense" style="padding:10px 8px; text-align:center; white-space:nowrap;">${r.defense}</td>
                      <td class="prov-td-morale" style="padding:10px 8px; text-align:center; white-space:nowrap;">${r.morale}</td>
                      <td class="prov-td-kokudaka" style="padding:10px 10px; text-align:right; white-space:nowrap;"><b style="color:#ffd700; font-size:12.5pt;">${formatManKoku(r.kokudaka)}</b></td>
                      <td class="prov-td-commerce" style="padding:10px 10px; text-align:right; white-space:nowrap;">${r.commerce.toLocaleString('ja-JP')}<span style="color:#aaa; font-size:11pt;"> 貫</span></td>
                      <td class="prov-td-order" style="padding:10px 8px; text-align:center; white-space:nowrap;">${r.order}%</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <div class="modal-footer-bar province-footer-bar" style="padding:12px 20px; border-top:1px solid #443322; background:rgba(0,0,0,0.4); display:flex; justify-content:space-between; align-items:center; gap:12px;">
            <span class="modal-footer-info" style="font-size:12pt; color:#aaa;">表示中: ${rows.length}州 (現在年: ${formatHistoricalYear(this.year)}年) ｜ 城主・当主の行は列伝 ｜ 城代・空白地の行は地図を選択</span>
            <button id="closeProvinceModalBtnBottom" class="modal-footer-close-btn" style="background:#555; color:#fff; border:none; padding:7px 14px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold; white-space:nowrap;">閉</button>
          </div>
        </div>
      `;

      modal.style.display = 'flex';

      const closeModal = () => { modal.style.display = 'none'; };
      document.getElementById('closeProvinceModalBtn')?.addEventListener('click', closeModal);
      document.getElementById('closeProvinceModalBtnBottom')?.addEventListener('click', closeModal);

      document.getElementById('tabMyProvinces')?.addEventListener('click', () => { currentTab = 'my'; render(); });
      document.getElementById('tabAllProvinces')?.addEventListener('click', () => { currentTab = 'all'; render(); });
      document.getElementById('tabBlankProvinces')?.addEventListener('click', () => { currentTab = 'blank'; render(); });
      document.getElementById('provListOpenBatchGov')?.addEventListener('click', () => this.openBatchGovernorModal());

      modal.querySelectorAll('.sortable-prov-th').forEach(el => {
        el.addEventListener('click', () => {
          const key = el.dataset.key;
          if (sortKey === key) {
            sortOrder = (sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            sortKey = key;
            sortOrder = (key === 'name' || key === 'castle' || key === 'region' || key === 'owner') ? 'asc' : 'desc';
          }
          render();
        });
      });

      // スマホ用ソートボタンクリック
      modal.querySelectorAll('.province-mobile-sort-bar .mobile-sort-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.key;
          if (sortKey === key) {
            sortOrder = (sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            sortKey = key;
            sortOrder = (key === 'name' || key === 'castle' || key === 'region' || key === 'owner') ? 'asc' : 'desc';
          }
          render();
        });
      });

      modal.querySelectorAll('.province-table-row').forEach(row => {
        row.addEventListener('click', () => {
          const offId = row.dataset.offId;
          if (offId) {
            const off = (this.activeOfficers || []).find(o => o.id === offId)
              || (this.officers || []).find(o => o.id === offId)
              || (window.OFFICERS_MASTER || []).find(o => o.id === offId);
            if (off) {
              this.showOfficerDetailModal(off);
              return;
            }
          }
          const provId = row.dataset.provId;
          if (!provId) return;
          closeModal();
          this.selectProvince(provId, { fromUser: true });
        });
      });

      const searchInput = document.getElementById('inputProvinceSearch');
      if (searchInput) {
        const applySearch = (value) => {
          searchQuery = value;
          render();
          const newInp = document.getElementById('inputProvinceSearch');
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

  // ============================================================================
  // 勢力一覧 ＆ 外交・同盟関係モーダル（表形式・ソート対応・同盟締結＆破棄対応）
  // ============================================================================,

  openFactionListModal() {
    this.pauseAutoPlayForScreen?.('勢力一覧の表示');
    let modal = document.getElementById('factionListModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'factionListModal';
      modal.className = 'custom-modal';
      modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); z-index:99999; display:flex; justify-content:center; align-items:center;';
      document.body.appendChild(modal);
    }

    let sortKey = 'provCount'; // 'clan', 'leader', 'base', 'provCount', 'totalRice', 'totalTroops', 'officerCount', 'diplomacy'
    let sortOrder = 'desc'; // 'asc' or 'desc'
    let searchQuery = '';

    const render = () => {
      // 地図上に存在する全大名勢力ID（領国を持つ大名）
      const activeClanIds = [...new Set((this.provinces || []).map(p => p.ownerId).filter(Boolean))];

      // 各大名家の統計情報を集計
      let factions = activeClanIds.map(clanId => {
        const clanName = this.getClanFamilyName(clanId);
        const daimyoName = this.getDaimyoLeaderName(clanId);
        const provs = (this.provinces || []).filter(p => p.ownerId === clanId);
        const provCount = provs.length;
        const totalRice = provs.reduce((sum, p) => sum + (Number(p.rice) || 0), 0);
        const totalTroops = provs.reduce((sum, p) => sum + (Number(p.troops) || 0), 0);
        const officers = (this.activeOfficers || this.officers || []).filter(o => o.clanId === clanId && !o.isDead);
        const officerCount = officers.length;

        // 本拠地城
        const capId = (window.CLAN_CAPITAL_PROVINCES && window.CLAN_CAPITAL_PROVINCES[clanId]);
        const capProv = capId ? this.provinces.find(p => p.id === capId && p.ownerId === clanId) : null;
        const mainProv = capProv || provs[0];
        const capitalDisplay = mainProv ? `${mainProv.name} (${mainProv.castleName || mainProv.castle || '居城'})` : '-';

        // 同盟国一覧
        const allies = this.getAllies(clanId);

        // プレイヤーとの関係
        const isPlayer = (clanId === this.playerClanId);
        const isAlliedWithPlayer = this.isAllied(this.playerClanId, clanId);

        return {
          clanId,
          clanName,
          daimyoName,
          provinces: provs,
          provCount,
          totalRice,
          totalTroops,
          officerCount,
          capitalDisplay,
          mainProvId: mainProv ? mainProv.id : null,
          allies,
          isPlayer,
          isAlliedWithPlayer
        };
      });

      // 検索フィルター
      if (searchQuery) {
        const q = searchQuery.trim().toLowerCase();
        factions = factions.filter(f => 
          f.clanName.toLowerCase().includes(q) ||
          f.daimyoName.toLowerCase().includes(q) ||
          f.capitalDisplay.toLowerCase().includes(q) ||
          f.allies.some(aId => `${this.getClanFamilyName(aId)} ${this.getDaimyoLeaderName(aId)}`.toLowerCase().includes(q))
        );
      }

      // ソート処理
      factions.sort((a, b) => {
        let diff = 0;
        if (sortKey === 'clan') {
          diff = a.clanName.localeCompare(b.clanName, 'ja');
        } else if (sortKey === 'leader') {
          diff = a.daimyoName.localeCompare(b.daimyoName, 'ja');
        } else if (sortKey === 'base') {
          diff = this.provinceGeoRank(a.mainProvId) - this.provinceGeoRank(b.mainProvId);
        } else if (sortKey === 'provCount') {
          diff = a.provCount - b.provCount;
        } else if (sortKey === 'totalRice') {
          diff = a.totalRice - b.totalRice;
        } else if (sortKey === 'totalTroops') {
          diff = a.totalTroops - b.totalTroops;
        } else if (sortKey === 'officerCount') {
          diff = a.officerCount - b.officerCount;
        } else if (sortKey === 'allies') {
          const aCount = (a.allies && a.allies.length) || 0;
          const bCount = (b.allies && b.allies.length) || 0;
          diff = aCount - bCount;
        } else if (sortKey === 'diplomacy') {
          const getDipScore = (f) => f.isPlayer ? 3 : (f.isAlliedWithPlayer ? 2 : 1);
          diff = getDipScore(a) - getDipScore(b);
        }
        return sortOrder === 'desc' ? -diff : diff;
      });

      const getSortIcon = (key) => {
        if (sortKey !== key) return '<span style="color:#776655; font-size:11pt; margin-left:4px;">↕</span>';
        return sortOrder === 'asc' 
          ? '<span style="color:var(--gold-bright); font-size:12pt; margin-left:4px;">▲</span>' 
          : '<span style="color:var(--gold-bright); font-size:12pt; margin-left:4px;">▼</span>';
      };

      const myAllies = this.getAllies(this.playerClanId);
      const myDaimyoName = this.playerDaimyo?.name || this.getDaimyoLeaderName(this.playerClanId);
      const myClanName = this.getClanFamilyName(this.playerClanId);

      modal.innerHTML = `
        <div class="custom-modal-content faction-modal-content" style="background:#1b140e; border:2px solid var(--gold); border-radius:8px; width:calc(95vw / var(--ui-zoom, 1)); max-width:1580px; height:calc(88vh / var(--ui-zoom, 1)); display:flex; flex-direction:column; box-shadow:0 0 45px rgba(0,0,0,0.95); color:#f5eedc; font-family:'Noto Serif JP',serif;">
          <!-- ヘッダー -->
          <div class="modal-header-bar" style="padding:12px 22px; border-bottom:1px solid #5a4638; background:linear-gradient(180deg, #2b1d14 0%, #1a110a 100%); display:flex; justify-content:space-between; align-items:center;">
            <div>
              <h3 class="modal-title-text" style="margin:0; font-size:15pt; color:var(--gold-bright);">❖ 天下大名勢力録・外交指南 ❖</h3>
              <span class="modal-subtitle-text" style="font-size:12pt; color:#ccc;">天下諸大名の支配領国、総石高、総兵力、武将数および外交同盟関係を閲覧できます。他大名との同盟締結・破棄が可能です。</span>
            </div>
            <button id="closeFactionModalBtn" style="background:transparent; border:none; color:#ddd; font-size:20pt; cursor:pointer; padding:0 8px;">✕</button>
          </div>

          <!-- コントロールバー（自軍状況、検索） -->
          <div class="modal-control-bar" style="padding:10px 20px; background:rgba(0,0,0,0.35); border-bottom:1px dashed #5a4638; display:flex; flex-wrap:wrap; gap:12px; justify-content:space-between; align-items:center;">
            <div class="faction-my-info-bar" style="display:flex; flex-wrap:wrap; align-items:center; gap:12px; font-size:12pt;">
              <span class="fac-info-item" style="background:rgba(212,175,55,0.15); border:1px solid var(--gold); padding:4px 12px; border-radius:4px;">
                👑 貴家: <strong style="color:var(--gold-bright);">${myClanName}</strong> (${myDaimyoName}公)
              </span>
              <span class="fac-info-item" style="background:rgba(0,0,0,0.4); border:1px solid #555; padding:4px 10px; border-radius:4px;">
                ⚡ 行動力: <strong style="color:#5dade2;">${this.ap} AP</strong>
              </span>
              <span class="fac-info-item" style="background:rgba(0,0,0,0.4); border:1px solid #555; padding:4px 10px; border-radius:4px;">
                💰 軍資金: <strong style="color:#ffd700;">${(Number(this.gold) || 0).toLocaleString()} 両</strong>
              </span>
              <span class="fac-info-item" style="background:rgba(46,204,113,0.15); border:1px solid #27ae60; padding:4px 10px; border-radius:4px;">
                🤝 同盟国: <strong style="color:#2ecc71;">${myAllies.length} 家</strong>
              </span>
            </div>

            <div class="modal-search-wrap" style="display:flex; align-items:center; gap:8px;">
              <span class="modal-search-label" style="font-size:12pt; color:#aaa;">勢力検索:</span>
              <input id="inputFactionSearch" type="text" placeholder="大名家・当主・本拠..." value="${escapeHtml(searchQuery)}" style="background:#22160d; color:#fff; border:1px solid #775533; padding:5px 10px; border-radius:4px; font-size:12pt; width:200px;">
            </div>
          </div>

          <!-- スマホ用ソートバー (本拠、領国数、石高、兵力、武将) -->
          <div class="modal-mobile-sort-bar faction-mobile-sort-bar">
            <span class="mobile-sort-label">並換:</span>
            <button class="mobile-sort-btn ${sortKey === 'base' ? 'active' : ''}" data-key="base">本拠${sortKey === 'base' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'provCount' ? 'active' : ''}" data-key="provCount">支配州数${sortKey === 'provCount' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'totalRice' ? 'active' : ''}" data-key="totalRice">石高${sortKey === 'totalRice' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'totalTroops' ? 'active' : ''}" data-key="totalTroops">兵力${sortKey === 'totalTroops' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'officerCount' ? 'active' : ''}" data-key="officerCount">武将${sortKey === 'officerCount' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
          </div>

          <!-- 勢力テーブル一覧 -->
          <div class="modal-table-scroll faction-table-scroll" style="flex:1; overflow-y:auto; padding:0 20px;">
            <table class="faction-list-table" style="width:100%; border-collapse:collapse; text-align:left; font-size:12pt;">
              <thead>
                <tr style="position:sticky; top:0; background:#261a12; border-bottom:2px solid #775533; z-index:10; box-shadow:0 2px 4px rgba(0,0,0,0.5);">
                  <th class="sortable-fac-th fac-th-clan" data-key="clan" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:260px; min-width:260px; white-space:nowrap; font-size:12pt;">大名家 ${getSortIcon('clan')}</th>
                  <th class="sortable-fac-th fac-th-leader" data-key="leader" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:130px; font-size:12pt;">当主 ${getSortIcon('leader')}</th>
                  <th class="sortable-fac-th fac-th-base" data-key="base" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:360px; min-width:360px; white-space:nowrap; font-size:12pt;">本拠地 (居城) ${getSortIcon('base')}</th>
                  <th class="sortable-fac-th fac-th-provs" data-key="provCount" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:120px; text-align:center; font-size:12pt;">支配州数 ${getSortIcon('provCount')}</th>
                  <th class="sortable-fac-th fac-th-rice" data-key="totalRice" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:150px; text-align:right; font-size:12pt;">総石高 ${getSortIcon('totalRice')}</th>
                  <th class="sortable-fac-th fac-th-troops" data-key="totalTroops" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:110px; text-align:right; font-size:12pt;">総兵力 ${getSortIcon('totalTroops')}</th>
                  <th class="sortable-fac-th fac-th-officers" data-key="officerCount" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:120px; text-align:center; font-size:12pt;">武将数 ${getSortIcon('officerCount')}</th>
                  <th class="sortable-fac-th fac-th-allies" data-key="allies" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:200px; font-size:12pt;">同盟国 ${getSortIcon('allies')}</th>
                  <th class="sortable-fac-th fac-th-action" data-key="diplomacy" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:170px; text-align:center; font-size:12pt;">外交・同盟 ${getSortIcon('diplomacy')}</th>
                </tr>
              </thead>
              <tbody>
                ${factions.length === 0 ? `
                  <tr>
                    <td colspan="9" style="text-align:center; padding:30px; color:#888; font-size:12pt;">該当する勢力は見つかりませんでした。</td>
                  </tr>
                ` : ''}
                ${factions.map(f => {
                  const provNames = f.provinces.map(p => p.name).join('、');
                  const isPlayer = f.isPlayer;
                  const isAllied = f.isAlliedWithPlayer;

                  let rowBg = 'transparent';
                  let borderLeft = 'none';
                  if (isPlayer) {
                    rowBg = 'rgba(212,175,55,0.12)';
                    borderLeft = '4px solid var(--gold)';
                  } else if (isAllied) {
                    rowBg = 'rgba(46,204,113,0.08)';
                    borderLeft = '4px solid #2ecc71';
                  }

                  // 同盟国タグ一覧（同盟国が多すぎると行の高さが長くなってしまうので、2家以上は「何々家他何家」ボタンにしてクリックで全体表示）
                  let alliesTagsHtml = '<span style="color:#777;">なし</span>';
                  const alliesCount = (f.allies && f.allies.length) || 0;

                  if (alliesCount === 1) {
                    const aId = f.allies[0];
                    const aName = this.getClanFamilyName(aId);
                    const isMy = (aId === this.playerClanId);
                    const left = this.getAllianceRemainingSeasons(f.clanId, aId);
                    const remain = left >= 0 ? ` 残${left}季` : '';
                    alliesTagsHtml = `
                      <button class="btn-open-faction-allies" data-clan-id="${f.clanId}" style="display:inline-block; padding:2px 7px; border-radius:3px; font-size:11pt; background:${isMy ? 'rgba(212,175,55,0.25)' : 'rgba(46,204,113,0.2)'}; border:1px solid ${isMy ? 'var(--gold)' : '#27ae60'}; color:${isMy ? 'var(--gold-bright)' : '#2ecc71'}; font-weight:${isMy ? 'bold' : 'normal'}; cursor:pointer; white-space:nowrap; transition:0.15s;" onmouseover="this.style.opacity='0.85'" onmouseout="this.style.opacity='1'" title="クリックで同盟諸国の詳細一覧を表示">🤝 ${aName}${remain}</button>
                    `;
                  } else if (alliesCount >= 2) {
                    // 貴家が含まれる場合は貴家を優先して代表表示、なければ先頭大名家
                    const leadId = f.allies.includes(this.playerClanId) ? this.playerClanId : f.allies[0];
                    const leadName = (leadId === this.playerClanId) ? '貴家' : this.getClanFamilyName(leadId);
                    const isLeadMy = (leadId === this.playerClanId);
                    const left = this.getAllianceRemainingSeasons(f.clanId, leadId);
                    const remain = left >= 0 ? ` 残${left}季` : '';
                    const otherCount = alliesCount - 1;

                    alliesTagsHtml = `
                      <div class="fac-allies-compact-wrap" style="display:inline-flex; align-items:center; gap:4px; max-width:100%; white-space:nowrap;">
                        <button class="btn-open-faction-allies" data-clan-id="${f.clanId}" style="display:inline-block; padding:2px 7px; border-radius:3px; font-size:11pt; background:${isLeadMy ? 'rgba(212,175,55,0.25)' : 'rgba(46,204,113,0.2)'}; border:1px solid ${isLeadMy ? 'var(--gold)' : '#27ae60'}; color:${isLeadMy ? 'var(--gold-bright)' : '#2ecc71'}; font-weight:${isLeadMy ? 'bold' : 'normal'}; cursor:pointer; white-space:nowrap; transition:0.15s;" onmouseover="this.style.opacity='0.85'" onmouseout="this.style.opacity='1'" title="筆頭同盟国 (${leadName}) - クリックで全同盟国一覧を表示">🤝 ${leadName}${remain}</button>
                        <button class="btn-open-faction-allies btn-allies-more-pill" data-clan-id="${f.clanId}" style="display:inline-flex; align-items:center; padding:2px 7px; border-radius:3px; font-size:10.5pt; background:rgba(46,204,113,0.18); border:1px solid #27ae60; color:#2ecc71; cursor:pointer; font-weight:bold; white-space:nowrap; transition:0.15s; line-height:1.3;" onmouseover="this.style.background='rgba(46,204,113,0.38)'; this.style.borderColor='#2ecc71';" onmouseout="this.style.background='rgba(46,204,113,0.18)'; this.style.borderColor='#27ae60';" title="他${otherCount}家 (全${alliesCount}家) - クリックで全同盟国一覧を表示">他${otherCount}家 ▾</button>
                      </div>
                    `;
                  }
                  // 家中分裂の停戦タグ（2026-10-11 cf）
                  const truceTagsHtml = this.breakawayTruceTags ? this.breakawayTruceTags(f.clanId) : '';
                  if (truceTagsHtml) alliesTagsHtml = ((f.allies && f.allies.length > 0) ? (alliesTagsHtml + ' ' + truceTagsHtml) : truceTagsHtml);

                  // 外交行動ボタン
                  let actionHtml = '';
                  if (isPlayer) {
                    actionHtml = '<span style="background:#b7950b; color:#fff; padding:3px 12px; border-radius:4px; font-weight:bold; font-size:11pt; display:inline-block;">👑 貴家</span>';
                  } else if (isAllied) {
                    actionHtml = `
                      <div style="display:flex; justify-content:center; align-items:center; gap:6px;">
                        <span style="background:#27ae60; color:#fff; padding:3px 8px; border-radius:4px; font-weight:bold; font-size:11pt;"><span class="pict-pc">🤝 </span>盟友</span>
                        <button class="btn-break-alliance-row" data-clan-id="${f.clanId}" style="background:linear-gradient(180deg, #922b21, #7b241c); color:#fff; border:1px solid #c0392b; padding:3px 10px; border-radius:4px; cursor:pointer; font-size:11pt; font-weight:bold; white-space:nowrap; transition:0.2s;" title="同盟を破棄し敵対関係とします (AP 1消費)">敵対</button>
                      </div>
                    `;
                  } else {
                    actionHtml = `
                      <div style="display:flex; justify-content:center; align-items:center; gap:6px;">
                        <span style="background:#555; color:#ddd; padding:3px 8px; border-radius:4px; font-size:11pt;">敵対</span>
                        <button class="btn-form-alliance-row" data-clan-id="${f.clanId}" style="background:linear-gradient(180deg, #27ae60, #1e8449); color:#fff; border:1px solid #2ecc71; padding:3px 10px; border-radius:4px; cursor:pointer; font-size:11pt; font-weight:bold; transition:0.2s;" title="使者を派遣して同盟を結びます (金500両・AP 1消費)">同盟</button>
                      </div>
                    `;
                  }

                  return `
                    <tr class="faction-table-row" style="border-bottom:1px solid #3d2b1f; background:${rowBg}; border-left:${borderLeft}; transition:background 0.2s;" onmouseover="this.style.backgroundColor='rgba(255,255,255,0.06)'" onmouseout="this.style.backgroundColor='${rowBg}'">
                      <td class="fac-td-clan" style="padding:10px 12px; font-weight:bold; color:${isPlayer ? 'var(--gold-bright)' : '#fff'}; white-space:nowrap;">
                        ${isPlayer ? '★ ' : ''}${f.clanName} <span class="fac-mobile-leader-name" style="color:var(--gold-bright); font-size:10.5pt; font-weight:normal; margin-left:4px;">(${f.daimyoName})</span>${(f.allies && f.allies.length > 0) ? ` <button class="fac-mobile-allies-badge btn-open-faction-allies" data-clan-id="${f.clanId}" style="display:none; padding:1px 6px; font-size:9.5pt; background:rgba(46,204,113,0.2); border:1px solid #27ae60; color:#2ecc71; border-radius:3px; cursor:pointer; vertical-align:middle;" title="同盟諸国一覧を表示">🤝${f.allies.length}家</button>` : ''}
                      </td>
                      <td class="fac-td-leader" style="padding:10px 12px; color:var(--gold-bright); font-weight:bold;">
                        ${f.daimyoName}
                      </td>
                      <td class="fac-td-base" style="padding:10px 12px; color:#ddd; white-space:nowrap;">
                        ${f.capitalDisplay}
                      </td>
                      <td class="fac-td-provs" style="padding:10px 10px; text-align:center;" title="支配領国: ${provNames}">
                        <span style="font-weight:bold; color:${f.provCount >= 5 ? '#e74c3c' : (f.provCount >= 3 ? '#e67e22' : '#fff')};">${f.provCount}</span> 州
                      </td>
                      <td class="fac-td-rice" style="padding:10px 10px; text-align:right; color:#2ecc71; font-weight:bold;">
                        ${(f.totalRice / 10).toLocaleString('ja-JP', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} 万石
                      </td>
                      <td class="fac-td-troops" style="padding:10px 10px; text-align:right; color:#f39c12; font-weight:bold;">
                        ${Math.round(f.totalTroops / 1000).toLocaleString()} 千人
                      </td>
                      <td class="fac-td-officers" style="padding:10px 10px; text-align:center; color:#ccc;">
                        ${f.officerCount} 名
                      </td>
                      <td class="fac-td-allies" style="padding:10px 12px;">
                        ${alliesTagsHtml}
                      </td>
                      <td class="fac-td-action" style="padding:10px 12px; text-align:center;">
                        ${actionHtml}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <!-- フッター -->
          <div class="modal-footer-bar faction-footer-bar" style="padding:12px 20px; border-top:1px solid #443322; background:rgba(0,0,0,0.4); display:flex; justify-content:space-between; align-items:center;">
            <div class="modal-footer-info" style="font-size:12pt; color:#aaa;">
              現存大名: <strong style="color:#fff;">${factions.length}</strong> 家 ｜ 貴家の同盟国: <strong style="color:#2ecc71;">${myAllies.length}</strong> 家
              <span class="fac-footer-note" style="margin-left:14px; color:#bbb; font-size:11pt;">💡【同盟効果】相互攻撃不可・防衛戦での援軍（二年＝八季で解消。滅亡した大名は一覧から消える。締結: 金500両・AP 1点）</span>
            </div>
            <div>
              <button id="closeFactionModalBtnBottom" class="modal-footer-close-btn" style="background:#555; color:#fff; border:none; padding:7px 22px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold;">閉</button>
            </div>
          </div>
        </div>
      `;

      modal.style.display = 'flex';

      const closeModal = () => { modal.style.display = 'none'; };
      document.getElementById('closeFactionModalBtn')?.addEventListener('click', closeModal);
      document.getElementById('closeFactionModalBtnBottom')?.addEventListener('click', closeModal);

      // 全体の同盟国一覧表示ボタン
      modal.querySelectorAll('.btn-open-faction-allies').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const targetClanId = btn.dataset.clanId;
          this.openFactionAlliesModal(targetClanId);
        });
      });

      // 同盟締結ボタン
      modal.querySelectorAll('.btn-form-alliance-row').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const targetClanId = btn.dataset.clanId;
          this.formAlliance(targetClanId, () => render());
        });
      });

      // 同盟破棄ボタン
      modal.querySelectorAll('.btn-break-alliance-row').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const targetClanId = btn.dataset.clanId;
          this.breakAlliance(targetClanId, () => render());
        });
      });

      // ヘッダークリックソート
      modal.querySelectorAll('.sortable-fac-th').forEach(th => {
        th.addEventListener('click', () => {
          const key = th.dataset.key;
          if (sortKey === key) {
            sortOrder = (sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            sortKey = key;
            sortOrder = (key === 'clan' || key === 'leader' || key === 'base' ? 'asc' : 'desc');
          }
          render();
        });
      });

      // スマホ用ソートボタンクリック
      modal.querySelectorAll('.faction-mobile-sort-bar .mobile-sort-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.key;
          if (sortKey === key) {
            sortOrder = (sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            sortKey = key;
            sortOrder = (key === 'base' ? 'asc' : 'desc');
          }
          render();
        });
      });

      // 検索フィルター入力
      const searchInput = document.getElementById('inputFactionSearch');
      if (searchInput) {
        const applySearch = (value) => {
          searchQuery = value;
          render();
          const newInp = document.getElementById('inputFactionSearch');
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
    this.audio?.playHyoshigi();
  },

  // ============================================================================
  // 勢力の同盟国一覧モーダル（全同盟国・残り期間・領国・兵力等の詳細表示）
  // ============================================================================
  openFactionAlliesModal(clanId) {
    if (!clanId) return;

    let modal = document.getElementById('factionAlliesModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'factionAlliesModal';
      modal.className = 'custom-modal';
      modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.82); z-index:100010; display:flex; justify-content:center; align-items:center; padding:15px; box-sizing:border-box;';
      document.body.appendChild(modal);
    }

    const clanName = this.getClanFamilyName(clanId);
    const daimyoName = this.getDaimyoLeaderName(clanId);
    const allies = this.getAllies(clanId) || [];
    const isPlayerClan = (clanId === this.playerClanId);

    // 同盟国データを収集・整理
    const allyDataList = allies.map(aId => {
      const aName = this.getClanFamilyName(aId);
      const aLeader = this.getDaimyoLeaderName(aId);
      const provs = (this.provinces || []).filter(p => p.ownerId === aId);
      const provCount = provs.length;
      const totalRice = provs.reduce((sum, p) => sum + (Number(p.rice) || 0), 0);
      const totalTroops = provs.reduce((sum, p) => sum + (Number(p.troops) || 0), 0);
      const left = this.getAllianceRemainingSeasons(clanId, aId);
      const isMy = (aId === this.playerClanId);
      const isAlliedWithPlayer = this.isAllied(this.playerClanId, aId);

      return {
        clanId: aId,
        clanName: aName,
        daimyoName: aLeader,
        provCount,
        totalRice,
        totalTroops,
        left,
        isMy,
        isAlliedWithPlayer
      };
    });

    // プレイヤー（貴家）を最優先で先頭に、それ以外は領国数降順
    allyDataList.sort((a, b) => {
      if (a.isMy) return -1;
      if (b.isMy) return 1;
      return b.provCount - a.provCount;
    });

    // 家中分裂の停戦情報（もしあれば）
    let truceInfoHtml = '';
    const truceLeft = this.breakawayTruceLeft ? this.breakawayTruceLeft : null;
    const nowTruceTurn = this.truceTurnIndex ? this.truceTurnIndex() : 0;
    const truces = (this.breakawayTruces || []).filter(t => t && t.until >= nowTruceTurn && (t.parent === clanId || t.child === clanId));
    if (truces.length > 0) {
      const truceItems = truces.map(t => {
        const otherId = (t.parent === clanId ? t.child : t.parent);
        const otherName = this.getClanFamilyName(otherId);
        const leftTurn = truceLeft ? truceLeft.call(this, t.parent, t.child) : Math.max(0, t.until - nowTruceTurn);
        const label = t.parent === clanId ? `${otherName}への攻撃不可` : `本家${otherName}と停戦`;
        return `
          <div style="background:rgba(127,140,141,0.18); border:1px solid #7f8c8d; border-radius:4px; padding:6px 10px; display:flex; justify-content:space-between; align-items:center;">
            <span style="color:#eee; font-size:11pt;">🕊 ${label}</span>
            <span style="color:#f1c40f; font-weight:bold; font-size:11pt;">残 ${leftTurn} 季</span>
          </div>
        `;
      }).join('');

      truceInfoHtml = `
        <div style="margin-top:14px; padding-top:12px; border-top:1px dashed #554433;">
          <div style="font-size:11pt; color:#bbb; margin-bottom:6px; font-weight:bold;">🕊 家中分裂による停戦約定:</div>
          <div style="display:flex; flex-direction:column; gap:5px;">
            ${truceItems}
          </div>
        </div>
      `;
    }

    modal.innerHTML = `
      <div style="background:linear-gradient(180deg, #1f140e 0%, #150d09 100%); border:2px solid var(--gold); border-radius:8px; width:calc(94vw / var(--ui-zoom, 1)); max-width:540px; max-height:calc(86vh / var(--ui-zoom, 1)); display:flex; flex-direction:column; box-shadow:0 10px 45px rgba(0,0,0,0.95); color:#f5eedc; font-family:'Noto Serif JP',serif; animation:modalPopIn 0.18s ease-out; overflow:hidden;">
        <!-- ヘッダー -->
        <div style="background:linear-gradient(90deg, #3d2b1f, #22150e); padding:12px 18px; border-bottom:1px solid var(--gold); display:flex; justify-content:space-between; align-items:center;">
          <div>
            <h3 style="margin:0; font-size:14pt; color:var(--gold-bright); display:flex; align-items:center; gap:6px;">
              <span>🤝</span>
              <span>【${clanName}】同盟諸国録</span>
            </h3>
            <div style="font-size:10.5pt; color:#ccc; margin-top:3px;">
              当主: <strong style="color:#fff;">${daimyoName}</strong> ｜ 同盟国: <strong style="color:#2ecc71;">${allies.length}</strong> 家
            </div>
          </div>
          <button id="closeFactionAlliesModalBtnTop" style="background:transparent; border:none; color:#ddd; font-size:18pt; cursor:pointer; padding:0 6px; line-height:1;" title="閉じる">✕</button>
        </div>

        <!-- 同盟国一覧ボディ -->
        <div style="flex:1; overflow-y:auto; padding:14px 18px;">
          ${allyDataList.length === 0 ? `
            <div style="text-align:center; padding:35px 20px; color:#888; font-size:12pt;">
              現在、同盟を結んでいる勢力はありません。
            </div>
          ` : `
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${allyDataList.map(a => {
                const relationBadge = a.isMy 
                  ? `<span style="background:var(--gold); color:#000; font-size:9.5pt; font-weight:bold; padding:2px 7px; border-radius:3px;">👑 貴家</span>`
                  : (a.isAlliedWithPlayer 
                      ? `<span style="background:#27ae60; color:#fff; font-size:9.5pt; font-weight:bold; padding:2px 7px; border-radius:3px;"><span class="pict-pc">🤝 </span>盟友</span>`
                      : `<span style="background:#443322; color:#bbb; font-size:9.5pt; padding:2px 7px; border-radius:3px;">他家</span>`);

                const remainHtml = a.left >= 0
                  ? `<span style="color:#2ecc71; font-weight:bold; font-size:11.5pt;">残 ${a.left} 季</span><span style="font-size:9.5pt; color:#888; margin-left:4px;">(約${Math.ceil(a.left / (window.SEASONS_PER_YEAR || 5))}年)</span>`
                  : `<span style="color:#2ecc71; font-weight:bold; font-size:11pt;">永続</span>`;

                const borderLeftColor = a.isMy ? 'var(--gold)' : (a.isAlliedWithPlayer ? '#2ecc71' : '#775533');
                const cardBg = a.isMy ? 'rgba(212,175,55,0.1)' : 'rgba(255,255,255,0.03)';

                return `
                  <div style="background:${cardBg}; border:1px solid #443322; border-left:4px solid ${borderLeftColor}; padding:9px 12px; border-radius:4px; display:flex; justify-content:space-between; align-items:center; gap:10px;">
                    <div style="flex:1; min-width:0;">
                      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <strong style="font-size:12pt; color:${a.isMy ? 'var(--gold-bright)' : '#fff'};">${a.clanName}</strong>
                        ${relationBadge}
                      </div>
                      <div style="font-size:10pt; color:#aaa; margin-top:3px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                        <span class="ally-ruler-pc">当主: <span style="color:#ddd;">${a.daimyoName}</span> ｜ </span>支配: <strong style="color:#fff;">${a.provCount}</strong>州 ｜ 兵力: <strong style="color:#f39c12;">${a.totalTroops.toLocaleString()}</strong>人
                      </div>
                    </div>
                    <div style="text-align:right; white-space:nowrap; display:flex; align-items:center; gap:10px;">
                      <div>
                        <div style="font-size:10pt; color:#aaa;">盟約期間</div>
                        <div>${remainHtml}</div>
                      </div>
                      ${!a.isMy ? `
                        <div>
                          ${a.isAlliedWithPlayer ? `
                            <button class="btn-break-alliance-modal" data-clan-id="${a.clanId}" style="background:linear-gradient(180deg, #922b21, #7b241c); color:#fff; border:1px solid #c0392b; padding:4px 10px; border-radius:4px; cursor:pointer; font-size:11pt; font-weight:bold; white-space:nowrap; transition:0.2s; box-shadow:0 2px 4px rgba(0,0,0,0.4);" title="同盟を破棄し敵対関係とします (AP 1消費)">敵対</button>
                          ` : `
                            <span style="background:#555; color:#ddd; padding:3px 8px; border-radius:4px; font-size:10pt; white-space:nowrap;">敵対中</span>
                          `}
                        </div>
                      ` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}

          ${truceInfoHtml}
        </div>

        <!-- フッター -->
        <div style="padding:10px 18px; border-top:1px solid #443322; background:rgba(0,0,0,0.45); display:flex; justify-content:flex-end; align-items:center;">
          <button id="closeFactionAlliesModalBtnBottom" style="background:#555; color:#fff; border:none; padding:6px 20px; border-radius:4px; cursor:pointer; font-size:11pt; font-weight:bold; white-space:nowrap; transition:0.2s;" onmouseover="this.style.background='#666'" onmouseout="this.style.background='#555'">閉じる</button>
        </div>
      </div>
    `;

    modal.style.display = 'flex';

    const closeModal = () => {
      modal.style.display = 'none';
    };

    // 同盟国一覧モーダル内の「敵対」ボタン
    modal.querySelectorAll('.btn-break-alliance-modal').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetClanId = btn.dataset.clanId;
        this.breakAlliance(targetClanId, () => {
          closeModal();
          this.openFactionListModal();
        });
      });
    });

    document.getElementById('closeFactionAlliesModalBtnTop')?.addEventListener('click', closeModal);
    document.getElementById('closeFactionAlliesModalBtnBottom')?.addEventListener('click', closeModal);

    modal.onclick = (e) => {
      if (e.target === modal) closeModal();
    };

    const onKey = (e) => {
      if (e.key === 'Escape') {
        closeModal();
        window.removeEventListener('keydown', onKey);
      }
    };
    window.addEventListener('keydown', onKey);
  },
};
