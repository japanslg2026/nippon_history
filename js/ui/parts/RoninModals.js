/**
 * @file js/ui/parts/RoninModals.js - UIManager から機能別に分割したメソッド群（3個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */
import { escapeHtml } from '../../core/Html.js?v=h73d068795f';
import { formatHistoricalYear } from '../UIManagerShared.js?v=h73d068795f';
export const RoninModalsMethods = {

  // ============================================================================
  // 浪人登用（単体実行処理）
  // ============================================================================
  async recruitRonin(officerId, callback = null) {
    const off = (this.activeOfficers || []).find(o => o.id === officerId && !o.isDead);
    if (!off || off.clanId !== 'ronin') {
      if (window.Swal) {
        Swal.fire({
          icon: 'info',
          title: '登用不可',
          text: '該当の浪人は現在仕官可能な状態ではありません。',
          background: '#1c130d',
          color: '#f5eedc'
        });
      }
      return;
    }

    // 所在国情報（遠国も登用可。遠いほど成功率は下がり、跡継ぎ不在なら上がる）
    const defProvName = off.defaultProv ? this.getProvinceJapaneseName(off.defaultProv) : '諸国';
    const reach = this.calcPlayerRoninRecruitRate(off);
    const isDefProvMine = reach.dist === 0;
    const isNeighbor = reach.dist === 1;
    const age = this.year - (off.birthYear || 1530);
    const rate = reach.rate;
    const reachBadge = isDefProvMine
      ? { bg: 'rgba(46,204,113,0.3)', border: '#27ae60', color: '#2ecc71', text: `🏯 流浪国（自領） (${defProvName})` }
      : isNeighbor
        ? { bg: 'rgba(230,126,34,0.3)', border: '#e67e22', color: '#f5b041', text: `隣国より仕官 (${defProvName})` }
        : { bg: 'rgba(52,152,219,0.28)', border: '#2980b9', color: '#85c1e9', text: `遠国より仕官・可 (${defProvName})` };
    const rateNote = !reach.reachable
      ? ''
      : isDefProvMine
        ? (reach.lacksHeir ? '（流浪国・跡継ぎ不在ボーナス）' : '（流浪国ボーナス）')
        : isNeighbor
          ? (reach.lacksHeir ? '（隣国・跡継ぎ不在で上昇）' : '（隣国のため成功率低下）')
          : (reach.lacksHeir ? '（遠国だが跡継ぎ不在のため成功率上昇）' : '（遠国・登用可。遠いため成功率低下）');

    if (!reach.reachable) {
      if (window.Swal) {
        Swal.fire({
          icon: 'info',
          title: '所在不明のため登用できず',
          html: `<div style="font-size:12pt; color:#f5eedc; line-height:1.7;">${off.name}の流浪先が判らず、使者を送れません。</div>`,
          confirmButtonText: '承知した',
          confirmButtonColor: '#7f8c8d',
          background: '#1c130d',
          color: '#f5eedc'
        });
      }
      return;
    }

    if (this.ap <= 0) {
      this.showOrderResult('⚠ 軍令権不足', '今季の軍令権(AP)が不足しています。「次季へ進む」で回復してください。', '#e67e22');
      return;
    }

    if (this.gold < 40) {
      this.showOrderResult('⚠ 資金不足', `浪人登用には支度金40貫が必要です（現在: ${this.gold}貫）。`, '#e74c3c');
      return;
    }

    // 確認ダイアログ
    let proceed = true;
    if (window.Swal) {
      const confirmRes = await Swal.fire({
        title: `❖ 浪人登用使者の派遣 ❖`,
        html: `
          <div style="text-align:left; font-size:12pt; color:#f5eedc; font-family:'Noto Serif JP',serif; line-height:1.6;">
            <div style="border-bottom:1px solid #5a4638; padding-bottom:8px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center;">
              <div>
                <span style="font-size:16pt; font-weight:bold; color:var(--gold-bright);">${off.name}</span>
                <span style="font-size:11.5pt; color:#ccc; margin-left:6px;">(${age}歳)</span>
              </div>
              <div>
                <span style="background:${reachBadge.bg}; border:1px solid ${reachBadge.border}; color:${reachBadge.color}; padding:2px 8px; border-radius:3px; font-size:11pt;">
                  ${reachBadge.text}
                </span>
              </div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; text-align:center; margin-bottom:12px;">
              <div style="background:rgba(231,76,60,0.2); border:1px solid #c0392b; padding:4px; border-radius:4px;">
                <div style="font-size:10pt; color:#ff7675;">⚔️ 武勇</div>
                <div style="font-size:14pt; font-weight:bold; color:#ff7675;">${off.military}</div>
              </div>
              <div style="background:rgba(52,152,219,0.2); border:1px solid #2980b9; padding:4px; border-radius:4px;">
                <div style="font-size:10pt; color:#74b9ff;">🌾 内政</div>
                <div style="font-size:14pt; font-weight:bold; color:#74b9ff;">${off.politic}</div>
              </div>
              <div style="background:rgba(46,204,113,0.2); border:1px solid #27ae60; padding:4px; border-radius:4px;">
                <div style="font-size:10pt; color:#55efc4;">📜 知略</div>
                <div style="font-size:14pt; font-weight:bold; color:#55efc4;">${off.intel}</div>
              </div>
            </div>
            <div style="background:rgba(0,0,0,0.4); padding:8px 10px; border-radius:4px; margin-bottom:12px; font-size:11.5pt; color:#ddd; line-height:1.5;">
              <strong>【列伝】</strong> ${this.cleanOfficerLore(off.lore) || '天下に名を響かせる士。'}
            </div>
            <div style="background:rgba(212,175,55,0.12); border:1px solid var(--gold); border-radius:4px; padding:8px 10px; font-size:11.5pt;">
              💰 登用費用: <strong>金40貫</strong> ｜ 📜 軍令権: <strong>1消費</strong><br>
              🎯 登用成功見込み: <strong style="color:var(--gold-bright); font-size:13pt;">${rate}%</strong> ${rateNote}
            </div>
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: '🤝 使者を派遣して登用する',
        confirmButtonColor: '#27ae60',
        cancelButtonText: '見送る',
        cancelButtonColor: '#7f8c8d',
        background: '#1c130d',
        color: '#f5eedc'
      });
      proceed = confirmRes.isConfirmed;
    }

    if (!proceed) return;

    // 行動力消費
    this.ap -= 1;
    this.updateStatusHeader();

    const isSuccess = ((globalThis.GameRng ? globalThis.GameRng.random() : Math.random()) * 100) < rate;

    if (isSuccess) {
      this.gold -= 40;
      off.clanId = this.playerClanId;
      off.isDaimyo = false;
      off.assignedProvId = null;

      this.log(`🤝【浪人登用成功】「殿の器量、天下一に候！我が命、貴家に捧げましょう！」${off.name}公が我が軍の配下に加わりました！`, 'important');
      try { this.audio.playGrandFanfare?.(); } catch(e) {}
      this.appointHistoricalHomeGovernors(this.playerClanId);

      if (window.Swal) {
        await Swal.fire({
          icon: 'success',
          title: '登用成功！',
          html: `
            <div style="font-size:13pt; color:#2ecc71; font-weight:bold; margin-bottom:8px; font-family:'Noto Serif JP',serif;">「我が忠義、生涯殿に捧げましょう！」</div>
            <div style="font-size:12pt; color:#f5eedc;">名将・<strong>${off.name}</strong>公が我が軍の配下武将に加わりました！<br>直ちに城主への任命や軍事・内政に登用可能です。</div>
          `,
          confirmButtonText: '大儀であった',
          confirmButtonColor: '#27ae60',
          background: '#1c130d',
          color: '#f5eedc'
        });
      }
    } else {
      // 失敗時は使者手当として金20貫のみ消費
      this.gold -= 20;
      this.log(`🍂【登用不首尾】使者を派遣するも、${off.name}は「今はまだ仕官の時ではない」と仕官を固辞しました（支度金20貫を返還）。`);
      try { this.audio.playHyoshigi?.(); } catch(e) {}

      if (window.Swal) {
        await Swal.fire({
          icon: 'warning',
          title: '登用不首尾……',
          html: `
            <div style="font-size:13pt; color:#e67e22; font-weight:bold; margin-bottom:8px; font-family:'Noto Serif JP',serif;">「今はまだ機が熟さぬ……」</div>
            <div style="font-size:12pt; color:#f5eedc;">${off.name}は仕官を固辞し、立ち去りました。<br>（支度金20貫を返還。次期以降も再登用可能です）</div>
          `,
          confirmButtonText: 'やむを得ぬ',
          confirmButtonColor: '#7f8c8d',
          background: '#1c130d',
          color: '#f5eedc'
        });
      }
    }

    this.updateUI(); // 選択中の国パネルも updateUI 内で再描画
    if (callback) callback();
  },

  // ============================================================================
  // 諸国人材登用・浪人招聘モーダル
  // ============================================================================,

  openRecruitRoninModal(targetRoninId = null) {
    this.pauseAutoPlayForScreen?.('浪人登用画面の表示');
    if (this.isAutoPlay) this.stopAutoPlay('登用画面表示のため');
    if (targetRoninId) {
      this.recruitRonin(targetRoninId);
      return;
    }

    let modal = document.getElementById('recruitRoninModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'recruitRoninModal';
      modal.className = 'custom-modal';
      modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); z-index:99999; display:flex; justify-content:center; align-items:center;';
      document.body.appendChild(modal);
    }

    let currentFilter = 'all'; // 'all' or 'myProv'
    let sortKey = 'military'; // 'military', 'politic', 'intel', 'age', 'name', 'prov'
    let sortOrder = 'desc';
    let searchQuery = '';

    const render = () => {
      const ronins = (this.activeOfficers || []).filter(o => o.clanId === 'ronin' && !o.isDead);
      const myProvIds = this.provinces.filter(p => p.ownerId === this.playerClanId).map(p => p.id);

      let list = ronins.filter(r => {
        if (currentFilter === 'myProv') {
          return r.defaultProv && myProvIds.includes(r.defaultProv);
        }
        return true;
      });

      if (searchQuery) {
        const q = searchQuery.trim().toLowerCase();
        list = list.filter(o => {
          const comment = this.getOfficerComment(o).toLowerCase();
          const defProvName = (o.defaultProv ? this.getProvinceJapaneseName(o.defaultProv) : '').toLowerCase();
          return (o.name && o.name.toLowerCase().includes(q)) || 
                 comment.includes(q) || 
                 defProvName.includes(q);
        });
      }

      // ソート処理
      list.sort((a, b) => {
        let diff = 0;
        if (sortKey === 'military') diff = (a.military || 0) - (b.military || 0);
        else if (sortKey === 'politic') diff = (a.politic || 0) - (b.politic || 0);
        else if (sortKey === 'intel') diff = (a.intel || 0) - (b.intel || 0);
        else if (sortKey === 'age') {
          const ageA = this.year - (a.birthYear || 1530);
          const ageB = this.year - (b.birthYear || 1530);
          diff = ageA - ageB;
        } else if (sortKey === 'name') {
          diff = (a.name || '').localeCompare(b.name || '', 'ja');
        } else if (sortKey === 'prov') {
          const provA = a.defaultProv ? this.getProvinceJapaneseName(a.defaultProv) : '';
          const provB = b.defaultProv ? this.getProvinceJapaneseName(b.defaultProv) : '';
          diff = provA.localeCompare(provB, 'ja');
        }
        return sortOrder === 'desc' ? -diff : diff;
      });

      const myProvCount = ronins.filter(r => r.defaultProv && myProvIds.includes(r.defaultProv)).length;

      const getSortIcon = (key) => {
        if (sortKey !== key) return '<span style="color:#776655; font-size:11pt; margin-left:4px;">↕</span>';
        return sortOrder === 'asc' 
          ? '<span style="color:var(--gold-bright); font-size:12pt; margin-left:4px;">▲</span>' 
          : '<span style="color:var(--gold-bright); font-size:12pt; margin-left:4px;">▼</span>';
      };

      modal.innerHTML = `
        <div style="background:#1b140e; border:2px solid var(--gold); border-radius:8px; width:calc(95vw / var(--ui-zoom, 1)); max-width:1180px; height:calc(88vh / var(--ui-zoom, 1)); display:flex; flex-direction:column; box-shadow:0 0 45px rgba(0,0,0,0.95); color:#f5eedc; font-family:'Noto Serif JP',serif;">
          <!-- ヘッダー -->
          <div style="padding:12px 22px; border-bottom:1px solid #5a4638; background:linear-gradient(180deg, #2b1d14 0%, #1a110a 100%); display:flex; justify-content:space-between; align-items:center;">
            <div>
              <h3 style="margin:0; font-size:15pt; color:var(--gold-bright);">❖ 人材登用・浪人招聘所 ❖</h3>
              <span style="font-size:12pt; color:#ccc;">遠国の浪人も登用できます。遠いほど成功率は下がり、跡継ぎがいないときは上がります（令状: 1 ｜ 支度金: 金40貫）。</span>
            </div>
            <button id="closeRecruitModalBtn" style="background:transparent; border:none; color:#ddd; font-size:20pt; cursor:pointer; padding:0 8px;">✕</button>
          </div>

          <!-- コントロールバー -->
          <div style="padding:10px 20px; background:rgba(0,0,0,0.35); border-bottom:1px dashed #5a4638; display:flex; flex-wrap:wrap; gap:12px; justify-content:space-between; align-items:center;">
            <div style="display:flex; gap:8px;">
              <button id="filterAllRonin" style="background:${currentFilter === 'all' ? '#b7950b' : '#2b1d14'}; color:${currentFilter === 'all' ? '#fff' : '#f1c40f'}; border:1px solid ${currentFilter === 'all' ? '#d4af37' : '#886622'}; padding:6px 16px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold; transition:0.2s;">
                全国の浪人 (${ronins.length}名)
              </button>
              <button id="filterMyProvRonin" style="background:${currentFilter === 'myProv' ? '#27ae60' : '#2b1d14'}; color:${currentFilter === 'myProv' ? '#fff' : '#a9dfbf'}; border:1px solid ${currentFilter === 'myProv' ? '#2ecc71' : '#1e8449'}; padding:6px 16px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold; transition:0.2s;">
                🏯 自領内滞在 (${myProvCount}名) ★成功率上昇
              </button>
            </div>

            <div style="display:flex; align-items:center; gap:8px;">
              <span style="font-size:12pt; color:#aaa;">検索:</span>
              <input id="inputRecruitSearch" type="text" placeholder="武将名・流浪地..." value="${escapeHtml(searchQuery)}" style="background:#22160d; color:#fff; border:1px solid #775533; padding:5px 10px; border-radius:4px; font-size:12pt; width:190px;">
            </div>
          </div>

          <!-- 浪人テーブル一覧 -->
          <div style="flex:1; overflow-y:auto; padding:0 20px;">
            <table style="width:100%; border-collapse:collapse; text-align:left; font-size:12pt;">
              <thead>
                <tr style="position:sticky; top:0; background:#261a12; border-bottom:2px solid #775533; z-index:10; box-shadow:0 2px 4px rgba(0,0,0,0.5);">
                  <th class="sortable-rec-th" data-key="name" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:150px; font-size:12pt;">名前 ${getSortIcon('name')}</th>
                  <th class="sortable-rec-th" data-key="prov" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:140px; text-align:center; font-size:12pt;">滞在国 ${getSortIcon('prov')}</th>
                  <th class="sortable-rec-th" data-key="age" style="padding:11px 12px; color:var(--gold); cursor:pointer; user-select:none; width:130px; text-align:center; font-size:12pt;">年齢 ${getSortIcon('age')}</th>
                  <th class="sortable-rec-th" data-key="military" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:85px; text-align:center; font-size:12pt;">武勇 ${getSortIcon('military')}</th>
                  <th class="sortable-rec-th" data-key="politic" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:85px; text-align:center; font-size:12pt;">内政 ${getSortIcon('politic')}</th>
                  <th class="sortable-rec-th" data-key="intel" style="padding:11px 10px; color:var(--gold); cursor:pointer; user-select:none; width:85px; text-align:center; font-size:12pt;">知略 ${getSortIcon('intel')}</th>
                  <th style="padding:11px 10px; color:var(--gold); width:130px; text-align:center; font-size:12pt;">登用工作</th>
                </tr>
              </thead>
              <tbody>
                ${list.length === 0 ? `
                  <tr>
                    <td colspan="7" style="text-align:center; padding:35px; color:#888; font-size:12pt;">該当する浪人は見つかりませんでした。</td>
                  </tr>
                ` : ''}
                ${list.map((off, idx) => {
                  const reach = this.getRoninServiceReach(off, this.playerClanId);
                  const isMine = reach.dist === 0;
                  const isNeighbor = reach.dist === 1;
                  const defProvName = off.defaultProv ? this.getProvinceJapaneseName(off.defaultProv) : '諸国';
                  const age = this.year - (off.birthYear || 1530);
                  const rowBg = idx % 2 === 0 ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.18)';
                  const stayLabel = isMine ? '(流浪国)' : (isNeighbor ? '(隣国)' : (reach.reachable ? '(遠国・可)' : '(所在不明)'));
                  const stayColor = isMine ? '#2ecc71' : (isNeighbor ? '#f5b041' : '#85c1e9');
                  const stayBorder = isMine ? '#27ae60' : (isNeighbor ? '#e67e22' : '#2980b9');
                  const stayBg = isMine ? 'rgba(46,204,113,0.25)' : (isNeighbor ? 'rgba(230,126,34,0.22)' : 'rgba(52,152,219,0.22)');
                  const farNote = !isMine && !isNeighbor && reach.reachable
                    ? `<div style="font-size:10pt; color:${reach.lacksHeir ? '#f5b041' : '#85c1e9'}; margin-top:2px;">${reach.lacksHeir ? '跡継ぎ不在で上昇' : '登用可'}</div>`
                    : '';
                  const recruitCell = reach.reachable
                    ? `<button class="btn-do-recruit" data-off-id="${off.id}" style="background:linear-gradient(180deg, #d4af37, #b7950b); color:#111; border:none; padding:4px 14px; border-radius:4px; font-weight:bold; font-size:12pt; cursor:pointer; box-shadow:0 1px 4px rgba(0,0,0,0.5);">🤝 登用</button>${farNote}`
                    : `<span style="color:#888; font-size:11.5pt;" title="所在が分からず登用できません">所在不明</span>`;

                  return `
                    <tr class="recruit-table-row" data-off-id="${off.id}" style="background:${rowBg}; border-bottom:1px solid #3d2d20; cursor:pointer; font-size:12pt; transition:background 0.15s;" onmouseover="this.style.background='rgba(215, 175, 100, 0.12)'" onmouseout="this.style.background='${rowBg}'">
                      <td style="padding:10px 12px; font-weight:bold; color:#ffffff; white-space:nowrap; font-size:12.5pt;">
                        ${off.name}
                      </td>
                      <td style="padding:10px 12px; text-align:center; white-space:nowrap;">
                        <span style="background:${stayBg}; color:${stayColor}; border:1px solid ${stayBorder}; padding:2px 8px; border-radius:3px; font-size:11.5pt;">
                          ${defProvName} ${stayLabel}
                        </span>
                      </td>
                      <td style="padding:10px 12px; text-align:center; color:#ddd; white-space:nowrap; font-size:12pt;">
                        <strong style="color:#ffffff; font-size:12.5pt;">${age}歳</strong>
                      </td>
                      <td style="padding:10px 10px; text-align:center; white-space:nowrap;">
                        <b style="color:#ff6b6b; font-size:12.5pt;">${off.military}</b>
                      </td>
                      <td style="padding:10px 10px; text-align:center; white-space:nowrap;">
                        <b style="color:#5dade2; font-size:12.5pt;">${off.politic}</b>
                      </td>
                      <td style="padding:10px 10px; text-align:center; white-space:nowrap;">
                        <b style="color:#a3e4d7; font-size:12.5pt;">${off.intel}</b>
                      </td>
                      <td style="padding:10px 8px; text-align:center; white-space:nowrap;">
                        ${recruitCell}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <!-- フッター -->
          <div style="padding:12px 20px; border-top:1px solid #443322; background:rgba(0,0,0,0.4); display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:12pt; color:#aaa;">表示中: ${list.length}名 ｜ 遠国も登用可 ｜ 流浪国は上昇、隣国・遠国は低下。跡継ぎ不在時は確率が上がり仕官も来ます</span>
            <button id="closeRecruitModalBtnBottom" style="background:#555; color:#fff; border:none; padding:7px 22px; border-radius:4px; cursor:pointer; font-size:12pt; font-weight:bold;">閉じる</button>
          </div>
        </div>
      `;

      modal.style.display = 'flex';

      const closeModal = () => { modal.style.display = 'none'; };
      document.getElementById('closeRecruitModalBtn')?.addEventListener('click', closeModal);
      document.getElementById('closeRecruitModalBtnBottom')?.addEventListener('click', closeModal);

      document.getElementById('filterAllRonin')?.addEventListener('click', () => { currentFilter = 'all'; render(); });
      document.getElementById('filterMyProvRonin')?.addEventListener('click', () => { currentFilter = 'myProv'; render(); });

      // ヘッダークリックソート
      modal.querySelectorAll('.sortable-rec-th').forEach(th => {
        th.addEventListener('click', () => {
          const key = th.dataset.key;
          if (sortKey === key) {
            sortOrder = (sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            sortKey = key;
            sortOrder = (key === 'name' || key === 'prov' ? 'asc' : 'desc');
          }
          render();
        });
      });

      // 行クリックで列伝モーダル
      modal.querySelectorAll('.recruit-table-row').forEach(row => {
        row.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          const offId = row.dataset.offId;
          const off = (this.activeOfficers || []).find(o => o.id === offId);
          if (off) this.showOfficerDetailModal(off);
        });
      });

      // 登用ボタンクリック
      modal.querySelectorAll('.btn-do-recruit').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const offId = btn.dataset.offId;
          this.recruitRonin(offId, () => {
            render();
          });
        });
      });

      const searchInput = document.getElementById('inputRecruitSearch');
      if (searchInput) {
        const applySearch = (value) => {
          searchQuery = value;
          render();
          const newInp = document.getElementById('inputRecruitSearch');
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

  // 氏名から苗字を取る（豊臣・羽柴・長宗我部など複数文字を優先）,

  openProvinceOfficersModal(provId) {
    this.pauseAutoPlayForScreen?.('領国詳細の表示');
    if (this.isAutoPlay) this.stopAutoPlay('武将一覧表示のため');

    const p = (this.provinces || []).find(x => x.id === provId);
    if (!p) return;

    let modal = document.getElementById('provinceOfficersModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'provinceOfficersModal';
      modal.className = 'custom-modal';
      modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.85); z-index:99999; display:flex; justify-content:center; align-items:center;';
      document.body.appendChild(modal);
    }

    let sortKey = 'role'; // 'role', 'name', 'clan', 'age', 'military', 'politic', 'intel', 'comment'
    let sortOrder = 'desc';
    let searchQuery = '';

    const curCastle = (this.currentScenario && this.currentScenario.castles && this.currentScenario.castles[p.id]) || p.castleName || p.castle || '居城';
    const isMine = p.ownerId === this.playerClanId;
    const isBlank = !p.ownerId;
    const ownerName = isBlank ? '空白地 (領主不在)' : this.getClanDisplayName(p.ownerId);

    const closeModal = () => {
      if (modal) {
        modal.style.display = 'none';
        modal.innerHTML = '';
      }
      document.removeEventListener('keydown', handleKeyDown);
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') closeModal();
    };
    document.addEventListener('keydown', handleKeyDown);

    const render = () => {
      const provOfficers = this.getOfficersInProvince(p.id);

      let list = [...provOfficers];

      if (searchQuery) {
        const q = searchQuery.trim().toLowerCase();
        list = list.filter(o => {
          const comment = this.getOfficerComment(o).toLowerCase();
          const clanName = (o.clanId === 'ronin' ? '浪人' : `${this.getClanDisplayName(o.clanId) || ''} ${this.getClanFamilyName(o.clanId) || ''}`).toLowerCase();
          return (o.name && o.name.toLowerCase().includes(q)) || comment.includes(q) || clanName.includes(q);
        });
      }

      // ソート処理
      list.sort((a, b) => {
        let diff = 0;
        if (sortKey === 'role') {
          // 当主(3) > 城主(2) > 配下(1) > 浪人(0)
          const getRoleScore = (off) => {
            if (off.clanId === 'ronin') return 0;
            if (off.isDaimyo) return 3;
            if (off.id === p.governorId) return 2;
            return 1;
          };
          diff = getRoleScore(a) - getRoleScore(b);
          if (diff === 0) diff = (a.military || 0) - (b.military || 0);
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

      modal.style.display = 'flex';
      modal.innerHTML = `
        <div class="custom-modal-content prov-officers-modal-content" style="background:#1b140e; border:2px solid var(--gold); border-radius:8px; width:calc(95vw / var(--ui-zoom, 1)); max-width:1080px; max-height:calc(88vh / var(--ui-zoom, 1)); display:flex; flex-direction:column; box-shadow:0 0 45px rgba(0,0,0,0.95); color:#f5eedc; font-family:'Noto Serif JP',serif;">
          <!-- ヘッダー -->
          <div class="modal-header-bar prov-officers-header-bar" style="padding:12px 20px; border-bottom:1px solid #5a4638; background:linear-gradient(180deg, #2b1d14 0%, #1a110a 100%); display:flex; justify-content:space-between; align-items:center;">
            <div>
              <h3 class="modal-title-text prov-officers-title-text" style="margin:0; font-size:15pt; color:var(--gold-bright);">
                🏯【${p.name}】在国武将一覧
                <span class="prov-officers-castle-tag" style="font-size:12pt; color:#ccc; font-weight:normal; margin-left:8px;">(城郭: ${curCastle})</span>
              </h3>
              <div class="modal-subtitle-text prov-officers-subtitle-text" style="font-size:11.5pt; color:#aaa; margin-top:2px;">
                支配: <strong style="color:${isMine ? 'var(--gold)' : (isBlank ? '#bdc3c7' : '#e0d8c3')}">${ownerName}</strong> 
                ｜ 滞在武将: <strong style="color:var(--gold-bright);">${provOfficers.length} 名</strong>
                <span class="prov-officers-note-pc" style="color:#888; margin-left:8px;">※武将をクリックすると列伝・詳細を確認できます</span>
              </div>
              <div class="prov-officers-mobile-sub" style="display:none;">
                <span class="prov-officers-mobile-owner">支配: <strong style="color:${isMine ? 'var(--gold)' : (isBlank ? '#bdc3c7' : '#e0d8c3')}">${ownerName}</strong></span>
                <span class="prov-officers-mobile-count">滞在: <strong style="color:var(--gold-bright);">${provOfficers.length}名</strong></span>
              </div>
            </div>
            <button id="closeProvOfficersModalBtn" class="modal-close-x-btn" style="background:transparent; border:none; color:#ddd; font-size:20pt; cursor:pointer; padding:0 8px; line-height:1;">✕</button>
          </div>

          <!-- 検索バー ＆ アクション -->
          <div class="modal-control-bar prov-officers-control-bar" style="padding:8px 20px; background:rgba(0,0,0,0.35); border-bottom:1px dashed #5a4638; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <div class="prov-officers-actions">
              ${isMine ? `
                <button id="btnProvOfficersAppoint" class="btn-prov-officers-appoint" style="background:linear-gradient(180deg, #b7950b, #967208); color:#fff; border:1px solid #d4af37; padding:4px 12px; border-radius:3px; cursor:pointer; font-size:11.5pt; font-weight:bold; white-space:nowrap;">
                  🏯 城主を交代・任命
                </button>
              ` : ''}
            </div>
            <div class="modal-search-wrap prov-officers-search-wrap" style="display:flex; align-items:center; gap:8px;">
              <span class="modal-search-label" style="font-size:11.5pt; color:#aaa;">検索:</span>
              <input id="inputProvOfficerSearch" type="text" placeholder="武将名・所属・略歴..." value="${escapeHtml(searchQuery)}" style="background:#22160d; color:#fff; border:1px solid #775533; padding:4px 8px; border-radius:4px; font-size:11.5pt; width:180px;">
            </div>
          </div>

          <!-- スマホ用ソートバー (身分、名前、所属、武勇、内政、知略、年齢) -->
          <div class="modal-mobile-sort-bar prov-officers-mobile-sort-bar">
            <span class="mobile-sort-label">並換:</span>
            <button class="mobile-sort-btn ${sortKey === 'role' ? 'active' : ''}" data-key="role">身分${sortKey === 'role' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'name' ? 'active' : ''}" data-key="name">名前${sortKey === 'name' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'clan' ? 'active' : ''}" data-key="clan">所属${sortKey === 'clan' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'military' ? 'active' : ''}" data-key="military">武勇${sortKey === 'military' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'politic' ? 'active' : ''}" data-key="politic">内政${sortKey === 'politic' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'intel' ? 'active' : ''}" data-key="intel">知略${sortKey === 'intel' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
            <button class="mobile-sort-btn ${sortKey === 'age' ? 'active' : ''}" data-key="age">年齢${sortKey === 'age' ? (sortOrder === 'asc' ? '▲' : '▼') : ''}</button>
          </div>

          <!-- 武将テーブル一覧 -->
          <div class="modal-table-scroll prov-officers-table-scroll" style="flex:1; overflow-y:auto; padding:0 20px;">
            <table class="prov-officers-table" style="width:100%; border-collapse:collapse; text-align:left; font-size:12pt;">
              <thead>
                <tr style="position:sticky; top:0; background:#261a12; border-bottom:2px solid #775533; z-index:10; box-shadow:0 2px 4px rgba(0,0,0,0.5);">
                  <th class="sortable-prov-th prov-th-name" data-key="name" style="padding:10px 12px; color:var(--gold); cursor:pointer; user-select:none; width:140px;">名前 ${getSortIcon('name')}</th>
                  <th class="sortable-prov-th prov-th-role" data-key="role" style="padding:10px 12px; color:var(--gold); cursor:pointer; user-select:none; width:150px; min-width:150px; white-space:nowrap; text-align:center;">身分・役職 ${getSortIcon('role')}</th>
                  <th class="sortable-prov-th prov-th-clan" data-key="clan" style="padding:10px 12px; color:var(--gold); cursor:pointer; user-select:none; width:120px;">所属 ${getSortIcon('clan')}</th>
                  <th class="sortable-prov-th prov-th-age" data-key="age" style="padding:10px 12px; color:var(--gold); cursor:pointer; user-select:none; width:190px; min-width:190px; white-space:nowrap; text-align:center;">年齢・生没年 ${getSortIcon('age')}</th>
                  <th class="sortable-prov-th prov-th-mil" data-key="military" style="padding:10px 10px; color:var(--gold); cursor:pointer; user-select:none; width:70px; text-align:center;">武勇 ${getSortIcon('military')}</th>
                  <th class="sortable-prov-th prov-th-pol" data-key="politic" style="padding:10px 10px; color:var(--gold); cursor:pointer; user-select:none; width:70px; text-align:center;">内政 ${getSortIcon('politic')}</th>
                  <th class="sortable-prov-th prov-th-int" data-key="intel" style="padding:10px 10px; color:var(--gold); cursor:pointer; user-select:none; width:70px; text-align:center;">知略 ${getSortIcon('intel')}</th>
                  <th class="prov-th-comment" style="padding:10px 12px; color:var(--gold);">略歴・特徴</th>
                </tr>
              </thead>
              <tbody>
                ${list.length === 0 ? `
                  <tr class="prov-officers-empty-row">
                    <td colspan="8" style="text-align:center; padding:40px 20px; color:#aaa;">
                      <div style="font-size:28pt; margin-bottom:8px;">🏯</div>
                      <div style="font-size:13pt; color:#e0d8c3; font-weight:bold; margin-bottom:6px;">
                        ${provOfficers.length === 0 ? '現在、この国に滞在している武将はいません。' : '条件に合致する武将が見つかりませんでした。'}
                      </div>
                      <div style="font-size:11.5pt; color:#888;">
                        ${provOfficers.length === 0 
                          ? (isBlank ? '領主不在の空白地です。' : (isMine ? '※「城主を交代・任命」ボタンから家臣を城主に任命できます。' : '※城代と守備隊が防備にあたっています。')) 
                          : '検索条件を変更してください。'}
                      </div>
                    </td>
                  </tr>
                ` : ''}
                ${list.map((off, idx) => {
                  const isGov = off.clanId !== 'ronin' && !off.isDaimyo && off.id === p.governorId;
                  const isDaimyo = off.isDaimyo;
                  const isRonin = off.clanId === 'ronin';
                  const clanName = isRonin ? '浪人 (未仕官)' : (this.getClanDisplayName(off.clanId) || this.getClanFamilyName(off.clanId));
                  const age = this.year - (off.birthYear || 1530);
                  const comment = this.getOfficerComment(off);

                  const roleBadgeBase = 'display:inline-block; white-space:nowrap; padding:2px 8px; border-radius:3px; font-size:11pt;';
                  let roleBadge = '';
                  if (isRonin) {
                    roleBadge = `<span style="${roleBadgeBase} background:#7f8c8d; color:#fff;">🤝 浪人</span>`;
                  } else if (isDaimyo) {
                    roleBadge = `<span style="${roleBadgeBase} background:#b7950b; color:#fff; font-weight:bold;">👑 当主</span>`;
                  } else if (isGov) {
                    roleBadge = `<span style="${roleBadgeBase} background:#27ae60; color:#fff; font-weight:bold;">🏯 城主</span>`;
                  } else {
                    roleBadge = `<span style="${roleBadgeBase} background:#2980b9; color:#fff;">⚔️ 配下待機</span>`;
                  }

                  const rowBg = isDaimyo 
                    ? 'rgba(183, 149, 11, 0.12)' 
                    : (isGov ? 'rgba(39, 174, 96, 0.08)' : (idx % 2 === 0 ? 'rgba(255, 255, 255, 0.02)' : 'rgba(0, 0, 0, 0.18)'));

                  return `
                    <tr class="prov-officer-table-row" data-off-id="${off.id}" style="border-bottom:1px solid #3d2d20; background:${rowBg}; cursor:pointer; transition:background 0.15s;" onmouseover="this.style.background='rgba(212,175,55,0.18)'" onmouseout="this.style.background='${rowBg}'">
                      <td class="prov-off-td-name" style="padding:10px 12px; font-weight:bold; color:#fff;">
                        <span class="prov-off-name-text">${off.name}</span>
                        ${off.isDaimyo ? ' <span style="color:var(--gold-bright); font-size:10.5pt;">★</span>' : ''}
                      </td>
                      <td class="prov-off-td-role" style="padding:10px 12px; text-align:center; white-space:nowrap;">${roleBadge}</td>
                      <td class="prov-off-td-clan" style="padding:10px 12px; color:#d5dbdb;">${clanName}</td>
                      <td class="prov-off-td-age" style="padding:10px 12px; text-align:center; color:#ccc; white-space:nowrap;">
                        <span class="prov-off-age-num">${age}歳</span>
                        <span class="prov-off-lifespan" style="font-size:10.5pt; color:#888;">(${off.birthYear != null ? formatHistoricalYear(off.birthYear) : '?'}〜${off.deathYear != null ? formatHistoricalYear(off.deathYear) : '?'})</span>
                      </td>
                      <td class="prov-off-td-mil" style="padding:10px 10px; text-align:center; font-weight:bold; color:#ff6b6b;">${off.military || 0}</td>
                      <td class="prov-off-td-pol" style="padding:10px 10px; text-align:center; font-weight:bold; color:#5dade2;">${off.politic || 0}</td>
                      <td class="prov-off-td-int" style="padding:10px 10px; text-align:center; font-weight:bold; color:#a3e4d7;">${off.intel || 0}</td>
                      <td class="prov-off-td-mobile-stats" style="display:none;">
                        <div class="prov-off-mobile-stats-line">
                          <span class="stat-badge stat-mil">⚔️武勇 <b>${off.military || 0}</b></span>
                          <span class="stat-badge stat-pol">🌾内政 <b>${off.politic || 0}</b></span>
                          <span class="stat-badge stat-int">💡知略 <b>${off.intel || 0}</b></span>
                        </div>
                      </td>
                      <td class="prov-off-td-comment" style="padding:10px 12px; font-size:11pt; color:#c8b9ab; max-width:280px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${comment}">
                        ${comment}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <!-- フッター -->
          <div class="modal-footer-bar prov-officers-footer-bar" style="padding:10px 20px; border-top:1px solid #5a4638; background:rgba(0,0,0,0.4); display:flex; justify-content:space-between; align-items:center;">
            <div class="modal-footer-info prov-officers-footer-info" style="font-size:11.5pt; color:#aaa;">
              💡 武将をタップすると人物列伝・能力の詳細が開きます。
            </div>
            <button id="btnProvOfficersCloseFooter" class="modal-footer-close-btn" style="background:#555; color:#fff; border:none; padding:6px 20px; border-radius:4px; cursor:pointer; font-size:11.5pt; font-weight:bold;">
              閉じる
            </button>
          </div>
        </div>
      `;

      // イベントリスナー
      modal.onclick = (e) => {
        if (e.target === modal) closeModal();
      };
      document.getElementById('closeProvOfficersModalBtn')?.addEventListener('click', closeModal);
      document.getElementById('btnProvOfficersCloseFooter')?.addEventListener('click', closeModal);

      document.getElementById('btnProvOfficersAppoint')?.addEventListener('click', () => {
        closeModal();
        this.openAppointGovernorModal(p.id);
      });

      // テーブルヘッダークリックソート
      modal.querySelectorAll('.sortable-prov-th').forEach(th => {
        th.addEventListener('click', () => {
          const key = th.dataset.key;
          if (sortKey === key) {
            sortOrder = (sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            sortKey = key;
            sortOrder = (key === 'name' || key === 'clan' ? 'asc' : 'desc');
          }
          render();
        });
      });

      // スマホ用ソートボタンクリック
      modal.querySelectorAll('.prov-officers-mobile-sort-bar .mobile-sort-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.key;
          if (sortKey === key) {
            sortOrder = (sortOrder === 'asc' ? 'desc' : 'asc');
          } else {
            sortKey = key;
            sortOrder = (key === 'name' || key === 'clan' ? 'asc' : 'desc');
          }
          render();
        });
      });

      // 検索
      const searchInp = document.getElementById('inputProvOfficerSearch');
      if (searchInp) {
        const applySearch = (value) => {
          searchQuery = value;
          render();
          const newInp = document.getElementById('inputProvOfficerSearch');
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

      // 列伝表示（行クリック）
      modal.querySelectorAll('.prov-officer-table-row').forEach(row => {
        row.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          const offId = row.dataset.offId;
          const off = (this.activeOfficers || []).find(o => o.id === offId) 
                   || (window.OFFICERS_MASTER || []).find(o => o.id === offId);
          if (off) this.showOfficerDetailModal(off);
        });
      });
    };

    render();

  },
};
