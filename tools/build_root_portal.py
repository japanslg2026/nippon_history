#!/usr/bin/env python3
"""Build the GitHub Pages root portal template (tools/root_portal_template/index.html)
from live repository data (data/*.json, static directories, and sitemap*.xml).
"""

from __future__ import annotations

import argparse
import datetime
import html
import json
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

SITE_ORIGIN = "https://japanslg2026.github.io"
SUBPATH = "/nippon_history"
SITEMAP_NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"


def _load_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def _count_html_files(directory: Path, *, exclude_prefixes: tuple[str, ...] = ()) -> int:
    if not directory.is_dir():
        return 0
    count = 0
    for entry in directory.iterdir():
        if not entry.is_file() or entry.suffix != ".html":
            continue
        if entry.name == "index.html":
            continue
        if exclude_prefixes and entry.name.startswith(exclude_prefixes):
            continue
        count += 1
    return count


def _format_year(year: int) -> str:
    if year < 0:
        return f"紀元前{abs(year)}年"
    return f"{year}年"


def _collect_sitemap_stats(root_dir: Path) -> tuple[int, str]:
    sitemap_index = root_dir / "sitemap.xml"
    lastmods: list[str] = []
    child_files: list[Path] = []

    if sitemap_index.is_file():
        tree = ET.parse(sitemap_index)
        root = tree.getroot()
        for el in root.findall(f".//{SITEMAP_NS}lastmod"):
            if el.text and el.text.strip():
                lastmods.append(el.text.strip())
        for loc in root.findall(f".//{SITEMAP_NS}loc"):
            if loc.text:
                name = loc.text.strip().rstrip("/").rsplit("/", 1)[-1]
                candidate = root_dir / name
                if candidate.is_file():
                    child_files.append(candidate)

    if not child_files:
        child_files = sorted(root_dir.glob("sitemap-*.xml"))

    url_count = 0
    for sm_path in child_files:
        tree = ET.parse(sm_path)
        root = tree.getroot()
        locs = root.findall(f".//{SITEMAP_NS}loc")
        url_count += len(locs)
        for el in root.findall(f".//{SITEMAP_NS}lastmod"):
            if el.text and el.text.strip():
                lastmods.append(el.text.strip())

    latest_mod = max(lastmods) if lastmods else datetime.date.today().isoformat()
    return url_count, latest_mod


def collect_stats(root_dir: Path) -> dict[str, Any]:
    data_dir = root_dir / "data"

    officers = _load_json(data_dir / "officers.json")
    provinces = _load_json(data_dir / "provinces.json")
    clans_raw = _load_json(data_dir / "clans.json")
    clans_map = clans_raw.get("clans", clans_raw) if isinstance(clans_raw, dict) else clans_raw

    scenarios_meta_path = data_dir / "scenarios_meta.json"
    if scenarios_meta_path.is_file():
        scenarios_meta = _load_json(scenarios_meta_path)
        scenarios_count = len(scenarios_meta)
        years = [s["year"] for s in scenarios_meta if isinstance(s, dict) and isinstance(s.get("year"), int)]
        min_year = min(years) if years else -663
        max_year = max(years) if years else 1877
    else:
        scenario_jsons = list((data_dir / "scenarios").glob("*.json"))
        scenarios_count = len(scenario_jsons)
        min_year, max_year = -663, 1877

    scenario_pages = _count_html_files(root_dir / "scenario")
    clan_pages = _count_html_files(root_dir / "clan")
    province_pages = _count_html_files(root_dir / "province")
    person_pages = _count_html_files(root_dir / "person", exclude_prefixes=("list-",))
    sitemap_urls, latest_mod = _collect_sitemap_stats(root_dir)

    return {
        "officers_count": len(officers),
        "provinces_count": len(provinces),
        "clans_data_count": len(clans_map),
        "scenarios_count": scenarios_count,
        "scenario_pages": scenario_pages,
        "clan_pages": clan_pages,
        "province_pages": province_pages,
        "person_pages": person_pages,
        "sitemap_urls": sitemap_urls,
        "latest_mod": latest_mod,
        "min_year_label": _format_year(min_year),
        "max_year_label": _format_year(max_year),
    }


