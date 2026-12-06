/**
 * @file js/ui/parts/HistoryEvents.js - UIManager から機能別に分割したメソッド群（2個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */
import { formatHistoricalYear, getClanAbility } from '../UIManagerShared.js?v=hcbd6e6f6af';
export const HistoryEventsMethods = {

  // ============================================================================
  // 四季折々の日本美・季節＆天候パーティクルビジュアル (Canvas)
  // ============================================================================,

  showHonnoujiSuccessorSelectModal(ev) {
    const options = (ev && ev.successorOptions) || ((typeof this.historicalSuccessionData === 'function' ? this.historicalSuccessionData(ev && ev.rules ? ev : null) : null) || {}).successorOptions || [];

    let modal = document.getElementById('honnoujiSuccessorModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'honnoujiSuccessorModal';
      modal.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.88); z-index:99999; display:flex; justify-content:center; align-items:center;';
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div style="background:#19120c; border:2px solid #e74c3c; border-radius:8px; width:92%; max-width:760px; max-height:calc(88vh / var(--ui-zoom, 1)); display:flex; flex-direction:column; box-shadow:0 0 40px rgba(231,76,60,0.6); color:#f5eedc; font-family:'Noto Serif JP',serif;">
        <div style="padding:14px 20px; border-bottom:1px solid #78281f; background:linear-gradient(180deg, #3a1510 0%, #1c0a08 100%);">
          <h2 style="margin:0; font-size:16pt; color:#ff6b6b; text-align:center;">❖ 天下動乱・後継勢力の選択 ❖</h2>
          <p style="margin:6px 0 0 0; font-size:11pt; color:#e0d8c3; text-align:center; line-height:1.4;">
            織田信長公の落命により、織田帝国は瞬く間に分裂いたしました。<br>
            以後の乱世を生き抜くため、貴殿が率いる後継勢力を選定してください。
          </p>
          ${this.autoPlayPausedForEvent ? '<p class="event-auto-pause-note" style="margin:8px 0 0 0; font-size:11pt; color:#f5b041; text-align:center;">⏸ オート進行を一時停止しています。後継を選ぶと再開します。</p>' : ''}
        </div>
        <div style="flex:1; overflow-y:auto; padding:16px 20px; display:flex; flex-direction:column; gap:12px;">
          ${options.map(opt => {
            const ab = getClanAbility(opt.clanId) || { military: 75, politics: 75, stratagem: 75 };
            const provCount = this.provinces.filter(p => p.ownerId === opt.clanId).length;
            return `
              <div style="background:rgba(255,255,255,0.04); border:1px solid #5a4638; border-radius:6px; padding:12px 16px; display:flex; justify-content:space-between; align-items:center; gap:12px;">
                <div style="flex:1;">
                  <div style="display:flex; align-items:baseline; gap:10px; margin-bottom:4px;">
                    <strong style="font-size:13pt; color:var(--gold-bright);">${opt.name}</strong>
                    <span style="font-size:10.5pt; color:#e67e22; font-weight:bold;">${opt.title}</span>
                    <span style="font-size:10pt; color:#aaa;">支配: ${provCount}州</span>
                  </div>
                  <div style="font-size:10.5pt; color:#ccc; margin-bottom:4px;">${opt.desc}</div>
                  <div style="font-size:10pt; color:#f9e79f;">
                    能力: 武勇${ab.military} / 内政${ab.politics} / 知略${ab.stratagem}
                  </div>
                </div>
                <div>
                  <button class="btn-choose-successor" data-clan-id="${opt.clanId}" style="background:#922b21; color:#fff; border:1px solid #e74c3c; padding:8px 16px; border-radius:4px; cursor:pointer; font-size:11.5pt; font-weight:bold; white-space:nowrap; transition:0.2s;">この勢力を率いる</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    modal.style.display = 'flex';

    modal.querySelectorAll('.btn-choose-successor').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const clanId = e.currentTarget.dataset.clanId;
        const chosen = options.find(o => o.clanId === clanId);
        modal.style.display = 'none';

        this.executeHonnoujiSuccession(clanId);
        /* 選択後の太鼓・ファンファーレは鳴らさない（2026-10-25） */
        this.music.playTrack(this.getSeasonTrackKey(), false, { seasonReturn: true });

        if (this.autoPlayPausedForEvent || this.isAutoPlay) {
          this.log(`【天下動乱】${chosen.name}が立ち上がり、後継勢力として覇業を開始しました！`, 'important');
          this.updateUI();
          const homeProv = this.getPlayerHomeProvince ? this.getPlayerHomeProvince() : null;
          if (homeProv) this.selectProvince(homeProv.id);
          else {
            const myProvs = this.provinces.filter(p => p.ownerId === this.playerClanId);
            if (myProvs.length > 0) this.selectProvince(myProvs[0].id);
          }
          this.continueAfterHistoricalEvent();
          return;
        }

        Swal.fire({
          title: `❖ 新当主 就任 ❖`,
          html: `
            <div style="text-align:center; padding:10px; font-family:'Noto Serif JP',serif;">
              <p style="font-size:14pt; color:#ffd700; margin-bottom:12px;"><strong>【${chosen.name} 公、天下取りへ名乗りを上げる！】</strong></p>
              <p style="font-size:11.5pt; color:#fff; line-height:1.6;">
                信長公の遺志を継ぎ、あるいは新たな武門の天下を築くため、${chosen.name}公が立ち上がりました！<br>
                山崎・賤ヶ岳の激戦を制し、天下統一を成し遂げてください！
              </p>
            </div>
          `,
          background: '#1c130d',
          color: '#f5eedc',
          confirmButtonText: 'いざ、出陣！',
          confirmButtonColor: '#922b21'
        }).then(() => {
          this.log(`【天下動乱】${chosen.name}が立ち上がり、後継勢力として覇業を開始しました！`, 'important');
          this.updateUI();
          const homeProv = this.getPlayerHomeProvince ? this.getPlayerHomeProvince() : null;
          if (homeProv) {
            this.selectProvince(homeProv.id);
          } else {
            const myProvs = this.provinces.filter(p => p.ownerId === this.playerClanId);
            if (myProvs.length > 0) {
              this.selectProvince(myProvs[0].id);
            }
          }
          this.continueAfterHistoricalEvent();
        });
      });
    });
  },

  showHistoricalEvent(ev) {
    if (this.isVirtualScenario && this.isVirtualScenario()) {
      this.continueAfterHistoricalEvent();
      return;
    }
    this.sealRebellionPair(ev.id);
    const choices = typeof ev.choices === 'function' ? ev.choices(this) : (ev.choices || []);
    if (this.isAutoPlay) this.pauseAutoPlayForEvent();

    const modal = document.getElementById('historyEventModal');
    if (!modal) {
      const choice = choices.find(c => c.isHistorical) || choices[0];
      if (choice) this.applyHistoricalChoice(ev, choice);
      else this.continueAfterHistoricalEvent();
      return;
    }

    if (this.audio && this.audio.playEventChimeExclusive) this.audio.playEventChimeExclusive(); else if (this.audio && this.audio.playEventChime) this.audio.playEventChime(); else this.audio.playEventNotice?.();

    const titleEl = document.getElementById('eventTitle');
    const badgeEl = document.getElementById('eventSeasonBadge');
    const subTitleEl = document.getElementById('eventSubTitle');
    const narrativeEl = document.getElementById('eventNarrative');
    const container = document.getElementById('eventChoicesContainer');

    if (titleEl) titleEl.textContent = ev.title;
    if (badgeEl) badgeEl.textContent = `${formatHistoricalYear(this.year)}年 ${this.seasonNames[this.seasonIdx]}`;
    if (subTitleEl) subTitleEl.textContent = ev.subTitle;
    if (narrativeEl) narrativeEl.textContent = typeof ev.narrative === 'function' ? ev.narrative(this) : ev.narrative;

    if (container) {
      container.innerHTML = '';

      choices.forEach((c, idx) => {
        const card = document.createElement('div');
        card.className = `event-choice-card ${c.isHistorical ? 'historical' : 'if-route'}`;
        card.innerHTML = `
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <span style="font-size: 12pt; font-weight:bold; color:${c.isHistorical ? '#5dade2' : '#f39c12'}; background:rgba(0,0,0,0.5); padding:2px 8px; border-radius:3px;">
                ${c.isHistorical ? '📜 史実の決断' : '⚡ 歴史改変IFルート'}
              </span>
              <span style="font-size: 12pt; color:#aaa;">選択肢 ${idx + 1}</span>
            </div>
            <div style="font-size: 12pt; font-weight:bold; color:#fff; line-height:1.4; margin-bottom:6px;">
              ${c.text}
            </div>
            <div style="font-size: 12pt; color:#ddd; line-height:1.45;">
              <div style="color:#ffd700; margin-bottom:2px;">この選択の効果</div>
              ${c.desc}
              ${this.choiceEffectHtml(c, ev)}
            </div>
          </div>
          <button class="turn-btn" style="margin:8px 0 0 0; padding:6px 12px; font-size: 12pt; background:${c.isHistorical ? 'linear-gradient(180deg, #2980b9, #1b4f72)' : 'linear-gradient(180deg, #d35400, #962d00)'};">
            この決断を断行する
          </button>
        `;

        card.addEventListener('click', () => {
          if (this._eventDecidedId === ev.id) return;
          this._eventDecidedId = ev.id;
          this.applyHistoricalChoice(ev, c);
        });

        container.appendChild(card);
      });
    }

    this._eventDecidedId = null;
    modal.classList.remove('hidden');
  }

  /**
   * 選択イベントの史実ルートで、リンク先データイベントの領地変更が落ちないのを補う。
   * 選択側が既に ownerId を書き換えている／反乱・本能寺専用処理がある場合は触らない。
   */
};
