"""Keep sitemap dates tied to the published content, including on clean checkouts."""
import hashlib
import json
import os
import re
import tempfile
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, unquote, urljoin, urlsplit, urlunsplit


NS = 'http://www.sitemaps.org/schemas/sitemap/0.9'
SIGNATURE = 'content-v1 '
JST = timezone(timedelta(hours=9))


def atomic_text(path, text):
    temp = tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', newline='\n',
                                      dir=path.parent, delete=False)
    try:
        with temp as f:
            f.write(text)
        os.replace(temp.name, path)
    finally:
        if os.path.exists(temp.name):
            os.unlink(temp.name)


def content_url(value):
    url = urlsplit(value)
    query = urlencode([(k, v) for k, v in parse_qsl(url.query, keep_blank_values=True) if k != 'v'])
    return urlunsplit(url._replace(query=query))


class PageContent(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.images = []
        self.script = None
        self.text = []

    def flush_text(self):
        value = ' '.join(''.join(self.text).split())
        if value:
            self.parts.append(value)
        self.text.clear()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ('script', 'style'):
            self.script = 'schema' if attrs.get('type') == 'application/ld+json' else 'ignore'
        if tag == 'meta' and (attrs.get('name') == 'description' or attrs.get('property') == 'og:image'):
            self.parts.append(attrs.get('content', ''))
        if tag == 'link' and attrs.get('rel') == 'canonical':
            self.parts.append(attrs.get('href', ''))
        if tag == 'a':
            self.parts.append(('link', content_url(attrs.get('href') or '')))
        if tag == 'img':
            self.images.append(attrs.get('src') or '')
            self.parts.append(('image', attrs.get('alt', '')))
        if tag in ('h1', 'h2', 'h3', 'h4', 'li', 'p', 'dt', 'dd', 'td', 'th', 'title'):
            self.flush_text()
            self.parts.append(tag)

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.script = None

    def handle_data(self, data):
        if self.script == 'schema':
            self.parts.append(json.loads(data))
        elif self.script is None:
            self.text.append(data)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode('utf-8')


class SitemapDates:
    def __init__(self, root, base, today=None):
        self.root = Path(root)
        self.base = base.rstrip('/') + '/'
        self.path = self.root / 'sitemap.xml'
        self.today = today or datetime.now(JST).date().isoformat()
        self.previous = {}
        self.asset_hashes = {}
        self.dataset = None
        if not self.path.exists():
            return
        self._load_sitemap_file(self.path, migrate_if_needed=True)

    def _load_sitemap_file(self, xml_path, migrate_if_needed=False):
        if not xml_path.is_file():
            return
        parser = ET.XMLParser(target=ET.TreeBuilder(insert_comments=True))
        tree = ET.parse(xml_path, parser)
        root_el = tree.getroot()
        # サイトマップインデックスの場合は各子サイトマップを読み込む
        sub_sitemaps = root_el.findall('{%s}sitemap' % NS)
        if sub_sitemaps:
            for sm in sub_sitemaps:
                loc = sm.findtext('{%s}loc' % NS, '')
                if not loc.startswith(self.base):
                    continue
                rel = unquote(loc[len(self.base):])
                if '..' in Path(rel).parts or Path(rel).drive or Path(rel).is_absolute():
                    continue
                self._load_sitemap_file(self.root / rel, migrate_if_needed=False)
            return
        migrated = False
        for entry in root_el.findall('{%s}url' % NS):
            url = entry.findtext('{%s}loc' % NS, '')
            if not url.startswith(self.base):
                continue
            old_date = entry.findtext('{%s}lastmod' % NS)
            if not old_date:
                continue
            try:
                old_date = date.fromisoformat(old_date[:10]).isoformat()
            except ValueError:
                continue
            fingerprint = next((e.text[len(SIGNATURE):] for e in entry if e.tag is ET.Comment
                                and (e.text or '').startswith(SIGNATURE)), None)
            if not fingerprint:
                fingerprint = self.file_signature(url)
                if fingerprint:
                    entry.append(ET.Comment(SIGNATURE + fingerprint))
                    migrated = True
            self.previous[url] = (old_date, fingerprint)
        if migrated and migrate_if_needed:
            # Save the old HTML baseline before build_static clears generated directories.
            # A failed first build can then retry against exactly the same published content.
            ET.register_namespace('', NS)
            ET.register_namespace('image', 'http://www.google.com/schemas/sitemap-image/1.1')
            atomic_text(xml_path, '<?xml version="1.0" encoding="UTF-8"?>\n' +
                        ET.tostring(root_el, encoding='unicode') + '\n')

    def file_signature(self, url):
        rel = unquote(url[len(self.base):]) or 'index.html'
        if '..' in Path(rel).parts or Path(rel).drive or Path(rel).is_absolute() or not rel.endswith('.html'):
            return None
        path = self.root / rel
        if not path.is_file():
            return None
        parser = PageContent()
        html = path.read_text(encoding='utf-8')
        if '/' in rel:
            # Generated pages share a navigation bar, analytics code and a footer.
            head, _, body = html.partition('</head>')
            article = re.search(r'<article\b[^>]*>(.*?)</article>', body, re.S)
            if article:
                html = head + '</head>' + article[0]
        parser.feed(html)
        parser.close()
        parser.flush_text()
        for src in parser.images:
            image_url = content_url(urljoin(url, src))
            parser.parts.append(image_url)
            if image_url.startswith(self.base):
                image_path = Path(unquote(urlsplit(image_url[len(self.base):]).path))
                if image_path.is_absolute() or image_path.drive or '..' in image_path.parts:
                    continue
                local = self.root / image_path
                if local not in self.asset_hashes:
                    self.asset_hashes[local] = digest(local.read_bytes()) if local.is_file() else None
                parser.parts.append(self.asset_hashes[local])
        if rel in ('index.html', 'japan_slg.html'):
            # Both interactive pages load their main content from the historical data files.
            if self.dataset is None:
                data = self.root / 'data'
                inputs = list((data / 'scenarios').glob('*.json'))
                inputs += [data / (n + '.json') for n in ('scenarios_meta', 'clans', 'provinces',
                           'governors', 'map_borders', 'officers_lite', 'officers_lore')]
                self.dataset = [(p.relative_to(data).as_posix(), digest(json_bytes(json.loads(
                    p.read_text(encoding='utf-8'))))) for p in sorted(inputs) if p.is_file()]
            parser.parts.append(self.dataset)
            if rel == 'japan_slg.html':
                for name in ('events.json', 'rules.json'):
                    source = self.root / 'data' / name
                    if source.is_file():
                        parser.parts.append((name, digest(json_bytes(json.loads(source.read_text(encoding='utf-8'))))))
        return digest(json_bytes(parser.parts))

    def xml_fields(self, url):
        fingerprint = self.file_signature(url)
        if not fingerprint:
            return ''
        old_date, old_signature = self.previous.get(url, (None, None))
        modified = old_date if old_signature == fingerprint else self.today
        return '<lastmod>%s</lastmod><!--%s%s-->' % (modified, SIGNATURE, fingerprint)
