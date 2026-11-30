/**
 * @file js/ui/parts/CommandModals.js - UIManager から機能別に分割したメソッド群（6個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */
export const CommandModalsMethods = {

  updateCommandButtons() {
    const p = this.provinces.find(x => x.id === this.selectedProvId);
    const isMine = p && p.ownerId === this.playerClanId;
    const hasAp = this.ap > 0;

    const cmdAttack = document.getElementById('cmdAttack');
    const cmdDomestic = document.getElementById('cmdDomestic');
    const cmdMilitary = document.getElementById('cmdMilitary');
    const cmdStratagem = document.getElementById('cmdStratagem');
    const cmdTransfer = document.getElementById('cmdTransfer');
    const cmdRecruit = document.getElementById('cmdRecruit');

    // ボタンのdisabled属性を解除し、常にクリックを受け付けて親切に処理・ガイドする
    [cmdAttack, cmdDomestic, cmdMilitary, cmdStratagem, cmdTransfer, cmdRecruit].forEach(btn => {
      btn?.removeAttribute('disabled');
    });

    if (cmdAttack) {
      const sources = isMine ? [p] : this.provinces.filter(src => src.ownerId === this.playerClanId);
      const hasRoute = sources.some(src => {
        if (p && !isMine) return src.neighbors?.includes(p.id) && !this.deploymentBlock(this.playerClanId, src, p);
        return src.neighbors?.some(id => !this.deploymentBlock(this.playerClanId, src, this.provinces.find(dst => dst.id === id)));
      });
      cmdAttack.style.opacity = (hasRoute && hasAp && this.rice >= this.deploymentRiceCost(500)) ? '1' : '0.75';
    }

    if (cmdDomestic) {
      cmdDomestic.style.opacity = (this.gold >= 40 && hasAp) ? '1' : '0.75';
    }

    if (cmdMilitary) {
      const sel = this.provinces.find(x => x.id === this.selectedProvId);
      const needGold = sel && sel.ownerId === this.playerClanId ? this.getMilitaryGoldCost(sel) : 50;
      cmdMilitary.style.opacity = (this.gold >= needGold && hasAp) ? '1' : '0.75';
    }

    if (cmdStratagem) {
      cmdStratagem.style.opacity = (this.gold >= 40 && hasAp) ? '1' : '0.75';
    }

    if (cmdTransfer) {
      cmdTransfer.style.opacity = (isMine && p.troops >= 1000 && hasAp) ? '1' : '0.75';
    }

    if (cmdRecruit) {
      cmdRecruit.style.opacity = (this.gold >= 40 && hasAp) ? '1' : '0.75';
    }
  },

  // ============================================================================
  // 領国一括委任モーダル
  // ============================================================================,

  openGovernModal() {
    this.pauseAutoPlayForScreen?.('統治方針画面の表示');
    const modal = document.getElementById('governModal');
    if (!modal) return;
    this.renderGovernTable();
    modal.classList.remove('hidden');
    this.audio.playHyoshigi();
  },

  renderGovernTable() {
    const tbody = document.getElementById('governProvTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const myProvs = this.provinces.filter(p => p.ownerId === this.playerClanId);
    myProvs.forEach(p => {
      const isFrontier = this.isProvinceFrontier(p);
      const tr = document.createElement('tr');
      tr.className = 'govern-prov-row';
      tr.style.borderBottom = '1px solid #3a2a1a';

      tr.innerHTML = `
        <td class="gov-td-check" style="padding:6px 10px;"><input type="checkbox" class="govern-select-cb" data-prov-id="${p.id}" style="accent-color:var(--gold);"></td>
        <td class="gov-td-name" style="padding:6px 10px; font-weight:bold; color:#fff;">${p.name} <span class="gov-castle-name" style="font-size: 12pt; color:#aaa;">(${p.castleName || p.castle || "居城"})</span></td>
        <td class="gov-td-pos" style="padding:6px 10px;">${isFrontier ? '<span class="gov-pos-badge frontier" style="color:#ff8888;">前線</span>' : '<span class="gov-pos-badge rear" style="color:#a9dfbf;">後方</span>'}</td>
        <td class="gov-td-troops" style="padding:6px 10px; color:#ffaaaa;">${p.troops.toLocaleString()} 人</td>
        <td class="gov-td-eco" style="padding:6px 10px; color:#ffd700;">${(Number(p.rice) / 10).toFixed(1)}万石 / ${p.commerce}貫</td>
        <td class="gov-td-select" style="padding:6px 10px;">
          <select class="govern-row-select" data-prov-id="${p.id}" style="background:#1a110a; color:#fff; border:1px solid #664422; padding:3px 6px; border-radius:3px; font-size: 12pt;">
            <option value="direct" ${p.governance === 'direct' ? 'selected' : ''}>👑 直轄</option>
            <option value="military" ${p.governance === 'military' ? 'selected' : ''}>⚔️ 軍事進攻型（自動攻略）</option>
            <option value="domestic" ${p.governance === 'domestic' ? 'selected' : ''}>🌾 内政型</option>
            <option value="balanced" ${p.governance === 'balanced' ? 'selected' : ''}>⚖️ 均衡型</option>
            <option value="logistics" ${p.governance === 'logistics' ? 'selected' : ''}>🚚 兵站輸送</option>
          </select>
        </td>
      `;

      tr.querySelector('.govern-row-select')?.addEventListener('change', (e) => {
        p.governance = e.target.value;
      });

      tbody.appendChild(tr);
    });
  },

  openTransferModal() {
    this.pauseAutoPlayForScreen?.('兵輸送画面の表示');
    let p = this.provinces.find(x => x.id === this.selectedProvId);

    // 1. 自領でない、または選択なしの場合は自領で兵力のある領国を自動探索
    if (!p || p.ownerId !== this.playerClanId) {
      const myProvs = this.provinces.filter(x => x.ownerId === this.playerClanId && x.troops >= 600);
      if (myProvs.length > 0) {
        p = myProvs[0];
        this.selectProvince(p.id);
      } else {
        this.showOrderResult('⚠ 移動不可', '前線兵力移動を行える自領がありません。自領の駐留兵力を確認してください（城の守備兵力最低500人が必要）。', '#e74c3c');
        return;
      }
    }

    // 2. 移動元兵力チェック（防衛最低500人 + 移動最低100人 = 600人必要）
    if (p.troops < 600) {
      this.showOrderResult('⚠ 兵力不足', `${p.name}の駐留兵力は${p.troops.toLocaleString()}人です。城の最低防衛兵力(500人)を保つため、兵力600人以上が必要です。`, '#e74c3c');
      return;
    }

    // 3. 隣接する味方領国の確認
    const friendlyNeighbors = (p.neighbors || [])
      .map(nId => this.provinces.find(x => x.id === nId))
      .filter(x => x && x.ownerId === this.playerClanId);

    if (friendlyNeighbors.length === 0) {
      this.showOrderResult('⚠ 移動先なし', `${p.name}に隣接する味方領国がありません。前線兵力移動は隣接する領国間のみ可能です。`, '#e74c3c');
      return;
    }

    const modal = document.getElementById('transferModal');
    const srcName = document.getElementById('transferSrcName');
    const maxTroops = document.getElementById('transferMaxTroops');
    const dstSelect = document.getElementById('transferDstSelect');
    const range = document.getElementById('transferTroopRange');
    const countLabel = document.getElementById('transferTroopCount');
    const remainLabel = document.getElementById('transferRemainTroops');
    const confirmBtn = document.getElementById('transferConfirmBtn');

    if (!modal || !dstSelect || !range) return;

    srcName.textContent = `${p.name} (${p.castleName || p.castle || "居城"})`;
    maxTroops.textContent = p.troops.toLocaleString();

    dstSelect.innerHTML = '';
    friendlyNeighbors.forEach(target => {
      const opt = document.createElement('option');
      opt.value = target.id;
      opt.textContent = `${target.name} (${target.castleName || target.castle || "居城"} / 現駐留: ${target.troops.toLocaleString()}人)`;
      dstSelect.appendChild(opt);
    });

    const maxTransfer = Math.max(0, p.troops - 500);
    range.min = 100;
    range.max = maxTransfer;
    range.step = 50;
    range.value = Math.min(1000, maxTransfer);

    const updateLabels = () => {
      const val = parseInt(range.value, 10) || 0;
      countLabel.textContent = val.toLocaleString();
      remainLabel.textContent = (p.troops - val).toLocaleString();
      if (confirmBtn) {
        confirmBtn.disabled = (val <= 0 || val > maxTransfer || !dstSelect.value);
        confirmBtn.style.opacity = confirmBtn.disabled ? '0.45' : '1';
        confirmBtn.style.cursor = confirmBtn.disabled ? 'not-allowed' : 'pointer';
      }
    };

    range.oninput = updateLabels;
    dstSelect.onchange = updateLabels;
    updateLabels();

    modal.classList.remove('hidden');
    this.audio.playHyoshigi();
  },

  openDeployModal() {
    this.pauseAutoPlayForScreen?.('出陣画面の表示');
    let p = this.provinces.find(x => x.id === this.selectedProvId);
    let target = null;

    if (p && p.ownerId !== this.playerClanId) {
      target = p;
      const sources = this.provinces
        .filter(src => src.ownerId === this.playerClanId && src.neighbors?.includes(target.id))
        .sort((a, b) => b.troops - a.troops);
      p = sources.find(src => !this.deploymentBlock(this.playerClanId, src, target));
      if (!p) {
        this.showDeploymentBlock(this.deploymentBlock(this.playerClanId, sources[0], target), target);
        return;
      }
      this.selectedProvId = p.id;
    } else if (!p) {
      p = this.provinces.find(src => src.ownerId === this.playerClanId &&
        src.neighbors?.some(id => !this.deploymentBlock(this.playerClanId, src, this.provinces.find(dst => dst.id === id))));
      if (p) this.selectProvince(p.id);
    }
    if (!p || p.troops < 1000) {
      this.showOrderResult('⚠ 出陣不可', '隣接地へ出陣できる、駐留兵力1,000人以上の自領を選択してください。', '#e74c3c');
      return;
    }

    const modal = document.getElementById('deployModal');
    const srcName = document.getElementById('deploySrcName');
    const maxTroops = document.getElementById('deployMaxTroops');
    const dstSelect = document.getElementById('deployDstSelect');
    const range = document.getElementById('deployTroopRange');
    const countLabel = document.getElementById('deployTroopCount');
    const remainLabel = document.getElementById('deployRemainTroops');
    const riceCostLabel = document.getElementById('deployRiceCost');

    if (!modal || !dstSelect || !range) return;

    srcName.textContent = `${p.name} (${p.castleName || p.castle || "居城"})`;
    maxTroops.textContent = p.troops.toLocaleString();

    dstSelect.innerHTML = '';
    (p.neighbors || []).forEach(nId => {
      const neighbor = this.provinces.find(x => x.id === nId);
      if (!this.deploymentBlock(this.playerClanId, p, neighbor)) {
        const isTargetBlank = !neighbor.ownerId;
        const opt = document.createElement('option');
        opt.value = neighbor.id;
        if (isTargetBlank) {
          opt.textContent = `【空白地】${neighbor.name} (${neighbor.castleName || neighbor.castle || "城"} / 土豪兵: ${neighbor.troops.toLocaleString()}人 / ⚔️無血進駐可能)`;
        } else {
          opt.textContent = `${neighbor.name} (${neighbor.castleName || neighbor.castle || "居城"} / 敵兵: ${neighbor.troops.toLocaleString()}人 / 城防: ${neighbor.defense})`;
        }
        if (target && neighbor.id === target.id) {
          opt.selected = true;
        }
        dstSelect.appendChild(opt);
      }
    });

    if (dstSelect.options.length === 0) {
      this.showOrderResult('⚠ 出陣不可', `${p.name}から今季出陣できる隣接領国はありません。別の前線の領国を選択してください。`, '#e74c3c');
      return;
    }

    const maxDeploy = Math.max(500, p.troops - 500);
    range.min = 500;
    range.max = maxDeploy;
    range.value = Math.min(3000, maxDeploy);

    const updateLabels = () => {
      const val = parseInt(range.value, 10) || 500;
      const riceCost = this.deploymentRiceCost(val);
      countLabel.textContent = val.toLocaleString();
      remainLabel.textContent = (p.troops - val).toLocaleString();
      riceCostLabel.textContent = riceCost.toLocaleString();
      this.refreshDeploySiegeOdds(p, val);
    };

    range.oninput = updateLabels;
    updateLabels();

    this._deployPredictedEnemyForm = null;
    this._deployPredictedFor = null;
    this.refreshDeployFormationIntel();
    dstSelect.onchange = () => {
      this._deployPredictedEnemyForm = null;
      this._deployPredictedFor = null;
      this.refreshDeployFormationIntel();
      this.refreshDeploySiegeOdds(p, parseInt(range.value, 10) || 500);
    };

    modal.classList.remove('hidden');
    try { this.audio.playHoragai?.(); } catch(e) {}
  },

  // 項目27（2026-10-11 az）出陣画面：攻城の推定落城率（野戦後の目安。兵は野戦で約15%減る想定、城兵は国の兵換算）
  refreshDeploySiegeOdds(src, troopCount) {
    const dstSelect = document.getElementById('deployDstSelect');
    const target = (this.provinces || []).find(x => x.id === dstSelect?.value);
    let box = document.getElementById('deploySiegeOdds');
    const anchor = document.getElementById('formationIntelBox');
    if (!box && anchor && anchor.parentNode && typeof document.createElement === 'function') {
      box = document.createElement('div');
      box.id = 'deploySiegeOdds';
      box.style.cssText = 'margin-top:6px; font-size:11.5pt; color:#ffe9a8; background:rgba(90,30,20,0.35); border:1px solid #a64b2a; border-radius:4px; padding:6px 8px;';
      anchor.parentNode.insertBefore(box, anchor.nextSibling);
    }
    if (!box) return;
    if (!src || !target || !target.ownerId) { box.innerHTML = target && !target.ownerId ? '🏕️ 空白地：攻城なしで進駐できます。' : ''; return; }
    const odds = this.computeSiegeOdds({ attackerClanId: this.playerClanId, srcProv: src, dstProv: target, attackTroops: Math.round((Number(troopCount) || 0) * 0.85), defenders: Number(target.troops) || 0, atkMorale: 90 });
    const col = odds.pct >= 70 ? '#2ecc71' : (odds.pct >= 45 ? '#f1c40f' : '#e74c3c');
    box.innerHTML = `🏯 攻城の推定落城率（野戦勝利後の目安）: <strong style="color:${col}; font-size:12.5pt;">${odds.pct}%</strong><br><span style="font-size:10.5pt; color:#e8d9b0;">${this.describeSiegeOdds(odds, 5)}</span>`;
  },
};
