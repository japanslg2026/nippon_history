import re
import tempfile
import unittest
from pathlib import Path

from sitemap_dates import NS, SitemapDates, atomic_text


class SitemapDateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.base = 'https://example.org/history'
        self.urls = [self.base + p for p in ('/', '/japan_slg.html', '/person/one.html')]
        (self.root / 'person').mkdir()
        self.page = self.root / 'person/one.html'
        self.html = ('<head><title>記録</title></head><body><article>'
                     '<h1>人物</h1><p>ある記録</p><a href="/entry?v=1">出典</a>'
                     '</article><footer>共通フッター</footer></body>')
        for p in (self.root / 'index.html', self.root / 'japan_slg.html', self.page):
            p.write_text(self.html, encoding='utf-8')
        self.path = self.root / 'sitemap.xml'
        self.save(['<lastmod>2020-01-01</lastmod>'] * 3)

    def save(self, fields):
        entries = ['<url><loc>%s</loc>%s</url>' % (u, f) for u, f in zip(self.urls, fields)]
        atomic_text(self.path, '<urlset xmlns="%s">%s</urlset>' % (NS, ''.join(entries)))

    def fields(self, day):
        state = SitemapDates(self.root, self.base, day)
        return [state.xml_fields(u) for u in self.urls]

    def dates(self, fields):
        return [re.search(r'<lastmod>(.*?)</lastmod>', f)[1] for f in fields]

    def test_migration_retry_clean_checkout_and_later_change(self):
        fields = self.fields('2025-01-01')
        self.assertEqual(self.dates(fields), ['2020-01-01'] * 3)
        self.assertIn('content-v1', self.path.read_text(encoding='utf-8'))
        # The old sitemap is still authoritative if a first build stops after one page.
        self.page.write_text(self.html.replace('ある記録', '改訂された記録'), encoding='utf-8')
        fields = self.fields('2025-01-02')
        self.assertEqual(self.dates(fields), ['2020-01-01', '2020-01-01', '2025-01-02'])
        self.save(fields)
        self.page.touch()
        self.assertEqual(self.fields('2025-01-03'), fields)

    def test_cache_styling_and_shared_footer_do_not_redate_a_generated_page(self):
        fields = self.fields('2025-01-01')
        self.save(fields)
        html = self.html.replace('v=1', 'v=2').replace('<p>', '<p class="new">')
        self.page.write_text(html.replace('共通フッター', '更新'), encoding='utf-8')
        self.assertEqual(self.fields('2025-01-02'), fields)
        self.page.write_text(html.replace('/entry?', '/different?'), encoding='utf-8')
        self.assertEqual(self.dates(self.fields('2025-01-03'))[-1], '2025-01-03')

    def test_root_pages_follow_data_changes_but_ignore_json_whitespace(self):
        data = self.root / 'data'
        data.mkdir()
        provinces = data / 'provinces.json'
        provinces.write_text('["A"]', encoding='utf-8')
        fields = self.fields('2025-01-01')
        self.save(fields)
        provinces.write_text('[ "A" ]', encoding='utf-8')
        self.assertEqual(self.fields('2025-01-02'), fields)
        provinces.write_text('["B"]', encoding='utf-8')
        self.assertEqual(self.dates(self.fields('2025-01-02')), ['2025-01-02', '2025-01-02', '2020-01-01'])


if __name__ == '__main__':
    unittest.main()
