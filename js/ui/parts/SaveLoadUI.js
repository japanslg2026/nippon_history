/**
 * @file js/ui/parts/SaveLoadUI.js - UIManager から機能別に分割したメソッド群（4個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */
import { sanitizeImportedSave } from '../../core/Html.js?v=h5c9fe2cc8b';
import { formatHistoricalYear } from '../UIManagerShared.js?v=h5c9fe2cc8b';
export const SaveLoadUIMethods = {

  // ============================================================================
  // 戦況記録・再開 (複数スロット ＆ JSONエクスポート/インポート) UI制御
  // ============================================================================

  initSaveLoadUI() {
    const modal = document.getElementById('saveLoadModal');
    if (!modal) return;

    // ヘッダーボタン連動
    document.getElementById('saveGameBtn')?.addEventListener('click', () => {
      this.openSaveLoadModal('save');
    });

    document.getElementById('loadGameBtn')?.addEventListener('click', () => {
      this.openSaveLoadModal('load');
    });

    // 閉じるボタン
    const closeModal = () => {
      modal.classList.add('hidden');
      this.resumeAutoPlayAfterScreen?.();
    };
    document.getElementById('closeSaveLoadModalBtn')?.addEventListener('click', closeModal);
    document.getElementById('closeSaveLoadModalBtn2')?.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    // タブ切替
    const tabSave = document.getElementById('tabSaveModeBtn');
    const tabLoad = document.getElementById('tabLoadModeBtn');
    const tabExportImport = document.getElementById('tabExportImportBtn');

    tabSave?.addEventListener('click', () => this.switchSaveLoadTab('save'));
    tabLoad?.addEventListener('click', () => this.switchSaveLoadTab('load'));
    tabExportImport?.addEventListener('click', () => this.switchSaveLoadTab('export_import'));

    // JSONエクスポートボタン
    document.getElementById('btnExportJsonFile')?.addEventListener('click', () => {
      const data = this.createSaveData ? this.createSaveData() : null;
      if (!data) return;
      downloadSaveJson(data);
      Swal.fire({
        icon: 'success',
        title: 'JSON出力完了',
        text: '戦況JSONファイルをダウンロード保存しました。別端末で「JSON読込」から再開できます。',
        background: '#241710',
        color: '#ffd700'
      });
    });

    document.getElementById('btnExportJsonCopy')?.addEventListener('click', async () => {
      const data = this.createSaveData ? this.createSaveData() : null;
      if (!data) return;
      const ok = await copySaveJsonToClipboard(data);
      if (ok) {
        Swal.fire({
          icon: 'success',
          title: 'クリップボードにコピー',
          text: '戦況JSON文字列をコピーしました。メールやメモ帳経由で別端末へ引き継げます。',
          background: '#241710',
          color: '#ffd700'
        });
      } else {
        Swal.fire({
          icon: 'error',
          title: 'コピー失敗',
          text: 'クリップボードへのアクセスが許可されていません。',
          background: '#241710',
          color: '#fff'
        });
      }
    });

    // JSONファイルインポート
    const fileInput = document.getElementById('importJsonFileInput');
    document.getElementById('btnTriggerFileImport')?.addEventListener('click', () => {
      fileInput?.click();
    });

    fileInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (evt) => {
        try {
          const jsonText = evt.target?.result;
          const data = sanitizeImportedSave(JSON.parse(jsonText)); // 外部ファイル由来の文字列から危険なタグ等を除去
          const val = validateSaveData(data);
          if (!val.valid) {
            Swal.fire({ icon: 'error', title: '読込失敗', text: val.message, background: '#241710', color: '#fff' });
            return;
          }
          await this.loadGameData(data);
          modal.classList.add('hidden');
          document.getElementById('startModal')?.classList.add('hidden');
          Swal.fire({
            icon: 'success',
            title: '戦況復元完了',
            text: `${formatHistoricalYear(data.year)}年の戦況を復元しました。覇道を再開します！`,
            background: '#241710',
            color: '#ffd700'
          });
        } catch(err) {
          Swal.fire({ icon: 'error', title: '読込失敗', text: err instanceof SyntaxError ? 'JSONファイルの形式を確認してください。' : '戦況を復元できませんでした。もう一度お試しください。', background: '#241710', color: '#fff' });
        } finally {
          fileInput.value = '';
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    // テキスト貼付インポート
    document.getElementById('btnImportFromText')?.addEventListener('click', async () => {
      const ta = document.getElementById('importJsonTextArea');
      const valText = (ta?.value || '').trim();
      if (!valText) {
        Swal.fire({ icon: 'warning', title: 'データ未入力', text: 'JSONテキストを貼り付けてください。', background: '#241710', color: '#fff' });
        return;
      }
      try {
        const data = JSON.parse(valText);
        const val = validateSaveData(data);
        if (!val.valid) {
          Swal.fire({ icon: 'error', title: '読込失敗', text: val.message, background: '#241710', color: '#fff' });
          return;
        }
        await this.loadGameData(data);
        modal.classList.add('hidden');
        document.getElementById('startModal')?.classList.add('hidden');
        if (ta) ta.value = '';
        Swal.fire({
          icon: 'success',
          title: '戦況復元完了',
          text: `${formatHistoricalYear(data.year)}年の戦況を復元しました。覇道を再開します！`,
          background: '#241710',
          color: '#ffd700'
        });
      } catch(e) {
        Swal.fire({ icon: 'error', title: '読込失敗', text: e instanceof SyntaxError ? 'JSON形式が正しくありません。貼り付け内容を確認してください。' : '戦況を復元できませんでした。もう一度お試しください。', background: '#241710', color: '#fff' });
      }
    });
  },

  openSaveLoadModal(mode = 'save') {
    this.pauseAutoPlayForScreen?.('戦況記録・再開画面の表示');
    const modal = document.getElementById('saveLoadModal');
    if (!modal) return;
    this.switchSaveLoadTab(mode);
    modal.classList.remove('hidden');
  },

  switchSaveLoadTab(mode) {
    this._currentSaveLoadMode = mode;
    const tabSave = document.getElementById('tabSaveModeBtn');
    const tabLoad = document.getElementById('tabLoadModeBtn');
    const tabExportImport = document.getElementById('tabExportImportBtn');
    const slotsContainer = document.getElementById('saveLoadSlotsContainer');
    const jsonContainer = document.getElementById('saveLoadJsonContainer');
    const titleEl = document.getElementById('saveLoadModalTitle');
    const iconEl = document.getElementById('saveLoadModalIcon');

    const setActive = (btn, active) => {
      if (!btn) return;
      if (active) {
        btn.style.background = 'linear-gradient(180deg, #3d2c1d, #22160d)';
        btn.style.borderColor = 'var(--gold)';
        btn.style.color = 'var(--gold-bright)';
      } else {
        btn.style.background = 'linear-gradient(180deg, #2a1f15, #150e09)';
        btn.style.borderColor = '#775533';
        btn.style.color = '#ccc';
      }
    };

    setActive(tabSave, mode === 'save');
    setActive(tabLoad, mode === 'load');
    setActive(tabExportImport, mode === 'export_import');

    if (mode === 'export_import') {
      slotsContainer?.classList.add('hidden');
      jsonContainer?.classList.remove('hidden');
      if (titleEl) titleEl.textContent = '戦況JSON入出力・端末間移行';
      if (iconEl) iconEl.textContent = '📦';
    } else {
      jsonContainer?.classList.add('hidden');
      slotsContainer?.classList.remove('hidden');
      if (mode === 'save') {
        if (titleEl) titleEl.textContent = '天下戦況の記録（保存枠選択）';
        if (iconEl) iconEl.textContent = '💾';
      } else {
        if (titleEl) titleEl.textContent = '天下戦況の再開（読込枠選択）';
        if (iconEl) iconEl.textContent = '📂';
      }
      this.renderSaveLoadSlots(mode);
    }
  },

  renderSaveLoadSlots(mode = 'save') {
    const container = document.getElementById('saveLoadSlotsContainer');
    if (!container) return;
    container.innerHTML = '';
    if (mode === 'load') this._renderResumeLatestCard(container);

    const slots = (typeof window !== 'undefined' && window.SAVE_SLOTS) || [
      { id: 'auto', key: 'sengoku_save_data', label: '自動保存 (オートセーブ)', isAuto: true },
      { id: 'slot1', key: 'sengoku_save_slot_1', label: '手動記録枠 壱' },
      { id: 'slot2', key: 'sengoku_save_slot_2', label: '手動記録枠 弐' },
      { id: 'slot3', key: 'sengoku_save_slot_3', label: '手動記録枠 参' },
      { id: 'slot4', key: 'sengoku_save_slot_4', label: '手動記録枠 四' },
      { id: 'slot5', key: 'sengoku_save_slot_5', label: '手動記録枠 五' }
    ];

    slots.forEach(slot => {
      const meta = (typeof getSaveSlotMeta === 'function') ? getSaveSlotMeta(slot.key) : null;
      const card = document.createElement('div');
      card.style.cssText = 'background:rgba(0,0,0,0.45); border:1px solid ' + (meta ? 'var(--gold)' : '#553e2a') + '; border-radius:6px; padding:10px 14px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;';

      const left = document.createElement('div');
      left.style.cssText = 'display:flex; flex-direction:column; gap:3px; flex:1; min-width:240px;';

      const titleRow = document.createElement('div');
      titleRow.style.cssText = 'display:flex; align-items:center; gap:8px;';
      const badge = document.createElement('span');
      badge.style.cssText = 'font-size:10.5pt; font-weight:bold; padding:2px 8px; border-radius:3px; background:' + (slot.isAuto ? 'rgba(41,128,185,0.3); border:1px solid #5dade2; color:#85c1e9;' : 'rgba(212,175,55,0.2); border:1px solid var(--gold); color:var(--gold-bright);');
      badge.textContent = slot.label;
      titleRow.appendChild(badge);

      if (meta) {
        const timeSpan = document.createElement('span');
        timeSpan.style.cssText = 'font-size:10pt; color:#aaa;';
        timeSpan.textContent = meta.savedAt ? `🕒 ${meta.savedAt}` : '';
        titleRow.appendChild(timeSpan);
      }
      left.appendChild(titleRow);

      const contentRow = document.createElement('div');
      if (meta) {
        contentRow.innerHTML = `
          <div style="font-size:11.5pt; color:#fff; font-weight:bold; margin-top:2px;">
            【${meta.scenTitle}】 ${meta.yearStr}年 ${meta.seasonName} ｜ <span style="color:var(--gold);">${meta.clanName}</span> (${meta.daimyoName})
          </div>
          <div style="font-size:10pt; color:#ddd; margin-top:1px;">
            支配: <strong style="color:#ffd700;">${meta.provCount} / ${meta.totalProvs} 州</strong> ｜ 総兵力: <strong style="color:#ff8888;">${meta.totalTroops.toLocaleString()}人</strong> ｜ 金: ${meta.gold.toLocaleString()} ｜ 兵糧: ${meta.rice.toLocaleString()}
          </div>
        `;
      } else {
        contentRow.innerHTML = `
          <div style="font-size:11pt; color:#888; font-style:italic; margin-top:4px;">
            📭 未記録（空きスロット）
          </div>
        `;
      }
      left.appendChild(contentRow);
      card.appendChild(left);

      // 右側のアクションボタン群
      const right = document.createElement('div');
      right.style.cssText = 'display:flex; gap:8px; align-items:center; flex-wrap:wrap;';

      if (mode === 'save') {
        if (slot.isAuto) {
          const autoSaveBtn = document.createElement('button');
          autoSaveBtn.className = 'turn-btn';
          autoSaveBtn.style.cssText = 'margin:0; width:auto; padding:5px 14px; font-size:10.5pt; background:linear-gradient(180deg, #2980b9, #1b4f72); border-color:#5dade2;';
          autoSaveBtn.textContent = '🔄 オート枠に保存';
          autoSaveBtn.onclick = () => {
            this.autoSave(true);
            this.renderSaveLoadSlots('save');
            Swal.fire({ icon: 'success', title: '保存完了', text: 'オートセーブ枠に現在の戦況を記録しました。', background: '#241710', color: '#ffd700' });
          };
          right.appendChild(autoSaveBtn);
        } else {
          const saveBtn = document.createElement('button');
          saveBtn.className = 'turn-btn';
          saveBtn.style.cssText = 'margin:0; width:auto; padding:5px 14px; font-size:10.5pt; background:linear-gradient(180deg, #27ae60, #1e8449); border-color:#2ecc71;';
          saveBtn.textContent = meta ? '💾 上書き記録' : '💾 ここに記録';
          saveBtn.onclick = async () => {
            if (meta) {
              const res = await Swal.fire({
                title: '上書き確認',
                text: `${slot.label} には既存の記録（${meta.yearStr}年 ${meta.daimyoName}）があります。上書きしますか？`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#27ae60',
                cancelButtonColor: '#7f8c8d',
                confirmButtonText: '上書きする',
                cancelButtonText: 'やめる',
                background: '#241710',
                color: '#fff'
              });
              if (!res.isConfirmed) return;
            }
            const res = this.saveToSlot(slot.id);
            if (res.success) {
              this.renderSaveLoadSlots('save');
              Swal.fire({ icon: 'success', title: '記録完了', text: `${slot.label} に現在の戦況を記録しました！`, background: '#241710', color: '#ffd700' });
            } else {
              Swal.fire({ icon: 'error', title: '保存失敗', text: '保存処理に失敗しました。ブラウザの保存容量が不足している可能性があります（不要な記録を削除してください）。', background: '#241710', color: '#fff' });
            }
          };
          right.appendChild(saveBtn);
        }
      } else {
        // 読込モード
        if (meta) {
          const loadBtn = document.createElement('button');
          loadBtn.className = 'turn-btn';
          loadBtn.style.cssText = 'margin:0; width:auto; padding:5px 16px; font-size:10.5pt; background:linear-gradient(180deg, #d4af37, #9a7b2c); color:#111; font-weight:bold; border-color:#ffd700;';
          loadBtn.textContent = '🚀 この戦況から再開';
          loadBtn.onclick = async () => {
            const res = await Swal.fire({
              title: '戦況再開確認',
              text: `${slot.label}（${meta.yearStr}年 ${meta.seasonName} ${meta.clanName}）の戦況を読み込みますか？ 現在の未保存進行状況は破棄されます。`,
              icon: 'question',
              showCancelButton: true,
              confirmButtonColor: '#d4af37',
              cancelButtonColor: '#7f8c8d',
              confirmButtonText: '再開する',
              cancelButtonText: 'やめる',
              background: '#241710',
              color: '#fff'
            });
            if (!res.isConfirmed) return;
            const loadRes = await this.loadFromSlot(slot.id);
            if (loadRes.success) {
              document.getElementById('saveLoadModal')?.classList.add('hidden');
              document.getElementById('startModal')?.classList.add('hidden');
              Swal.fire({ icon: 'success', title: '戦況再開', text: `${meta.daimyoName}公の覇業を再開しました！`, background: '#241710', color: '#ffd700' });
            } else {
              Swal.fire({ icon: 'error', title: '読込失敗', text: loadRes.message || '読込に失敗しました。', background: '#241710', color: '#fff' });
            }
          };
          right.appendChild(loadBtn);

          // ダウンロードボタン
          const dlBtn = document.createElement('button');
          dlBtn.className = 'turn-btn';
          dlBtn.style.cssText = 'margin:0; width:auto; padding:5px 8px; font-size:10.5pt; background:#2c3e50; border-color:#7f8c8d; color:#ddd;';
          dlBtn.title = 'この記録をJSONファイルとして出力';
          dlBtn.textContent = '📥';
          dlBtn.onclick = () => {
            downloadSaveJson(meta.data);
          };
          right.appendChild(dlBtn);

          // 削除ボタン (手動スロットのみ)
          if (!slot.isAuto) {
            const delBtn = document.createElement('button');
            delBtn.className = 'turn-btn';
            delBtn.style.cssText = 'margin:0; width:auto; padding:5px 8px; font-size:10.5pt; background:#922b21; border-color:#c0392b; color:#fff;';
            delBtn.title = 'この記録を消去';
            delBtn.textContent = '🗑️';
            delBtn.onclick = async () => {
              const res = await Swal.fire({
                title: '削除確認',
                text: `${slot.label} の記録を完全に消去しますか？`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#c0392b',
                cancelButtonColor: '#7f8c8d',
                confirmButtonText: '消去する',
                cancelButtonText: 'やめる',
                background: '#241710',
                color: '#fff'
              });
              if (res.isConfirmed) {
                this.deleteSlot(slot.id);
                this.renderSaveLoadSlots('load');
              }
            };
            right.appendChild(delBtn);
          }
        }
      }

      card.appendChild(right);
      container.appendChild(card);
    });
    // 読込モード：同じダイアログからファイル読込も行えるようにする（JSON入出力タブの読込を呼び出す）
    if (mode === 'load') {
      const fc = document.createElement('div');
      fc.className = 'load-file-card';
      fc.style.cssText = 'background:rgba(0,0,0,0.45); border:1px dashed #775533; border-radius:6px; padding:10px 14px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;';
      fc.innerHTML = '<div style="flex:1; min-width:0; font-size:11pt; color:#e0d8c3;">📤 保存したJSONファイル（別端末の記録など）から再開</div>';
      const fb = document.createElement('button');
      fb.className = 'turn-btn';
      fb.style.cssText = 'margin:0; width:auto; padding:6px 18px; font-size:11pt; background:linear-gradient(180deg, #2980b9, #1b4f72); border-color:#5dade2;';
      fb.textContent = '📂 ファイルを選択して読込';
      fb.onclick = () => document.getElementById('btnTriggerFileImport')?.click();
      fc.appendChild(fb);
      container.appendChild(fc);
    }
  },
};
