/**
 * @file js/ui/parts/StartScreen.js - UIManager から機能別に分割したメソッド群（9個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */
import { OpeningMovie } from '../OpeningMovie.js?v=h73d068795f';
import { CLAN_MASTER, DAIMYOS, SCENARIOS, formatHistoricalYear } from '../UIManagerShared.js?v=h73d068795f';
export const StartScreenMethods = {
  formatYear(year = this.year) {
    return formatHistoricalYear(year);
  },

  savedDaimyoName(data) {
    const clanId = data?.playerClanId;
    if (!clanId) return '無名';

    const living = (data.activeOfficers || []).find(o =>
      o && o.clanId === clanId && o.isDaimyo && !o.isDead && !this.looksLikeClanId(o.name)
    );
    if (living) return living.name;

    const last = data.lastDaimyoNames?.[clanId];
    if (!this.looksLikeClanId(last)) return last;

    const scens = (window.SCENARIOS_DATA && window.SCENARIOS_DATA.length > 0) ? window.SCENARIOS_DATA : (SCENARIOS || []);
    const scen = scens.find(s => String(s.id) === String(data.currentScenarioId));
    const playable = scen?.playables?.find(x => x.id === clanId);
    if (playable && !this.looksLikeClanId(playable.name)) return playable.name;

    const master = (window.CLAN_MASTER_DATA || CLAN_MASTER || {})[clanId];
    if (master?.leaders) {
      const curY = Number(data.year || 0);
      const validYears = Object.keys(master.leaders)
        .map(Number)
        .filter(y => !isNaN(y) && y <= curY)
        .sort((a, b) => b - a);
      const dated = validYears.length > 0 ? master.leaders[String(validYears[0])] : '';
      if (!this.looksLikeClanId(dated)) return dated;
      if (!this.looksLikeClanId(master.leaders.default)) return master.leaders.default;
    }

    const template = DAIMYOS.find(x => x.id === clanId);
    if (template && !this.looksLikeClanId(template.name)) return template.name;
    if (master?.family && !this.looksLikeClanId(master.family)) {
      return String(master.family).replace(/軍$/, '');
    }
    return '大名';
  },

  // 人名には「公」。家名・朝廷名（河内源氏、平安朝廷など）には付けない。
  // 「源義家」のように名が「家」で終わる人物は人名として扱う。,

  savedDaimyoLabel(data, name) {
    const clanId = data?.playerClanId;
    const labels = new Set();
    const master = (window.CLAN_MASTER_DATA || CLAN_MASTER || {})[clanId];
    if (master?.family) labels.add(String(master.family));
    const scens = (window.SCENARIOS_DATA && window.SCENARIOS_DATA.length > 0) ? window.SCENARIOS_DATA : (SCENARIOS || []);
    const scen = scens.find(s => String(s.id) === String(data?.currentScenarioId));
    const playable = scen?.playables?.find(x => x.id === clanId);
    if (playable?.clan) labels.add(playable.clan);
    if (labels.has(name) || /(氏|朝廷|幕府|政府|衆|党)$/.test(name || '')) return name;
    return `${name}公`;
  },

  // 自動セーブ・複数スロットデータの確認と再開UI,

  checkResumeSaveData() {
    // 「記録読込」ボタン：前回の戦況から再開・記録枠・ファイル読込を一つの読込ダイアログで提供
    const loadBtn = document.getElementById('openLoadDialogBtn');
    if (loadBtn) loadBtn.onclick = () => { this.checkResumeSaveData._refresh?.(); this.openSaveLoadModal('load'); };

    // オートセーブおよび各スロットから最新のセーブデータを探索（読込ダイアログ先頭の「前回の戦況から再開」に使う）
    const findLatest = () => {
      let latestData = null, latestTime = 0;
      const slots = (typeof window !== 'undefined' && window.SAVE_SLOTS) || [
        { id: 'auto', key: 'sengoku_save_data', label: '自動保存' },
        { id: 'slot1', key: 'sengoku_save_slot_1', label: '手動記録枠 壱' },
        { id: 'slot2', key: 'sengoku_save_slot_2', label: '手動記録枠 弐' },
        { id: 'slot3', key: 'sengoku_save_slot_3', label: '手動記録枠 参' },
        { id: 'slot4', key: 'sengoku_save_slot_4', label: '手動記録枠 四' },
        { id: 'slot5', key: 'sengoku_save_slot_5', label: '手動記録枠 五' }
      ];
      slots.forEach(s => {
        try {
          const raw = localStorage.getItem(s.key);
          if (raw) {
            const d = JSON.parse(raw);
            const t = d.savedAt ? new Date(d.savedAt).getTime() : 1;
            if (t >= latestTime) { latestTime = t; latestData = d; }
          }
        } catch (e) {}
      });
      this._latestResumeData = latestData;
      this._latestResumeSummary = '';
      if (!latestData) return;
      try {
        const provs = latestData.provincesDelta || latestData.provinces || [];
        const myProvs = provs.filter(p => p.ownerId === latestData.playerClanId);
        const daimyoLabel = this.savedDaimyoLabel(latestData, this.savedDaimyoName(latestData));
        const seasonName = (window.SEASON_NAMES || ['春', '初夏', '盛夏', '秋', '冬'])[latestData.seasonScheme === 5 ? (latestData.seasonIdx || 0) : (window.legacySeasonIdxToNew ? window.legacySeasonIdxToNew(latestData.seasonIdx) : (latestData.seasonIdx || 0))];
        const totalCount = provs.length || ((window.PROVINCES_DATA && window.PROVINCES_DATA.length) || 77);
        this._latestResumeSummary = `${formatHistoricalYear(latestData.year)}年 ${seasonName} / ${daimyoLabel}（支配: ${myProvs.length}/${totalCount}州 / 兵力: ${myProvs.reduce((a,c)=>a+(c.troops || 0),0).toLocaleString()}人）`;
      } catch (e) {
        console.warn('Invalid save data:', e);
      }
    };
    this.checkResumeSaveData._refresh = findLatest;
    findLatest();
  },

  // 読込ダイアログ先頭：前回の戦況（最新の記録）から再開するカード
  _renderResumeLatestCard(container) {
    this.checkResumeSaveData._refresh?.();
    const data = this._latestResumeData;
    if (!data) return;
    const card = document.createElement('div');
    card.className = 'resume-latest-card';
    card.style.cssText = 'background:linear-gradient(90deg, rgba(27,79,114,0.9), rgba(41,128,185,0.9)); border:2px solid #5dade2; border-radius:6px; padding:10px 14px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;';
    const info = document.createElement('div');
    info.style.cssText = 'flex:1; min-width:0; font-size:11.5pt; color:#d4e6f1;';
    info.innerHTML = `<div style="font-weight:bold; color:#fff;">▶ 前回の戦況から再開</div><div style="font-size:10.5pt; margin-top:2px;">${this._latestResumeSummary || ''}</div>`;
    const btn = document.createElement('button');
    btn.className = 'turn-btn';
    btn.id = 'resumeSaveBtn';
    btn.style.cssText = 'margin:0; width:auto; padding:6px 18px; font-size:11pt; background:linear-gradient(180deg, #27ae60, #1e8449); border-color:#2ecc71;';
    btn.textContent = '前回の戦況から再開';
    btn.onclick = async () => {
      try {
        await this.loadGameData(data);
        document.getElementById('saveLoadModal')?.classList.add('hidden');
        document.getElementById('startModal')?.classList.add('hidden');
      } catch (err) {
        Swal.fire({ icon: 'error', title: '読込失敗', text: '戦況を復元できませんでした。もう一度お試しください。', background: '#241710', color: '#fff' });
      }
    };
    card.appendChild(info); card.appendChild(btn);
    container.appendChild(card);
  },

  // シナリオ切替,

  renderStartModal() {
    this.updateDiffBadge();
    document.querySelectorAll('.diff-option-btn[data-diff]').forEach(b => {
      b.classList.toggle('selected', b.dataset.diff === this.currentDifficulty);
    });
    document.querySelectorAll('.diff-option-btn[data-coalition-toggle]').forEach(b => {
      b.classList.toggle('selected', !!this.coalitionEnabled);
    });

    // 多重登録防止: イベントリスナーは親コンテナへのイベントデリゲーションで初回のみ登録
    if (!this._startModalDelegated) {
      this._startModalDelegated = true;

      const selectedEra = Array.from(document.querySelectorAll('.scenario-btn'))
        .find(btn => btn.dataset.scenId === this.currentScenarioId)?.dataset.era;
      this.preSengokuOpen = ['ancient', 'genpei_kamakura', 'muromachi'].includes(selectedEra);
      this.postSengokuOpen = selectedEra === 'edo_bakumatsu';
      this.updateScenarioTabsAndList();
      const modal = document.getElementById('startModal');
      if (modal) {
        modal.addEventListener('click', (e) => {
          // 0. オープニングムービー鑑賞ボタン (武将風雲録風 HTML Canvas絵巻)
          const opBtn = e.target.closest('#startOpeningMovieBtn');
          if (opBtn) {
            this.playOpeningMovie();
            return;
          }

          // 0.5 乱世より前／乱世より後 まとめボタン
          const cushionBtn = e.target.closest('.era-cushion-btn');
          if (cushionBtn) {
            if (cushionBtn.id === 'btnCushionPre') {
              this.preSengokuOpen = !this.preSengokuOpen;
              if (this.preSengokuOpen) this.postSengokuOpen = false;
            } else if (cushionBtn.id === 'btnCushionPost') {
              this.postSengokuOpen = !this.postSengokuOpen;
              if (this.postSengokuOpen) this.preSengokuOpen = false;
            }
            this.updateScenarioTabsAndList({ scrollToTop: true });
            if (this.audio && this.audio.playHyoshigi) {
              this.audio.playHyoshigi();
            }
            return;
          }

          // 1. 時代タブ
          const tab = e.target.closest('.era-tab-btn');
          if (tab) {
            const wasActive = tab.classList.contains('active');
            document.querySelectorAll('.era-tab-btn').forEach(t => t.classList.remove('active'));
            if (!wasActive) {
              tab.classList.add('active');
            }
            this.updateScenarioTabsAndList();
            if (this.audio && this.audio.playHyoshigi) {
              this.audio.playHyoshigi();
            }
            return;
          }

          // 2. シナリオ選択ボタン
          const scenBtn = e.target.closest('.scenario-btn');
          if (scenBtn && scenBtn.dataset.scenId) {
            this.switchScenario(scenBtn.dataset.scenId);
            if (this.audio && this.audio.playHyoshigi) {
              this.audio.playHyoshigi();
            }
            return;
          }

          // 3. 難易度選択ボタン
          const diffBtn = e.target.closest('.diff-option-btn[data-diff]');
          if (diffBtn) {
            document.querySelectorAll('.diff-option-btn[data-diff]').forEach(b => b.classList.remove('selected'));
            diffBtn.classList.add('selected');
            this.currentDifficulty = diffBtn.dataset.diff;
            this.updateDiffBadge();
            if (this.audio && this.audio.playHyoshigi) {
              this.audio.playHyoshigi();
            }
            this.showDifficultyInfoDialog(diffBtn);
            return;
          }
          // 3.5 包囲網オン／オフ切替ボタン
          const coalBtn = e.target.closest('.diff-option-btn[data-coalition-toggle]');
          if (coalBtn) {
            this.coalitionEnabled = !this.coalitionEnabled;
            document.querySelectorAll('.diff-option-btn[data-coalition-toggle]').forEach(b => {
              b.classList.toggle('selected', this.coalitionEnabled);
            });
            if (this.audio && this.audio.playHyoshigi) {
              this.audio.playHyoshigi();
            }
            return;
          }

          // 4. ゲーム開始ボタン (AudioContext を確実に resume)
          const startBtn = e.target.closest('#startGameBtn');
          if (startBtn) {
            if (this.music) {
              this.music.init();
              if (this.music.ctx && this.music.ctx.state === 'suspended') {
                this.music.ctx.resume().catch(() => {});
              }
            }
            this.startGame();
            return;
          }

          // 5. 天下観戦（成り行きを見守る）ボタン
          const specBtn = e.target.closest('#startSpectatorBtn');
          if (specBtn) {
            this.startSpectatorMode();
            return;
          }
        });
      }

      // 大名詳細ポップアップ内のデリゲーション
      const popup = document.getElementById('daimyoPopup');
      if (popup) {
        popup.addEventListener('click', (e) => {
          if (e.target.closest('#daimyoPopupStartBtn')) {
            popup.classList.add('hidden');
            if (this.music) {
              this.music.init();
              if (this.music.ctx && this.music.ctx.state === 'suspended') {
                this.music.ctx.resume().catch(() => {});
              }
            }
            this.startGame();
          } else if (e.target.closest('#daimyoPopupCloseBtn') || e.target.closest('#daimyoPopupCancelBtn') || e.target === popup) {
            popup.classList.add('hidden');
          }
        });
      }
    }

    this.switchScenario(this.currentScenarioId);
  },

  /**
   * 戦国天下統一伝 オープニング絵巻ムービーを再生 (信長の野望 武将風雲録風)
   */
  // 難易度の説明ダイアログ（選択後に表示し、「閉じる」で選択画面へ戻る）
  showDifficultyInfoDialog(btn) {
    const key = btn.dataset.diff;
    const info = {
      relaxed:{ name: '初級・安泰の世', lines: ['大名ごとの基準値に金+1,200／兵糧+1,500', '自勢力の兵糧収入二倍', '敵方AIの兵力増加を25%抑える', 'はじめてでも余裕を持って遊べる難易度'] },
      easy:   { name: '中級・天下泰平', lines: ['大名ごとの基準値に金+650／兵糧+850', '遊びやすさを重視した難易度'] },
      normal: { name: '上級・群雄割拠', lines: ['大名ごとの基準値に金+150／兵糧+200', '歯ごたえのある難易度'] }
    }[key];
    if (!info) return;
    const html = `<ul style="text-align:left; margin:0 auto; padding-left:1.2em; font-size:12pt; line-height:1.8; color:#f0e6d0;">${info.lines.map(l => `<li>${l}</li>`).join('')}</ul>`;
    if (typeof Swal !== 'undefined' && Swal.fire) {
      Swal.fire({ title: `難易度【${info.name}】`, html, confirmButtonText: '閉じる', confirmButtonColor: '#9a7b2c', background: '#241710', color: '#ffd700' });
    } else {
      alert(`難易度【${info.name}】\n` + info.lines.join('\n'));
    }
  },

  updateScenarioTabsAndList({ scrollToTop = false } = {}) {
    const preOpen = !!this.preSengokuOpen;
    const postOpen = !!this.postSengokuOpen;

    const group = document.getElementById('scenarioSelectorGroup');
    if (group) {
      group.classList.toggle('mode-pre-sengoku', preOpen);
      group.classList.toggle('mode-post-sengoku', postOpen);
    }

    // 1. クッションボタンの表示・開閉状態更新（シンプル表示）
    const preBtn = document.getElementById('btnCushionPre');
    if (preBtn) {
      preBtn.setAttribute('aria-expanded', preOpen ? 'true' : 'false');
      preBtn.classList.toggle('open', preOpen);
      const icon = preBtn.querySelector('.cushion-icon');
      if (icon) icon.textContent = preOpen ? '▼' : '▶';
      const note = preBtn.querySelector('.cushion-note');
      if (note) note.textContent = '';
    }
    const postBtn = document.getElementById('btnCushionPost');
    if (postBtn) {
      postBtn.setAttribute('aria-expanded', postOpen ? 'true' : 'false');
      postBtn.classList.toggle('open', postOpen);
      const icon = postBtn.querySelector('.cushion-icon');
      if (icon) icon.textContent = postOpen ? '▼' : '▶';
      const note = postBtn.querySelector('.cushion-note');
      if (note) note.textContent = '';
    }

    // 2. 時代タブの連動表示・非表示
    // 乱世より前モード時: 古代・平安、源平・鎌倉、室町の3つに絞る
    // 乱世より後モード時: 泰平・幕末のみに絞る
    // 通常時（どちらも閉）: 戦国乱世、天下統一のみ表示
    document.querySelectorAll('#scenarioEraTabs .era-tab-btn').forEach(tab => {
      const era = tab.dataset.era;
      if (preOpen) {
        tab.style.display = ['ancient', 'genpei_kamakura', 'muromachi'].includes(era) ? '' : 'none';
      } else if (postOpen) {
        tab.style.display = (era === 'edo_bakumatsu') ? '' : 'none';
      } else {
        tab.style.display = ['sengoku_climax', 'unification'].includes(era) ? '' : 'none';
      }
    });

    // 非表示になったタブが active だった場合は解除
    const activeTab = document.querySelector('.era-tab-btn.active');
    if (activeTab && activeTab.style.display === 'none') {
      activeTab.classList.remove('active');
    }
    // 現在選択されている時代タブ
    const curActive = document.querySelector('.era-tab-btn.active');
    const targetEra = curActive ? curActive.dataset.era : null;

    // 3. シナリオボタンの表示・非表示（乱世より前・乱世より後で対称に挙動統一）
    document.querySelectorAll('.scenario-btn').forEach(btn => {
      const era = btn.dataset.era;
      const isPre = (era === 'ancient' || era === 'genpei_kamakura' || era === 'muromachi');
      const isPost = (era === 'edo_bakumatsu');
      const isSengoku = (era === 'sengoku_climax' || era === 'unification' || era === 'virtual');

      // 乱世より前モード時: 前シナリオのみ表示、戦国・後は非表示
      if (preOpen) {
        if (!isPre) {
          btn.style.display = 'none';
          return;
        }
      } else if (isPre) {
        btn.style.display = 'none';
        return;
      }

      // 乱世より後モード時: 後シナリオのみ表示、戦国・前は非表示
      if (postOpen) {
        if (!isPost) {
          btn.style.display = 'none';
          return;
        }
      } else if (isPost) {
        btn.style.display = 'none';
        return;
      }

      // 通常時（前も後も閉）で戦国シナリオの場合
      if (!preOpen && !postOpen && isSengoku) {
        if (targetEra && targetEra !== 'all') {
          btn.style.display = (era === targetEra) ? '' : 'none';
        } else {
          btn.style.display = '';
        }
        return;
      }

      // フィルター適用
      if (targetEra && targetEra !== 'all') {
        btn.style.display = (era === targetEra) ? '' : 'none';
      } else {
        btn.style.display = '';
      }
    });

    // 4. クッションボタン自体の表示制御
    if (preBtn) {
      if (postOpen) {
        preBtn.style.display = 'none';
      } else {
        preBtn.style.display = (!targetEra || ['ancient', 'genpei_kamakura', 'muromachi', 'sengoku_climax'].includes(targetEra)) ? '' : 'none';
      }
    }
    if (postBtn) {
      if (preOpen) {
        postBtn.style.display = 'none';
      } else {
        postBtn.style.display = (!targetEra || ['unification', 'edo_bakumatsu'].includes(targetEra)) ? '' : 'none';
      }
    }

    // スクロールコンテナのスクロール位置を最上部に合わせる
    if (scrollToTop) {
      const container = document.querySelector('.sl-scen-body') || document.querySelector('.scenario-selector-container');
      if (container) {
        container.scrollTop = 0;
      }
    }

    if (window.SengokuStartLayout && window.SengokuStartLayout.refresh) {
      window.SengokuStartLayout.refresh();
    }
  },
  playOpeningMovie() {
    if (!this.openingMovie) {
      this.openingMovie = new OpeningMovie({
        music: this.music || window.sengokuMusic,
        onClose: () => {
          // オープニング終了時のハンドラ
          console.info('[UIManager] オープニング絵巻を終了しました');
        }
      });
    }
    this.openingMovie.start();
  },
};
