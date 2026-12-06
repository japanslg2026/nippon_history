/**
 * @file js/ui/parts/Ending.js - UIManager から機能別に分割したメソッド群（2個）
 * UIManager.js が SengokuGame に合成する。内容は分割前と同一。
 */
import { DAIMYO_EPILOGUES, triggerCelebrationConfetti } from '../UIManagerShared.js?v=hcbd6e6f6af';
export const EndingMethods = {

  startEndingRoll(isShogunRoute = false) {
    if (this.isShogunEndingAllowed && !this.isShogunEndingAllowed()) {
      isShogunRoute = false;
    }
    const rollModal = document.getElementById('endingRollModal');
    if (!rollModal) return;

    // オーケストラBGM演奏開始！
    this.music.playTrack('victory');
    triggerCelebrationConfetti();

    // 桜吹雪Canvasアニメーション開始
    this.initEndingSakura();

    // 背景に大名の家紋透かしを設定
    const kamonContainer = document.getElementById('endingKamonBackdrop');
    if (kamonContainer && this.playerClanId) {
      kamonContainer.innerHTML = `
        <svg viewBox="0 0 100 100" style="width:100%; height:100%; filter: drop-shadow(0 0 20px rgba(255,215,0,0.4));">
          <use href="#${this.getClanKamonId ? this.getClanKamonId(this.playerClanId) : `kamon-${this.playerClanId}`}"></use>
        </svg>
      `;
    }

    // エンドロールのコンテンツ生成
    // 統一した時点の当主・家名を使う（家督相続後の当主、改めた家名）（ui_fixed12）
    const uniHead = this.syncPlayerHeadAtUnification ? this.syncPlayerHeadAtUnification() : { clanName: this.playerDaimyo?.clan || '武家', daimyoName: this.playerDaimyo?.name || '当主', headChanged: false };
    const headChanged = uniHead.headChanged;
    const clanName = uniHead.clanName;
    const daimyoName = uniHead.daimyoName;
    const myProvs = this.provinces.filter(p => p.ownerId === this.playerClanId);
    const scenYear = this.getScenarioYear ? this.getScenarioYear() : Number(this.year || 1560);
    const isShogun = isShogunRoute && (!this.isShogunEndingAllowed || this.isShogunEndingAllowed());

    const defaultRegime = isShogun
      ? `${clanName}幕府・天下泰平の新体制`
      : (scenYear >= 1868 ? `${clanName}新政府・近代国家の新体制` : `${clanName}政権・天下泰平の新体制`);

    // 当主が開始時から代わっていれば、開始時の当主を前提にした家別エピローグは使わない（ui_fixed12）
    const ep = (!headChanged && DAIMYO_EPILOGUES[this.playerClanId]) || {
      regime: defaultRegime,
      capital: `${daimyoName}公の居城（京洛ならびに天下の要衝）`,
      pillar1: scenYear <= 801
        ? '大いなる和の規範を敷き、私闘を禁じ民百姓が安心して暮らせる法と秩序を整えた。'
        : (scenYear >= 1868 ? '四民平等の原則を貫き、国民の権利を守り法の下の公正な統治を確立した。' : '万民の生業を安堵し、武力による横暴を厳禁とする徳政令と武家諸法度を敷いた。'),
      pillar2: scenYear >= 1868
        ? '近代産業の振興と交通網の整備を全国で推進し、国力富強の礎を築いた。'
        : '新田開拓と街道・河川の整備を全国で推進し、飢饉なき豊かな国づくりを成し遂げた。',
      pillar3: '諸大名との和睦と公正な統治を確立し、百余年にわたる乱世の争乱を永遠に終焉させた。',
      future10: '【統一後十年：礎の時代】天下普請と新法度の敷設。荒廃した山河が蘇り、民百姓の安穏な耕作が戻った。',
      future50: '【統一後五十年：文化と産業の開花】二代・三代へと政権が継承され、街道と港湾が結ばれ空前の好景気を迎えた。',
      future100: '【統一後百年〜近代へ：悠久の泰平】百年の平和が人々の心を潤し、夜も戸を鎖さぬ世界無比の平和国家が完成した。',
      historianQuote: '『乱世の塗炭の苦しみから人々を救い出し、永遠の泰平を築いたその英名は、未来永劫語り継がれるであろう』'
    };

    const totalProvs = this.provinces?.length || (window.PROVINCES_DATA ? window.PROVINCES_DATA.length : 77);
    const toKanjiFn = (typeof toKanjiNumber === 'function') ? toKanjiNumber : (window.toKanjiNumber || (n => `${n}`));
    const kanjiProvs = toKanjiFn(totalProvs);
    const titlePrefix = isShogun ? '朝廷勅許・征夷大将軍就任' : `日本全${kanjiProvs}州（全${totalProvs}州）完全平定`;
    const titleMain = isShogun ? `${clanName}幕府 開府創世録` : '天下統一・不滅の大覇業録';

    // 天下静謐の大綱（泰平の法制・仁政）
    let peaceEdicts;
    if (scenYear <= 801) {
      peaceEdicts = [
        { title: '大和建国・万民安撫', desc: '戦乱の荒波を鎮め、すべての民が安らかに暮らせる大いなる和の国を確立。' },
        { title: '官道整備・交易振興', desc: '諸国を結ぶ官道を拓き、各地の物産と文化の交流を促して国力を高める。' },
        { title: '律令遵法・公正の治', desc: '私利私闘を排し、公平無私の規範と信義に基づく大いなる政道を敷く。' },
        { title: '治水開拓・美田創出', desc: '大河の治水と新田の開発を推し進め、飢饉なき豊かな実りある国土を築く。' }
      ];
    } else if (scenYear >= 1868) {
      peaceEdicts = [
        { title: '四民平等・万民安堵', desc: '旧来の身分制を排し、すべての民が誇りと活力を発揮できる近代国家を確立。' },
        { title: '殖産興業・文明開化', desc: '近代産業と交通・通信網を全国に張り巡らせ、世界の列強に伍する富国を推進。' },
        { title: '立憲法治・信義の天下', desc: '法の下の平等を定め、国民の信義と公正に基づく近代立憲政治の基礎を築く。' },
        { title: '四海静謐・治水開拓', desc: '国土の保全と近代土木技術による開墾を進め、万民が安穏に暮らせる社会を実現。' }
      ];
    } else {
      peaceEdicts = [
        { title: '兵農分離・万民安堵', desc: '武士は武と徳を修めて治安を護り、農民は耕作に専念する盤石の秩序を確立。' },
        { title: '五街道整備・楽市楽座', desc: '関所を撤廃し諸国の交易を奨励。街道と宿場町が賑わい、豊かな文化が花開く。' },
        { title: '武家諸法度・信義の天下', desc: '私闘や横暴を厳禁とし、公明正大なる法治と信義に基づく泰平の政道を敷く。' },
        { title: '四海静謐・治水開墾', desc: '大河川の治水と新田開発を全国で推進し、飢饉なき豊かな美田を後世へ遺す。' }
      ];
    }

    const edictsHtml = peaceEdicts.map(e => `
      <div style="background:rgba(212,175,55,0.08); border:1px solid #775533; border-radius:6px; padding:14px 18px; text-align:left;">
        <div style="font-size:12.5pt; color:#ffd700; font-weight:bold; margin-bottom:6px;">❖ ${e.title}</div>
        <div style="font-size: 12pt; color:#e0d8c3; line-height:1.7;">${e.desc}</div>
      </div>
    `).join('');

    const contentEl = document.getElementById('endingRollContent');
    if (contentEl) {
      contentEl.innerHTML = `
        <!-- 題字 -->
        <div style="margin-bottom: 70px;">
          <div style="font-size: 14pt; color: #d4af37; letter-spacing: 8px; margin-bottom: 12px;">❖ ${titlePrefix} ❖</div>
          <div style="font-size: 32pt; font-weight: bold; color: #fff; text-shadow: 0 0 30px rgba(255,215,0,0.9); letter-spacing: 6px; margin-bottom: 16px;">
            ${titleMain}
          </div>
          <div style="font-size: 22pt; color: #ffd700; font-weight: bold;">
            ${isShogun ? `初代征夷大将軍 ${daimyoName}` : `天下統一覇者 ${daimyoName}`}
          </div>
          <div style="font-size: 13pt; color: #aaa; margin-top: 8px;">
            ${clanName} ${isShogun ? '宗家' : ''}
          </div>
        </div>

        <!-- 第一幕：大平定の記録 -->
        <div style="margin-bottom: 80px; padding: 24px; border-top: 1px solid #664422; border-bottom: 1px solid #664422; background: rgba(0,0,0,0.4); border-radius: 8px;">
          <div style="font-size: 15pt; color: #ffd700; font-weight: bold; margin-bottom: 14px; letter-spacing: 4px;">
            【第一幕：天下統一の軌跡】
          </div>
          <p style="font-size: 12.5pt; color: #eee; max-width: 680px; margin: 0 auto 16px auto; line-height: 2.2; text-indent: 1.5em;">
            時に${window.formatYearWithEra ? window.formatYearWithEra(this.year) : (this.year < 0 ? '紀元前' + Math.abs(this.year) : '西暦' + this.year)}年 ${this.seasonNames[this.seasonIdx]}。百余年にわたり幾多の英傑が夢見ながらも果たすことの叶わなかった天下静謐の誓いが、ここに結実せり。
            北の蝦夷松前から南の薩摩大隅に至るまで、戦禍の煙はことごとく消え去り、日の本全土に満開の桜と民の歓喜が満ち溢れた。
          </p>
          <div style="font-size: 12pt; color: #ffdd88; margin-top: 10px;">
            激闘戦歴: ${this.stats.battlesWon}勝 (${this.stats.battlesFought}戦) ｜ 領有州国: ${myProvs.length}州 ｜ 軍勢総員: ${myProvs.reduce((acc, p) => acc + p.troops, 0).toLocaleString()}名
          </div>
        </div>

        <!-- 第二幕：幕府施政大綱 -->
        <div style="margin-bottom: 90px;">
          <div style="font-size: 15pt; color: #ffd700; font-weight: bold; margin-bottom: 16px; letter-spacing: 4px;">
            【第二幕：${isShogun ? '武門棟梁・新政の柱石' : '天下統一・新政の柱石'}】
          </div>
          <div style="font-size: 18pt; color: #fff; font-weight: bold; margin-bottom: 8px;">
            ${ep.regime}
          </div>
          <div style="font-size: 12pt; color: #bbb; margin-bottom: 24px;">
            政庁本拠：${ep.capital}
          </div>
          <div style="max-width: 700px; margin: 0 auto; text-align: left; background: rgba(212,175,55,0.06); border: 1px solid #775533; border-radius: 8px; padding: 20px 28px; line-height: 2.2;">
            <div style="margin-bottom: 12px;"><strong style="color:#ffd700;">一、法治と道義：</strong> ${ep.pillar1}</div>
            <div style="margin-bottom: 12px;"><strong style="color:#ffd700;">一、産業と民生：</strong> ${ep.pillar2}</div>
            <div><strong style="color:#ffd700;">一、秩序と泰平：</strong> ${ep.pillar3}</div>
          </div>
        </div>

        <!-- 第三幕：その後の幕府と日本の歴史（百年の変遷）★最重要 -->
        <div style="margin-bottom: 100px; padding: 30px 20px; border-top: 2px solid #ffd700; border-bottom: 2px solid #ffd700; background: radial-gradient(circle, rgba(40,20,10,0.6) 0%, rgba(0,0,0,0.85) 100%); border-radius: 8px;">
          <div style="font-size: 18pt; color: #ffd700; font-weight: bold; margin-bottom: 20px; letter-spacing: 6px; text-shadow: 0 0 15px rgba(255,215,0,0.7);">
            【第三幕：この${isShogun ? '幕府' : (scenYear >= 1868 ? '新政府' : '政権')}が紡いだ「その後の日本」】
          </div>
          <div style="font-size: 13pt; color: #dcd0c0; margin-bottom: 30px; font-style: italic;">
            〜 乱世を越えて、時代はどのように受け継がれたのか 〜
          </div>

          <div style="max-width: 720px; margin: 0 auto; text-align: left; line-height: 2.3; font-size: 12pt;">
            <div style="margin-bottom: 28px; background: rgba(0,0,0,0.4); padding: 16px 20px; border-left: 4px solid #ffd700; border-radius: 0 6px 6px 0;">
              <div style="font-size: 13pt; color: #ffd700; font-weight: bold; margin-bottom: 6px;">
                ❖ 統一後十年【礎の時代】
              </div>
              <div style="color: #f7f1e3; text-indent: 1em;">
                ${ep.future10}
              </div>
            </div>

            <div style="margin-bottom: 28px; background: rgba(0,0,0,0.4); padding: 16px 20px; border-left: 4px solid #e67e22; border-radius: 0 6px 6px 0;">
              <div style="font-size: 13pt; color: #ffaa55; font-weight: bold; margin-bottom: 6px;">
                ❖ 統一後五十年【黄金期と文化の爛熟】
              </div>
              <div style="color: #f7f1e3; text-indent: 1em;">
                ${ep.future50}
              </div>
            </div>

            <div style="margin-bottom: 28px; background: rgba(0,0,0,0.4); padding: 16px 20px; border-left: 4px solid #2ecc71; border-radius: 0 6px 6px 0;">
              <div style="font-size: 13pt; color: #a9dfbf; font-weight: bold; margin-bottom: 6px;">
                ❖ 統一後百年〜近代へ【悠久の泰平と世界への飛躍】
              </div>
              <div style="color: #f7f1e3; text-indent: 1em;">
                ${ep.future100}
              </div>
            </div>

            <div style="margin-top: 36px; padding: 20px 24px; border: 1px dashed #ffd700; border-radius: 8px; background: rgba(255,215,0,0.05); text-align: center;">
              <div style="font-size: 12pt; color: #aaa; margin-bottom: 6px;">後世の歴史家が記す言葉</div>
              <div style="font-size: 13pt; color: #ffd700; font-style: italic; line-height: 2.1;">
                ${ep.historianQuote}
              </div>
            </div>
          </div>
        </div>

        <!-- 第四幕：天下静謐の誓い・諸国万民の安堵 -->
        <div style="margin-bottom: 90px;">
          <div style="font-size: 15pt; color: #ffd700; font-weight: bold; margin-bottom: 20px; letter-spacing: 4px;">
            【第四幕：天下静謐の誓い・諸国万民の安堵】
          </div>
          <p style="font-size: 12pt; color: #eee; max-width: 680px; margin: 0 auto 24px auto; line-height: 2.2;">
            百余年に及ぶ争乱の火はことごとく消え去り、日の本全土に真の静謐が訪れり。<br>
            刀を鍬に持ち替え美田を拓く民の歓喜が山河を満たし、<br>
            貴家の敷きし仁政と大義は、未来永劫にわたり泰平を護る礎となった。
          </p>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 14px; max-width: 760px; margin: 0 auto; text-align: center;">
            ${edictsHtml}
          </div>
        </div>

        <!-- 終幕：悠久の祈りとフィナーレ -->
        <div style="margin-top: 100px; margin-bottom: 120px;">
          <div style="font-size: 20pt; color: #ffd700; font-style: italic; letter-spacing: 4px; line-height: 2.4; margin-bottom: 30px;">
            「もののふの 捧げし至誠は 豊秋の実りとなり<br>
            民の笑顔は 悠久の泰平の光となる」
          </div>

          <div style="font-size: 34pt; font-weight: bold; color: #fff; letter-spacing: 12px; margin: 40px 0; text-shadow: 0 0 40px rgba(255,215,0,1);">
            完
          </div>

          <div style="font-size: 14pt; color: #d4af37; letter-spacing: 6px; margin-bottom: 40px;">
            〜 天下泰平 ・ 日の本の黎明 〜
          </div>

          <button id="endingCloseFinalBtn" class="ending-close-btn" style="padding: 12px 36px; font-size: 14pt; font-weight: bold; background: linear-gradient(180deg, #ffd700 0%, #b8860b 100%); color: #111; border: 2px solid #fff; border-radius: 30px; cursor: pointer; box-shadow: 0 0 30px rgba(255,215,0,0.8); font-family: inherit; white-space: nowrap;">
            <span class="btn-label-full">❖ 統一の記録・詳細へ進む ❖</span>
            <span class="btn-label-short">❖ 統一記録へ ❖</span>
          </button>
        </div>
      `;

      document.getElementById('endingCloseFinalBtn')?.addEventListener('click', () => {
        this.closeEndingRoll();
      });
    }

    // 表示開始
    rollModal.classList.remove('hidden');

    // スクロール開始
    this.startEndingScroll();
  },

  startEndingScroll() {
    const container = document.getElementById('endingRollContainer');
    if (!container) return;

    this.endingScrollSpeed = 0.75; // 基本速度 (px/frame)
    this.endingIsPaused = false;
    container.scrollTop = 0;

    const scrollLoop = () => {
      if (document.getElementById('endingRollModal')?.classList.contains('hidden')) return;

      if (!this.endingIsPaused && container) {
        container.scrollTop += this.endingScrollSpeed;
      }

      this._rollAnimId = requestAnimationFrame(scrollLoop);
    };

    if (this._rollAnimId) cancelAnimationFrame(this._rollAnimId);
    this._rollAnimId = requestAnimationFrame(scrollLoop);

    // コントロールボタンのイベント
    const pauseBtn = document.getElementById('endingPauseBtn');
    if (pauseBtn) {
      pauseBtn.onclick = () => {
        this.endingIsPaused = !this.endingIsPaused;
        pauseBtn.textContent = this.endingIsPaused ? '▶ 再開' : '⏸ 一時停止';
      };
    }

    const speedBtn = document.getElementById('endingSpeedBtn');
    if (speedBtn) {
      speedBtn.onclick = () => {
        if (this.endingScrollSpeed <= 0.8) {
          this.endingScrollSpeed = 1.6;
          speedBtn.textContent = '⏩ 速度: 2.0x';
        } else if (this.endingScrollSpeed <= 1.8) {
          this.endingScrollSpeed = 3.2;
          speedBtn.textContent = '⏩ 速度: 4.0x';
        } else {
          this.endingScrollSpeed = 0.75;
          speedBtn.textContent = '⏩ 速度: 1.0x';
        }
      };
    }

    const skipBtn = document.getElementById('endingSkipBtn');
    if (skipBtn) {
      skipBtn.onclick = () => this.closeEndingRoll();
    }
  },
};
