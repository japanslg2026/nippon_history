/**
 * @file js/ui/parts/Jukebox.js - UIManager から機能別に分割したメソッド群（4個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */
export const JukeboxMethods = {

  // ============================================================================
  // 戦国管弦楽 響宴録 (ジュークボックス・サウンドテスト) UI制御
  // ============================================================================,

  initMusicJukeboxUI() {
    const modal = document.getElementById('musicJukeboxModal');
    if (!modal) return;

    // 開く関数
    const openJukebox = () => {
      this.pauseAutoPlayForScreen?.('音楽・音量設定の表示');
      this.music.init();
      modal.classList.remove('hidden');
      this.updateJukeboxDisplay();
      try { this.audio.playDecision?.(); } catch(e) {}
    };

    // 閉じる関数
    const closeJukebox = () => {
      modal.classList.add('hidden');
      try { this.audio.playCancel?.(); } catch(e) {}
    };

    document.getElementById('openJukeboxBtn')?.addEventListener('click', openJukebox);

    document.getElementById('closeJukeboxBtn')?.addEventListener('click', closeJukebox);
    document.getElementById('closeJukeboxBtn2')?.addEventListener('click', closeJukebox);

    // コントロールボタン
    document.getElementById('jbPrevBtn')?.addEventListener('click', () => {
      this.music.playPrevTrack();
      this.updateJukeboxDisplay();
      try { this.audio.playDecision?.(); } catch(e) {}
    });

    document.getElementById('jbNextBtn')?.addEventListener('click', () => {
      this.music.playNextTrack();
      this.updateJukeboxDisplay();
      try { this.audio.playDecision?.(); } catch(e) {}
    });

    document.getElementById('jbPlayPauseBtn')?.addEventListener('click', () => {
      this.music.toggleBgm();
      this.updateJukeboxDisplay();
    });

    // スライダー連動
    document.getElementById('jbMasterVol')?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.music.setVolume(val);
      const mainSlider = document.getElementById('volumeSlider');
      if (mainSlider) mainSlider.value = val;
    });

    document.getElementById('jbBgmVol')?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.music.setBgmVolume(val);
    });

    document.getElementById('jbSeVol')?.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      this.music.setSeVolume(val);
    });

    // 効果音 ON/OFF（BGM とは別。localStorage に保存、既定 ON）
    const seCheck = document.getElementById('jbSeEnabledCheck');
    const syncSeControls = () => {
      const on = !this.music.isSeMuted;
      if (seCheck) seCheck.checked = on;
      const lbl = document.getElementById('jbSeEnabledLabel');
      if (lbl) lbl.textContent = on ? '効果音 ON' : '効果音 OFF';
      const seVol = document.getElementById('jbSeVol');
      if (seVol) {
        seVol.value = this.music.seVolume;
        seVol.disabled = !on;
      }
    };
    seCheck?.addEventListener('change', (e) => {
      this.music.setSeEnabled(e.target.checked);
      if (this.audio && this.audio !== this.music && this.audio.setSeEnabled) this.audio.setSeEnabled(e.target.checked);
      syncSeControls();
    });

    // 大名専用曲優先チェックボックス
    const daimyoCb = document.getElementById('jbDaimyoModeCheck');
    if (daimyoCb) {
      daimyoCb.checked = this.music.daimyoBgmEnabled;
      daimyoCb.addEventListener('change', (e) => {
        this.music.daimyoBgmEnabled = e.target.checked;
        if (!this.inBattle) {
          this.music.playTrack(this.getSeasonTrackKey(), true);
          this.updateJukeboxDisplay();
        }
      });
    }

    // 4大カテゴリ別 楽曲選曲リストの生成
    this.renderJukeboxTrackList();

    // SE試聴グリッドの生成
    this.renderJukeboxSeGrid();
  },

  renderJukeboxTrackList() {
    const container = document.getElementById('jbTrackListContainer');
    if (!container) return;
    container.innerHTML = '';

    const categories = [
      {
        title: '🌸【四季・天下創世の情景】',
        tracks: ['op', 'spring', 'summer', 'autumn', 'winter']
      },
      {
        title: '🏯【英傑大名 専用交響詩】',
        tracks: ['oda', 'takeda', 'uesugi', 'date', 'mori_choso', 'shimazu', 'hojo']
      },
      {
        title: '⚔️【合戦・決戦・激突】',
        tracks: ['battle', 'battle_intense', 'siege', 'march', 'advantage', 'crisis']
      },
      {
        title: '📜【歴史・天下泰平・鎮魂】',
        tracks: ['event', 'shogun', 'tea', 'diplomacy', 'victory', 'tragedy']
      }
    ];

    categories.forEach(cat => {
      const group = document.createElement('div');
      group.className = 'jb-category-group';

      const titleEl = document.createElement('div');
      titleEl.className = 'jb-category-title';
      titleEl.textContent = cat.title;
      group.appendChild(titleEl);

      const grid = document.createElement('div');
      grid.className = 'jb-track-grid';

      cat.tracks.forEach(trackId => {
        const trk = this.music.tracks[trackId];
        if (!trk) return;

        const card = document.createElement('div');
        card.className = `jb-track-card ${this.music.currentTrack === trackId ? 'active' : ''}`;
        card.dataset.trackId = trackId;

        card.innerHTML = `
          <div class="jb-track-card-info">
            <div class="jb-track-card-name">🎵 ${trk.name}</div>
            <div class="jb-track-card-genre">${trk.genre || ''}</div>
          </div>
          <span class="jb-track-play-badge" style="font-size: 10pt; color: var(--gold-bright);"><span class="jb-play-badge-pc">▶ 演奏</span><span class="jb-play-badge-sp">▶</span></span>
        `;

        card.addEventListener('click', () => {
          this.music.playTrack(trackId, true);
          this.updateJukeboxDisplay();
          try { this.audio.playDecision?.(); } catch(e) {}
        });

        grid.appendChild(card);
      });

      group.appendChild(grid);
      container.appendChild(group);
    });
  },

  renderJukeboxSeGrid() {
    const grid = document.getElementById('jbSeGrid');
    if (!grid) return;
    grid.innerHTML = '';

    // ゲーム中で実際に鳴る効果音だけ（2026-10-25 sfx39）
    const seItems = [
      { label: '📯 陣中法螺貝', action: () => this.audio.playHoragai?.(1.0) },
      { label: '🪵 拍子木', action: () => this.audio.playHyoshigi?.() },
      { label: '🥁 締太鼓連打', action: () => this.audio.playTaiko?.(1.2) },
      { label: '🥁 地鳴り大太鼓', action: () => this.audio.playWadaikoSound?.() },
      { label: '🔔 大銅鑼・梵鐘', action: () => this.audio.playDoraSound?.() },
      { label: '🎺 祝賀ファンファーレ', action: () => this.audio.playFanfare?.() },
      { label: '👑 大将軍特大凱歌', action: () => this.audio.playGrandFanfare?.() },
      { label: '⚔️ 抜刀・白刃火花', action: () => this.audio.playSword?.() },
      { label: '⚔️ 乱戦', action: () => this.audio.playGachaGacha?.() },
      { label: '💥 火縄銃隊一斉射', action: () => this.audio.playTeppo?.() },
      { label: '🏹 弓矢隊斉射', action: () => this.audio.playArrow?.() },
      { label: '🥷 調略', action: () => this.audio.playSlash?.() },
      { label: '🌾 内政', action: () => this.audio.playDomesticSound?.() },
      { label: '🔨 軍備', action: () => this.audio.playMilitarySound?.() },
      { label: '🎌 勝鬨・全軍凱歌', action: () => this.audio.playKachi?.() },
      { label: '🔥 大名奥義', action: () => this.audio.playOugiVoiceSe?.() },
      { label: '⚡ 運命の劇的ヒット', action: () => this.audio.playEventNotice?.() }
    ];

    seItems.forEach(item => {
      const btn = document.createElement('button');
      btn.className = 'jb-se-btn';
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        try { item.action(); } catch(e) {}
      });
      grid.appendChild(btn);
    });
  },

  updateJukeboxDisplay() {
    const curTrk = this.music.getCurrentTrackInfo();
    if (!curTrk) return;

    // 現在曲のタイトル・ジャンル・解説
    const titleEl = document.getElementById('jbTrackTitle');
    const genreEl = document.getElementById('jbTrackGenre');
    const descEl = document.getElementById('jbTrackDesc');
    const playPauseBtn = document.getElementById('jbPlayPauseBtn');
    const eqVis = document.getElementById('jbEqVisualizer');
    const badge = document.getElementById('bgmTitleBadge');

    if (titleEl) titleEl.textContent = curTrk.name;
    if (genreEl) genreEl.textContent = curTrk.genre || '';
    if (descEl) descEl.textContent = curTrk.desc || '';

    if (playPauseBtn) {
      const isMuted = this.music.isBgmMuted; const icon = isMuted ? '▶' : '⏸'; const text = isMuted ? ' 再生' : ' 停止'; playPauseBtn.innerHTML = `<span class="jb-play-icon">${icon}</span><span class="jb-play-text-pc">${text}</span>`;
    }

    if (eqVis) {
      if (this.music.isBgmMuted) {
        eqVis.classList.add('paused');
      } else {
        eqVis.classList.remove('paused');
      }
    }

    if (badge) {
      badge.textContent = this.music.isBgmMuted ? '🔇 BGM: 停止' : `🎵 ${curTrk.name}`;
    }

    // カードの active クラス更新
    document.querySelectorAll('.jb-track-card').forEach(card => {
      if (card.dataset.trackId === this.music.currentTrack) {
        card.classList.add('active');
      } else {
        card.classList.remove('active');
      }
    });
  },
};