def _safe_json_ld(payload: dict[str, Any]) -> str:
    # Escape "</" to prevent premature </script> termination in HTML5.
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def render_html(stats: dict[str, Any]) -> str:
    officers_fmt = f"{stats['officers_count']:,}"
    provinces_fmt = f"{stats['provinces_count']:,}"
    clans_data_fmt = f"{stats['clans_data_count']:,}"
    clan_pages_fmt = f"{stats['clan_pages']:,}"
    person_pages_fmt = f"{stats['person_pages']:,}"
    scenarios_fmt = f"{stats['scenarios_count']:,}"
    scenario_pages_fmt = f"{stats['scenario_pages']:,}"
    sitemap_urls_fmt = f"{stats['sitemap_urls']:,}"
    min_y = stats["min_year_label"]
    max_y = stats["max_year_label"]
    latest_mod = stats["latest_mod"]

    title = "日本史 勢力図・人物一覧 / 戦国天下統一伝｜公開ポータル"
    description = (
        f"{min_y}（神武東征）から{max_y}（西南戦争）まで、"
        f"{scenario_pages_fmt}時代（全{scenarios_fmt}シナリオ）・{provinces_fmt}領国・"
        f"{clan_pages_fmt}大名家（全{clans_data_fmt}勢力）・{officers_fmt}名の歴史人物を収録した"
        "「日本通史総覧」と、無料ブラウザ歴史戦略SLG「戦国天下統一伝」の公式公開ポータル。"
    )
    og_image = f"{SITE_ORIGIN}{SUBPATH}/assets/og-image.png"
    canonical = f"{SITE_ORIGIN}/"

    nav_links = [
        (f"{SUBPATH}/", "🗾 勢力図（日本通史総覧）"),
        (f"{SUBPATH}/japan_slg.html", "⚔️ 戦国天下統一伝"),
        (f"{SUBPATH}/archive/index.html", "📚 全ページ索引"),
        (f"{SUBPATH}/clan/index.html", "🏯 大名家一覧"),
        (f"{SUBPATH}/province/index.html", "🗺️ 領国一覧"),
        (f"{SUBPATH}/person/index.html", "👥 人物一覧"),
    ]

    collection_items = [
        ("日本史 勢力図・人物一覧 ～日本通史総覧～", f"{SITE_ORIGIN}{SUBPATH}/"),
        ("戦国天下統一伝 〜群雄割拠の覇道〜（無料ブラウザSLG）", f"{SITE_ORIGIN}{SUBPATH}/japan_slg.html"),
        ("全時代・大名家・領国・主要人物 全ページ索引", f"{SITE_ORIGIN}{SUBPATH}/archive/index.html"),
        (f"大名家・勢力一覧（{clan_pages_fmt}家）", f"{SITE_ORIGIN}{SUBPATH}/clan/index.html"),
        (f"日本全国の領国一覧（{provinces_fmt}領国）", f"{SITE_ORIGIN}{SUBPATH}/province/index.html"),
        (f"日本史主要人物一覧（{person_pages_fmt}名・時代別）", f"{SITE_ORIGIN}{SUBPATH}/person/index.html"),
        (f"XMLサイトマップ（{sitemap_urls_fmt} URL）", f"{SITE_ORIGIN}{SUBPATH}/sitemap.xml"),
    ]

    json_ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebSite",
                "@id": f"{SITE_ORIGIN}/#website",
                "name": title,
                "alternateName": "日本通史総覧",
                "url": canonical,
                "inLanguage": "ja",
            },
            {
                "@type": "CollectionPage",
                "@id": f"{SITE_ORIGIN}/#collection",
                "url": canonical,
                "name": title,
                "description": description,
                "inLanguage": "ja",
                "dateModified": latest_mod,
                "isPartOf": {"@id": f"{SITE_ORIGIN}/#website"},
                "primaryImageOfPage": og_image,
                "mainEntity": {
                    "@type": "ItemList",
                    "itemListElement": [
                        {
                            "@type": "ListItem",
                            "position": idx,
                            "name": name,
                            "url": url,
                        }
                        for idx, (name, url) in enumerate(collection_items, start=1)
                    ],
                },
            },
        ],
    }

    nav_html = "".join(
        f'<a href="{html.escape(href)}">{html.escape(label)}</a>'
        for href, label in nav_links
    )

    return f"""<!DOCTYPE html>
<html lang="ja" prefix="og: http://ogp.me/ns#">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{html.escape(title)}</title>
  <meta name="description" content="{html.escape(description)}">
  <link rel="canonical" href="{canonical}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <meta name="theme-color" content="#150e08">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="ja_JP">
  <meta property="og:site_name" content="日本史 勢力図・人物一覧 ～日本通史総覧～">
  <meta property="og:title" content="{html.escape(title)}">
  <meta property="og:description" content="{html.escape(description)}">
  <meta property="og:url" content="{canonical}">
  <meta property="og:image" content="{og_image}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="日本史 勢力図・人物一覧 ～日本通史総覧～ の日本地図">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{html.escape(title)}">
  <meta name="twitter:description" content="{html.escape(description)}">
  <meta name="twitter:image" content="{og_image}">
  <script type="application/ld+json">{_safe_json_ld(json_ld)}</script>
  <style>
    :root {{
      --bg: #0f0a06;
      --panel: #1a120b;
      --card: #241910;
      --card-hover: #322316;
      --gold: #d4af37;
      --gold2: #ffd700;
      --pale: #f5e4b8;
      --text: #f5eedc;
      --sub: #d4c5ab;
      --muted: #a6967c;
      --line: #4e3b29;
      --border-gold: #9a7840;
    }}
    * {{ box-sizing: border-box; }}
    html {{ background: var(--bg); }}
    body {{
      margin: 0;
      background: radial-gradient(circle at top, #21150c 0%, var(--bg) 60%);
      color: var(--text);
      font-family: "Yu Mincho", "YuMincho", "Hiragino Mincho ProN", "BIZ UDPMincho", "MS PMincho", "Meiryo", serif;
      font-size: 16px;
      line-height: 1.75;
    }}
    a {{ color: var(--gold2); text-decoration: none; }}
    a:hover {{ text-decoration: underline; }}
    .site-head {{
      background: linear-gradient(180deg, #281b11, #150e08);
      border-bottom: 2px solid var(--border-gold);
      padding: 10px 16px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px 20px;
      align-items: center;
      justify-content: space-between;
    }}
    .brand {{ font-weight: bold; color: var(--gold2); font-size: 1.05rem; }}
    .gnav {{ display: flex; flex-wrap: wrap; gap: 8px 14px; font-size: 0.9rem; }}
    .wrap {{ max-width: 920px; margin: 0 auto; padding: 24px 16px 40px; }}
    .hero {{
      background: var(--panel);
      border: 1px solid var(--border-gold);
      border-radius: 10px;
      padding: 26px 24px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
    }}
    h1 {{
      color: var(--gold2);
      font-size: 1.65rem;
      margin: 0 0 12px;
      border-bottom: 1px solid var(--border-gold);
      padding-bottom: 10px;
      line-height: 1.35;
    }}
    h2 {{
      color: var(--gold);
      font-size: 1.15rem;
      margin: 26px 0 12px;
      border-left: 4px solid var(--border-gold);
      padding-left: 10px;
    }}
    .lead {{ color: var(--sub); margin: 0 0 18px; }}
    .stats {{
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
      margin: 18px 0 6px;
    }}
    .stat {{
      background: var(--card);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 10px 12px;
      text-align: center;
    }}
    .stat strong {{
      display: block;
      color: var(--gold2);
      font-size: 1.2rem;
      line-height: 1.3;
    }}
    .stat span {{ font-size: 0.82rem; color: var(--muted); }}
    .cards {{
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 14px;
      margin: 14px 0 8px;
    }}
    a.card {{
      display: block;
      padding: 16px 18px;
      background: var(--card);
      border: 1px solid var(--border-gold);
      border-radius: 8px;
      color: var(--gold2);
      transition: background 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
    }}
    a.card:hover {{
      background: var(--card-hover);
      border-color: var(--gold2);
      text-decoration: none;
      transform: translateY(-1px);
    }}
    a.card strong {{ display: block; font-size: 1.02rem; }}
    a.card p {{ margin: 6px 0 0; color: var(--sub); font-size: 0.92rem; }}
    .directory {{
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 10px;
      margin: 12px 0;
    }}
    a.dir-link {{
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 12px 14px;
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      color: var(--pale);
    }}
    a.dir-link:hover {{
      border-color: var(--gold);
      background: var(--card);
      text-decoration: none;
    }}
    a.dir-link .label {{ color: var(--gold2); font-weight: bold; }}
    a.dir-link .meta {{ color: var(--muted); font-size: 0.85rem; margin-top: 4px; }}
    .site-foot {{
      margin-top: 28px;
      border-top: 1px solid var(--line);
      padding-top: 16px;
      text-align: center;
      color: var(--muted);
      font-size: 0.84rem;
    }}
    .site-foot .links {{ display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 16px; margin-bottom: 8px; }}
    @media (max-width: 600px) {{
      .hero {{ padding: 20px 16px; }}
      h1 {{ font-size: 1.32rem; }}
    }}
  </style>
</head>
<body>
  <header class="site-head">
    <a class="brand" href="{SUBPATH}/">日本史 勢力図・人物一覧 ～日本通史総覧～</a>
    <nav class="gnav" aria-label="主要メニュー">{nav_html}</nav>
  </header>

  <main class="wrap">
    <section class="hero">
      <h1>日本史 勢力図・人物一覧 ＆ 戦国天下統一伝</h1>
      <p class="lead">{html.escape(min_y)}（神武東征）から{html.escape(max_y)}（西南戦争）まで、{scenario_pages_fmt}時代（全{scenarios_fmt}シナリオ）・{provinces_fmt}領国・{clan_pages_fmt}大名家（全{clans_data_fmt}勢力）・{officers_fmt}名の歴史データを収録したインタラクティブ勢力図と、ブラウザで遊べる本格歴史戦略シミュレーションゲームを公開しています。</p>

      <div class="stats" aria-label="収録データ統計">
        <div class="stat"><strong>{officers_fmt}名</strong><span>収録歴史人物</span></div>
        <div class="stat"><strong>{provinces_fmt}領国</strong><span>全国城郭・旧国</span></div>
        <div class="stat"><strong>{clan_pages_fmt}家</strong><span>静的アーカイブ（全{clans_data_fmt}勢力）</span></div>
        <div class="stat"><strong>{scenario_pages_fmt}時代</strong><span>静的勢力図（全{scenarios_fmt}シナリオ）</span></div>
        <div class="stat"><strong>{sitemap_urls_fmt} URL</strong><span>サイトマップ収録ページ</span></div>
      </div>

      <h2>主要コンテンツ</h2>
      <div class="cards">
        <a class="card" href="{SUBPATH}/">
          <strong>🗾 日本史 勢力図・人物一覧 ～日本通史総覧～</strong>
          <p>時代スライダーで{scenario_pages_fmt}時代の勢力図変遷、全国{provinces_fmt}領国の城郭解説、{officers_fmt}名の人物列伝・大名名鑑を閲覧できます。</p>
        </a>
        <a class="card" href="{SUBPATH}/japan_slg.html">
          <strong>⚔️ 戦国天下統一伝 〜群雄割拠の覇道〜（無料ブラウザSLG）</strong>
          <p>全{scenarios_fmt}シナリオ・登録不要ですぐに遊べる本格歴史戦略シミュレーションゲーム本編。</p>
        </a>
        <a class="card" href="{SUBPATH}/archive/index.html">
          <strong>📚 全時代・大名家・領国・主要人物 全ページ索引</strong>
          <p>{scenario_pages_fmt}時代の勢力図、{clan_pages_fmt}の大名家、{provinces_fmt}領国、主要人物{person_pages_fmt}名のアーカイブ一覧。</p>
        </a>
      </div>

      <h2>静的データベース直接リンク</h2>
      <div class="directory">
        <a class="dir-link" href="{SUBPATH}/clan/index.html">
          <span class="label">🏯 大名家・勢力一覧</span>
          <span class="meta">{clan_pages_fmt}家の歴代当主・家臣団・登場時代</span>
        </a>
        <a class="dir-link" href="{SUBPATH}/province/index.html">
          <span class="label">🗺️ 全国領国・城郭一覧</span>
          <span class="meta">蝦夷〜琉球の全{provinces_fmt}領国</span>
        </a>
        <a class="dir-link" href="{SUBPATH}/person/index.html">
          <span class="label">👥 主要人物列伝（時代別）</span>
          <span class="meta">主要{person_pages_fmt}名（全{officers_fmt}名収録）</span>
        </a>
        <a class="dir-link" href="{SUBPATH}/sitemap.xml">
          <span class="label">🧭 XMLサイトマップ</span>
          <span class="meta">全{sitemap_urls_fmt} URL（更新日: {html.escape(latest_mod)}）</span>
        </a>
      </div>
    </section>

    <footer class="site-foot">
      <div class="links">
        <a href="{SUBPATH}/">日本通史総覧トップ</a>
        <a href="{SUBPATH}/japan_slg.html">戦国天下統一伝</a>
        <a href="{SUBPATH}/archive/index.html">全ページ索引</a>
        <a href="{SUBPATH}/clan/index.html">大名家一覧</a>
        <a href="{SUBPATH}/province/index.html">領国一覧</a>
        <a href="{SUBPATH}/person/index.html">人物一覧</a>
        <a href="{SUBPATH}/sitemap.xml">sitemap.xml</a>
      </div>
      <p>ルート公開ポータル（<code>{canonical}</code>）｜最終データ更新: {html.escape(latest_mod)}</p>
    </footer>
  </main>
</body>
</html>
"""


def main() -> None:
    root_dir = Path(__file__).resolve().parent.parent
    default_out = Path(__file__).resolve().parent / "root_portal_template" / "index.html"

    parser = argparse.ArgumentParser(description="Generate root GitHub Pages portal HTML.")
    parser.add_argument("--out", type=Path, default=default_out, help="Output HTML path")
    args = parser.parse_args()

    stats = collect_stats(root_dir)
    rendered = render_html(stats)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(rendered, encoding="utf-8", newline="\n")
    print(
        f"Generated {args.out} "
        f"(officers={stats['officers_count']}, provinces={stats['provinces_count']}, "
        f"clans={stats['clan_pages']}/{stats['clans_data_count']}, "
        f"scenarios={stats['scenario_pages']}/{stats['scenarios_count']}, "
        f"persons={stats['person_pages']}, sitemap_urls={stats['sitemap_urls']})"
    )


if __name__ == "__main__":
    main()
