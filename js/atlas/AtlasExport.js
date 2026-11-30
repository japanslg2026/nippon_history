/**
 * @file js/atlas/AtlasExport.js - 勢力図PNG書き出しモジュール
 */

export async function exportAtlasMapAsImage(getCurrentScenario) {
  const btn = document.getElementById('btnSaveMapImage');
  const svg = document.getElementById('atlasMapSvg');
  const scen = typeof getCurrentScenario === 'function' ? getCurrentScenario() : null;
  if (!svg || !scen) return;
  if (btn) btn.disabled = true;
  let objUrl = null;
  try {
    const NS = 'http://www.w3.org/2000/svg';
    const VB = [15, 70, 965, 520]; // 列島全体（拡大・移動・右パネルによるずれを無視して全体を出力）
    const OUT_W = 2940;
    const OUT_H = Math.round((OUT_W * VB[3]) / VB[2]);
    const clone = svg.cloneNode(true);

    // 1) 画面上の見た目（CSSで当てている色・線・表示/非表示）を各要素へ直接書き込む
    const PROPS = [
      'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linejoin', 'stroke-linecap',
      'stroke-dasharray', 'opacity', 'display', 'visibility', 'filter', 'mix-blend-mode', 'paint-order',
      'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'text-anchor', 'dominant-baseline'
    ];
    const srcEls = svg.querySelectorAll('*');
    const dstEls = clone.querySelectorAll('*');
    for (let i = 0; i < srcEls.length && i < dstEls.length; i++) {
      const cs = getComputedStyle(srcEls[i]);
      for (let k = 0; k < PROPS.length; k++) {
        const v = cs.getPropertyValue(PROPS[k]);
        if (!v || (PROPS[k] === 'filter' && v === 'none')) continue;
        dstEls[i].style.setProperty(PROPS[k], v);
      }
    }

    // 2) 表示範囲・大きさを固定し、拡大縮小・移動を解除
    clone.removeAttribute('class');
    clone.removeAttribute('style');
    clone.setAttribute('xmlns', NS);
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    clone.setAttribute('viewBox', VB.join(' '));
    clone.setAttribute('width', String(OUT_W));
    clone.setAttribute('height', String(OUT_H));
    clone.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    const layer = clone.querySelector('#mapPanZoomLayer');
    if (layer) layer.removeAttribute('transform');

    // 3) 家紋（<use href="#...">）やグラデーションなど、SVGの外にある定義を画像の中へ取り込む
    const defs = clone.querySelector('defs') || clone.insertBefore(document.createElementNS(NS, 'defs'), clone.firstChild);
    const present = {};
    Array.prototype.forEach.call(clone.querySelectorAll('[id]'), (el) => { present[el.id] = true; });
    for (let pass = 0; pass < 8; pass++) {
      const markup = new XMLSerializer().serializeToString(clone);
      const found = markup.match(/#[A-Za-z0-9_\-:.]+/g) || [];
      let added = 0;
      for (let f = 0; f < found.length; f++) {
        const id = found[f].slice(1);
        if (present[id]) continue;
        const ref = document.getElementById(id);
        if (!ref || svg.contains(ref)) continue;
        defs.appendChild(ref.cloneNode(true));
        present[id] = true;
        added++;
      }
      if (!added) break;
    }

    const svgText = new XMLSerializer().serializeToString(clone);
    objUrl = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }));
    const mapImg = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('地図画像の生成に失敗しました'));
      im.src = objUrl;
    });

    // 4) 背景（海）＋地図＋見出しを描画
    const bgImg = await new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = 'assets/images/map_ocean_bg.jpg';
    });
    const yearNum = Number(scen.year);
    const yearLabel = yearNum < 0 ? `紀元前${-yearNum}年` : `${yearNum}年`;

    const draw = (useBg) => {
      const cv = document.createElement('canvas');
      cv.width = OUT_W;
      cv.height = OUT_H;
      const cx = cv.getContext('2d');
      cx.fillStyle = '#070a0d';
      cx.fillRect(0, 0, OUT_W, OUT_H);
      if (useBg && bgImg) {
        const sc = Math.max(OUT_W / bgImg.naturalWidth, OUT_H / bgImg.naturalHeight);
        const bw = bgImg.naturalWidth * sc;
        const bh = bgImg.naturalHeight * sc;
        cx.drawImage(bgImg, (OUT_W - bw) / 2, (OUT_H - bh) / 2, bw, bh);
      }
      cx.drawImage(mapImg, 0, 0, OUT_W, OUT_H);
      const pad = 42, titleSize = 96, subSize = 40;
      const title = `${yearLabel}　${scen.title || ''}`;
      const sub = '日本史 勢力図・人物一覧　japanslg2026.github.io/nippon_history';
      const fam = '"Yu Mincho","YuMincho","Hiragino Mincho ProN","BIZ UDPMincho","MS PMincho",serif';
      cx.font = `bold ${titleSize}px ${fam}`;
      const w1 = cx.measureText(title).width;
      cx.font = `${subSize}px ${fam}`;
      const w2 = cx.measureText(sub).width;
      const boxW = Math.max(w1, w2) + pad * 2;
      const boxH = titleSize + subSize + pad * 1.6;
      const bx = 36, by = 36;
      cx.fillStyle = 'rgba(15,10,6,0.78)';
      cx.fillRect(bx, by, boxW, boxH);
      cx.strokeStyle = '#9a7840';
      cx.lineWidth = 4;
      cx.strokeRect(bx, by, boxW, boxH);
      cx.textBaseline = 'alphabetic';
      cx.fillStyle = '#ffd700';
      cx.font = `bold ${titleSize}px ${fam}`;
      cx.fillText(title, bx + pad, by + pad * 0.6 + titleSize * 0.85);
      cx.fillStyle = '#d4c5ab';
      cx.font = `${subSize}px ${fam}`;
      cx.fillText(sub, bx + pad, by + boxH - pad * 0.55);
      return cv;
    };

    const toBlobAsync = (cv) => new Promise((resolve, reject) => {
      try { cv.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG変換に失敗しました'))), 'image/png'); }
      catch (e) { reject(e); }
    });

    let blob;
    try { blob = await toBlobAsync(draw(true)); }
    catch (_) { blob = await toBlobAsync(draw(false)); }

    const fname = (`${yearLabel}_${scen.title || 'シナリオ'}`).replace(/[\\/:*?"<>|\s]+/g, '_') + '.png';
    const dl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = dl;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => { URL.revokeObjectURL(dl); }, 4000);
  } catch (err) {
    console.error(err);
    const msg = '画像の保存に失敗しました：' + (err && err.message ? err.message : err);
    let toast = document.getElementById('atlasToastMsg');
    if (!toast && document.body) {
      toast = document.createElement('div');
      toast.id = 'atlasToastMsg';
      toast.setAttribute('role', 'alert');
      toast.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;background:#2a1612;color:#ffd7d0;border:1px solid #c0392b;border-radius:6px;padding:10px 18px;font-size:12pt;box-shadow:0 4px 16px rgba(0,0,0,0.6);max-width:90vw;';
      document.body.appendChild(toast);
    }
    if (toast) {
      toast.textContent = msg;
      toast.style.display = 'block';
      clearTimeout(toast._t);
      toast._t = setTimeout(() => { toast.style.display = 'none'; }, 4000);
    }
  } finally {
    if (objUrl) URL.revokeObjectURL(objUrl);
    if (btn) btn.disabled = false;
  }
}
