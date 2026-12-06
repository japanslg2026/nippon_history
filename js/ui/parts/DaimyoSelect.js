/**
 * @file js/ui/parts/DaimyoSelect.js - UIManager から機能別に分割したメソッド群（4個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */
import { SCENARIOS, formatHistoricalYear, getClanAbility } from '../UIManagerShared.js?v=ha90f9487de';
import { escapeHtml } from '../../core/Html.js?v=ha90f9487de';
export const DaimyoSelectMethods = {

  // 大名の初期資金（シナリオデータに金・兵糧が欠けていても、領国数から自動生成と同じ式で補う）
  _playableFunds(d, key) {
    const v = Number(d && d[key]);
    if (Number.isFinite(v) && v > 0) return v;
    const n = (d && (d.provCount || (d.myProvinces && d.myProvinces.length))) || 1;
    return key === 'gold' ? Math.max(2500, n * 2000 + 1000) : Math.max(3000, n * 2500 + 1200);
  },

  // 要望対応: シナリオに領国を持つすべての勢力をプレイ可能大名として網羅,

  renderDaimyoGrid(playables, defaultClanId) {
    const grid = document.getElementById('daimyoGrid');
    if (!grid) return;
    grid.innerHTML = '';

    grid.style.maxHeight = '480px';
    grid.style.overflowY = 'auto';
    grid.style.overflowX = 'hidden';
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(152px, 1fr))';
    grid.style.gap = '6px';
    grid.style.padding = '4px 6px';
    grid.style.boxSizing = 'border-box';

    let initialSelectedDaimyo = null;

    playables.forEach(d => {
      const isSelected = !!defaultClanId && d.id === defaultClanId;
      if (isSelected) {
        this.playerClanId = d.id;
        this.playerDaimyo = d;
        initialSelectedDaimyo = d;
      }

      const card = document.createElement('div');
      card.className = `daimyo-card ${isSelected ? 'selected' : ''}`;
      card.dataset.id = d.id;
      card.style.cursor = 'pointer';

      // 能力値・性格の取得 (d.statsを最優先し、詳細モーダルとの完全一致を保証)
      const ability = getClanAbility(d.id);
      const stats = d.stats || ability;
      const milVal = stats.military ?? ability.military ?? 60;
      const polVal = stats.politics ?? stats.politic ?? ability.politics ?? 60;
      const strVal = stats.stratagem ?? stats.intel ?? stats.intellect ?? ability.stratagem ?? 55;
      const personalityKey = (typeof this.resolveAmbitionPersonality === 'function' ? this.resolveAmbitionPersonality(d.id, d.personality || ability.personality) : null) || d.personality || ability.personality || 'balanced'; // 志向・難易度を反映（2026-11-07）
      const personLabel = personalityKey === 'aggressive' ? '攻勢型 ⚔️'
                        : personalityKey === 'domestic'   ? '内政型 🌾'
                        : 'バランス型 ⚖️';
      const personColor = personalityKey === 'aggressive' ? '#ff6b6b'
                        : personalityKey === 'domestic'   ? '#2ecc71'
                        : '#3498db';
      const provCount = d.provCount || (d.myProvinces ? d.myProvinces.length : 1);
      const kamonId = this.getClanKamonId(d.id);
      // 本拠地の国名（大名詳細の「本拠」と同じ startProvId から引く）
      const homeProvId = d.startProvId || (d.myProvinces && d.myProvinces[0]);
      const homeProvName = this.getProvinceJapaneseName(homeProvId);

      card.title = `${d.clan} 当主: ${d.name}\n支配: ${provCount}州\n(クリックで戦略解説・出陣)`;
      card.innerHTML = `
        <div class="daimyo-name">
          <div class="daimyo-name-wrap">
            <svg style="width:18px; height:18px; vertical-align:middle; flex-shrink:0; margin-top:1px;">
              <use href="#${kamonId}"></use>
            </svg>
            <span class="daimyo-name-text" title="${d.name}">${d.name}</span>
          </div>
          <span class="daimyo-prov-badge">${provCount}州</span>
        </div>
        <div class="daimyo-clan-row">
          <span class="daimyo-clan-name" title="${d.clan}・本拠 ${homeProvName}">${homeProvName}</span>
          <span style="color:${personColor}; font-size: 10.5pt; background:rgba(0,0,0,0.6); padding:1px 4px; border-radius:2px; border:1px solid ${personColor}; flex-shrink:0;">${d.difficulty || '中級'}</span>
        </div>
        <div class="daimyo-card-stats" style="display:flex; justify-content:space-between; font-size: 11.5pt; background:rgba(0,0,0,0.35); padding:1px 4px; border-radius:2px;">
          <span style="color:#ffaaaa;">武<strong>${milVal}</strong></span>
          <span style="color:#aaffaa;">内<strong>${polVal}</strong></span>
          <span style="color:#aaaaff;">知<strong>${strVal}</strong></span>
        </div>
      `;

      // シングルクリックで各大名の詳細解説ダイアログを展開
      card.addEventListener('click', () => {
        document.querySelectorAll('.daimyo-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        this.playerClanId = d.id;
        this.playerDaimyo = d;
        this.gold = this._playableFunds(d, 'gold');
        this.rice = this._playableFunds(d, 'rice');
        if (window.SengokuStartLayout && typeof window.SengokuStartLayout.selectClan === 'function') {
          window.SengokuStartLayout.selectClan(d.id, { scroll: false, silent: true });
        }

        const badge = document.getElementById('selectedDaimyoBadge');
        if (badge) {
          badge.textContent = `選択中: ${d.name} (${d.clan}・支配${provCount}州)`;
        }

        this.audio.playHyoshigi();
        this.showDaimyoPopup(d);
      });

      grid.appendChild(card);
    });

    const defaultCard = grid.querySelector(`.daimyo-card[data-id="${defaultClanId}"]`) || grid.querySelector('.daimyo-card');
    if (defaultCard) {
      document.querySelectorAll('.daimyo-card').forEach(c => c.classList.remove('selected'));
      defaultCard.classList.add('selected');
      // 北から並べたので、おすすめ大名がグリッドの下にあっても見えるところまで送る（ページ自体は動かさない）
      const container = grid.closest('.sl-daimyo-body') || grid;
      const top = defaultCard.offsetTop - container.offsetTop;
      const targetScroll = top - (container.clientHeight / 2) + (defaultCard.offsetHeight / 2);
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({ top: Math.max(0, targetScroll), behavior: 'smooth' });
      } else {
        container.scrollTop = Math.max(0, targetScroll);
      }
      const dData = playables.find(d => d.id === defaultCard.dataset.id) || playables[0];
      if (dData) {
        this.playerClanId = dData.id;
        this.playerDaimyo = dData;
        this.gold = this._playableFunds(dData, 'gold');
        this.rice = this._playableFunds(dData, 'rice');

        const provCount = dData.provCount || (dData.myProvinces ? dData.myProvinces.length : 1);
        const badge = document.getElementById('selectedDaimyoBadge');
        if (badge) {
          badge.textContent = `選択中: ${dData.name} (${dData.clan}・支配${provCount}州)`;
        }
      }
    }
    if (!defaultClanId) {
      this.playerClanId = null;
      this.playerDaimyo = null;
      const badge = document.getElementById('selectedDaimyoBadge');
      if (badge) {
        badge.textContent = '選択中: なし（大名家を選択してください）';
      }
    }
  },

  showDaimyoPopup(d) {
    const popup = document.getElementById('daimyoPopup');
    if (!popup) return;

    this.playerClanId = d.id;
    this.playerDaimyo = d;
    this.gold = this._playableFunds(d, 'gold');
    this.rice = this._playableFunds(d, 'rice');

    const ability = getClanAbility(d.id);
    const stats = d.stats || ability;
    const milVal = stats.military ?? ability.military ?? 60;
    const polVal = stats.politics ?? stats.politic ?? ability.politics ?? 60;
    const strVal = stats.stratagem ?? stats.intel ?? stats.intellect ?? ability.stratagem ?? 55;
    const personalityKey = (typeof this.resolveAmbitionPersonality === 'function' ? this.resolveAmbitionPersonality(d.id, d.personality || ability.personality) : null) || d.personality || ability.personality || 'balanced'; // 志向・難易度を反映（2026-11-07）
    const personLabel = personalityKey === 'aggressive' ? '攻勢型 ⚔️'
                      : personalityKey === 'domestic'   ? '内政型 🌾'
                      : 'バランス型 ⚖️';
    const personColor = personalityKey === 'aggressive' ? '#ff6b6b'
                      : personalityKey === 'domestic'   ? '#2ecc71'
                      : '#3498db';
    const kamonId = this.getClanKamonId(d.id);
    const provCount = d.provCount || (d.myProvinces ? d.myProvinces.length : 1);

    // シナリオ情報の取得 (IDまたは年で柔軟に検索)
    const scen = this.currentScenario || (window.SCENARIOS_DATA || SCENARIOS || []).find(s => String(s.id) === String(this.currentScenarioId) || String(s.year) === String(this.currentScenarioId)) || (window.SCENARIOS_DATA || SCENARIOS || [])[0];
    const scenTitle = scen ? `${formatHistoricalYear(scen.year)}年 ${scen.title}` : '戦国天下統一伝';

    // シナリオ固有の解説文を取得（大名の歴史的位置づけ）
    const scenDesc = (scen && scen.clanDescs && scen.clanDescs[d.id]) || d.desc || '天下布武の志を抱き、乱世に覇を唱えんとする当主。';

    const useEl = document.getElementById('popupKamonUse');
    if (useEl) useEl.setAttribute('href', `#${kamonId}`);

    const nameEl = document.getElementById('popupDaimyoName');
    if (nameEl) nameEl.textContent = d.name || '不明';

    const clanEl = document.getElementById('popupClanName');
    if (clanEl) clanEl.textContent = d.clan || '';

    const scenContextEl = document.getElementById('popupScenarioContext');
    if (scenContextEl) scenContextEl.textContent = `❖ ${scenTitle} ❖`;

    const diffEl = document.getElementById('popupDifficulty');
    if (diffEl) {
      const diffVal = d.difficulty || '中級';
      diffEl.textContent = diffVal;
      const isSuper = diffVal === '超上級' || diffVal === '修羅';
      diffEl.style.borderColor = diffVal === '初級' ? '#2ecc71' : diffVal === '中級' ? '#f39c12' : isSuper ? '#c0392b' : '#e74c3c';
      diffEl.style.color = diffVal === '初級' ? '#a9dfbf' : diffVal === '中級' ? '#f8c471' : isSuper ? '#ff6b6b' : '#ff9999';
    }

    const totalProvs = (this.provinces && this.provinces.length > 0) ? this.provinces.length : ((window.PROVINCES_DATA && window.PROVINCES_DATA.length) || 77);
    const provEl = document.getElementById('popupProvCount');
    if (provEl) provEl.textContent = `支配: ${provCount}州 (天下統一まで${Math.max(0, totalProvs - provCount)}州)`;

    const milEl = document.getElementById('popupMilitary');
    if (milEl) milEl.textContent = milVal;

    const polEl = document.getElementById('popupPolitics');
    if (polEl) polEl.textContent = polVal;

    const strEl = document.getElementById('popupStratagem');
    if (strEl) strEl.textContent = strVal;

    const persEl = document.getElementById('popupPersonality');
    if (persEl) persEl.innerHTML = `<span style="color:${personColor}; border:1px solid ${personColor}; padding:3px 12px; border-radius:4px; font-size:12pt; font-weight:bold;">【${personLabel}】</span>`;

    const goldEl = document.getElementById('popupGold');
    if (goldEl) goldEl.textContent = (d.gold || 400).toLocaleString() + ' 貫';

    const riceEl = document.getElementById('popupRice');
    if (riceEl) riceEl.textContent = (d.rice || 600).toLocaleString() + ' 石';

    const descEl = document.getElementById('popupDesc');
    if (descEl) descEl.textContent = scenDesc;

    const tacEl = document.getElementById('popupTactic');
    if (tacEl) tacEl.innerHTML = `<strong>⚡ 奥義「${d.tactic || '全軍奮戦'}」</strong> ${d.tacticDesc || '全軍の力を結集して戦う！'}`;

    const startBtn = document.getElementById('daimyoPopupStartBtn');
    if (startBtn) {
      if (window.SENGOKU_IS_PHONE || window.innerWidth <= 768) {
        startBtn.innerHTML = '⚔️ 天下統一へ出陣';
      } else {
        startBtn.innerHTML = `⚔️ 【${d.name}（${d.clan}）】で天下統一へ出陣！`;
      }
    }

    // 周辺の出来事・近隣勢力動向 ＆ 戦略解説図 (SVG) の生成
    this.renderDaimyoStrategyBriefing(d);

    popup.classList.remove('hidden');
  },

  renderDaimyoStrategyBriefing(d) {
    const sources = this.provinces.filter(p => p.ownerId === d.id);
    const home = sources.find(p => p.id === d.startProvId) || sources[0];
    const homeLabel = document.getElementById('popupHomeCastleName');
    if (homeLabel) homeLabel.textContent = home ? `本拠: ${home.name}（${home.castleName || home.castle || '居城'}）` : '本拠未確定';

    const byId = new Map(this.provinces.map(p => [p.id, p]));
    const routes = [];
    for (const src of sources) {
      for (const id of src.neighbors || []) {
        const dst = byId.get(id);
        if (!dst || dst.ownerId === d.id) continue;
        const blocked = this.deploymentBlock(d.id, src, dst);
        routes.push({ src, dst, blocked });
      }
    }
    // 空白地には無血で入れる。有効な敵領は守備兵、同数なら城防、同じ目標なら出発地の兵力で選ぶ。
    routes.sort((a, b) => Number(!!a.blocked) - Number(!!b.blocked) ||
      Number(!!a.dst.ownerId) - Number(!!b.dst.ownerId) ||
      a.dst.troops - b.dst.troops || a.dst.defense - b.dst.defense || b.src.troops - a.src.troops);
    const best = routes.find(route => !route.blocked);
    const neighbors = new Map();
    for (const route of routes) {
      const { dst, blocked } = route;
      if (neighbors.has(dst.ownerId)) continue;
      const clan = dst.ownerId ? this.getClanFamilyName(dst.ownerId) : '空白地';
      const stance = blocked || (route === best ? (dst.ownerId ? '攻略候補' : '進駐候補') : '出陣可能');
      neighbors.set(dst.ownerId, { clan, dst, stance, kamonId: dst.ownerId && this.getClanKamonId(dst.ownerId) });
    }
    const neighborList = [...neighbors.values()];
    // 第一候補と外交上の隣国を、残りの攻撃候補より先に相関図へ載せる。
    const protectedNeighbors = neighborList.filter(n => n.stance === '同盟' || n.stance === '停戦中');
    const keyNeighbors = [...new Set([...(best ? [neighbors.get(best.dst.ownerId)] : []), ...protectedNeighbors, ...neighborList])].slice(0, 3);
    const surrounding = document.getElementById('popupSurroundingEvents');
    if (surrounding) {
      surrounding.textContent = keyNeighbors.length ? keyNeighbors.map(n => `${n.clan}（${n.dst.name}・${n.stance}）`).join(' ／ ')
        : '自領の外に隣接する領国はありません。';
    }

    const diagContainer = document.getElementById('popupStrategyDiagram');
    if (diagContainer) {
      const playerKamon = escapeHtml(this.getClanKamonId(d.id));
      const px = 95, py = 85;
      const rows = keyNeighbors.length === 1 ? [85] : keyNeighbors.length === 2 ? [46, 124] : [35, 85, 135];
      const nCoords = keyNeighbors.map((nbr, i) => {
        const ally = nbr.stance === '同盟' || nbr.stance === '停戦中';
        const attack = best && nbr.dst.id === best.dst.id;
        return { x: 355, y: rows[i], stance: nbr.stance, color: attack ? '#ffd700' : ally ? '#8ed8ff' : '#c9bda7',
          marker: attack ? 'url(#arrowGold)' : 'none' };
      });

      let svgContent = `
        <svg viewBox="0 0 460 170" width="100%" height="100%" style="display:block;">
          <defs>
            <linearGradient id="pCardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#3d281a"/>
              <stop offset="100%" stop-color="#1c120b"/>
            </linearGradient>
            <linearGradient id="eCardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#381515"/>
              <stop offset="100%" stop-color="#1a0808"/>
            </linearGradient>
            <marker id="arrowGold" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#ffd700" />
            </marker>
          </defs>

          <!-- 背景羅針盤グリッド線 -->
          <line x1="20" y1="85" x2="440" y2="85" stroke="rgba(212,175,55,0.12)" stroke-dasharray="3,3"/>
          <circle cx="95" cy="85" r="70" fill="none" stroke="rgba(212,175,55,0.1)" stroke-dasharray="2,4"/>
      `;

      // 矢印・相関線の描画
      keyNeighbors.forEach((nbr, i) => {
        const coord = nCoords[i];
        svgContent += `
          <path d="M ${px + 52} ${py} Q ${(px + coord.x)/2} ${(py + coord.y)/2} ${coord.x - 52} ${coord.y}"
                fill="none" stroke="${coord.color}" stroke-width="2.2" stroke-dasharray="${coord.marker === 'none' ? '4,3' : 'none'}"
                marker-end="${coord.marker}"/>
          <text x="${(px + coord.x)/2 - 8}" y="${(py + coord.y)/2 - 5}" font-size="11" fill="${coord.color}" font-weight="bold" text-anchor="middle">
            ${coord.stance}
          </text>
        `;
      });

      // 貴家本拠ノード (左)
      svgContent += `
        <g transform="translate(${px - 50}, ${py - 35})">
          <rect x="0" y="0" width="102" height="70" rx="8" fill="url(#pCardGrad)" stroke="#ffd700" stroke-width="2" filter="drop-shadow(0 0 6px rgba(255,215,0,0.4))"/>
          <svg x="6" y="15" width="40" height="40"><use href="#${playerKamon}"/></svg>
          <text x="50" y="24" font-size="12" font-weight="bold" fill="#fff">${escapeHtml(String(d.name || '').substring(0, 4))}</text>
          <text x="50" y="38" font-size="11" fill="#e59866">${escapeHtml(String(d.clan || '').substring(0, 5))}</text>
          <rect x="48" y="44" width="48" height="16" rx="3" fill="rgba(212,175,55,0.25)"/>
          <text x="72" y="56" font-size="11" fill="#ffd700" text-anchor="middle" font-weight="bold">【貴家】</text>
        </g>
      `;

      // 周辺勢力ノード (右)
      if (keyNeighbors.length === 0) {
        svgContent += `
          <g transform="translate(290, 60)">
            <rect x="0" y="0" width="130" height="50" rx="6" fill="rgba(0,0,0,0.5)" stroke="#664422"/>
            <text x="65" y="30" font-size="12" fill="#aaa" text-anchor="middle">直接隣接する他家なし</text>
          </g>
        `;
      } else {
        keyNeighbors.forEach((nbr, i) => {
          const coord = nCoords[i];
          svgContent += `
            <g transform="translate(${coord.x - 50}, ${coord.y - 24})">
              <rect x="0" y="0" width="102" height="48" rx="6" fill="url(#eCardGrad)" stroke="${coord.color}" stroke-width="1.5"/>
              ${nbr.kamonId ? `<svg x="5" y="7" width="34" height="34"><use href="#${escapeHtml(nbr.kamonId)}"/></svg>` : ''}
              <text x="42" y="19" font-size="11" font-weight="bold" fill="#fff">${escapeHtml(nbr.clan.slice(0, 5))}</text>
              <text x="42" y="33" font-size="11" fill="#bbb">${escapeHtml(nbr.dst.name.slice(0, 5))}</text>
            </g>
          `;
        });
      }

      svgContent += `</svg>`;
      diagContainer.innerHTML = svgContent;
    }

    // 初手攻略方針ガイダンスの動的生成
    const adviceEl = document.getElementById('popupStrategyAdvice');
    if (adviceEl) {
      if (!best) {
        adviceEl.textContent = '初手は内政。今季出陣できる隣国がないため、本拠の商業や石高を伸ばしましょう。';
      } else if (!best.dst.ownerId) {
        adviceEl.textContent = `初手の候補は${best.src.name}から${best.dst.name}への無血進駐です。出陣時に派遣する兵数と必要な兵糧を確認できます。`;
      } else {
        adviceEl.textContent = `初手の攻略候補は${best.src.name}から隣接する${best.dst.name}（${this.getClanFamilyName(best.dst.ownerId)}）です。守備兵${best.dst.troops.toLocaleString()}人、城防${best.dst.defense}。出陣画面で派遣する兵数と落城率の目安を確認できます。`;
      }
    }
  },
};
