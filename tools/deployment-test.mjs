import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { AllianceAndNamingMethods } from '../js/core/state/AllianceAndNaming.js';
import { BattleMethods } from '../js/core/state/Battle.js';
import { EconomyMethods } from '../js/core/state/Economy.js';
import { DaimyoSelectMethods } from '../js/ui/parts/DaimyoSelect.js';
import { CommandModalsMethods } from '../js/ui/parts/CommandModals.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('japan_slg.html');
const scenario = JSON.parse(read('data/scenarios/1560.json'));
const provinceData = JSON.parse(read('data/provinces.json'));
const families = JSON.parse(read('data/clans.json')).clans;

function setup(clanId, provinces, alliances = []) {
  const dom = new JSDOM(html);
  globalThis.document = dom.window.document;
  return {
    ...AllianceAndNamingMethods, ...BattleMethods, ...DaimyoSelectMethods, ...CommandModalsMethods,
    playerClanId: clanId, provinces, alliances, year: 1560, seasonIdx: 0,
    gold: 500, rice: 500, ap: 2, currentWeather: '晴天', audio: {},
    getClanFamilyName: id => families[id]?.family || id,
    getClanKamonId: id => 'kamon-' + id,
    refreshDeploySiegeOdds() {}, refreshDeployFormationIntel() {},
    showOrderResult(title, msg) { this.lastMessage = msg; }
  };
}
const element = id => document.getElementById(id);
const optionIds = () => [...element('deployDstSelect').options].map(o => o.value);

for (const clan of ['takeda', 'imagawa']) {
  test('1560年の初手と出陣先が一致する ' + clan, () => {
    const provinces = provinceData.map(p => ({
      ...p, ownerId: scenario.owners[p.id], troops: EconomyMethods.getProvinceInitialTroops(p.kokudaka)
    }));
    const g = setup(clan, provinces, scenario.alliances);
    g.renderDaimyoStrategyBriefing(scenario.playables.find(p => p.id === clan));
    const advice = element('popupStrategyAdvice').textContent;
    assert.doesNotMatch(advice, /北条家/);
    assert.match(element('popupStrategyDiagram').textContent, /同盟/);
    const src = provinces.find(p => advice.includes(p.name + 'から隣接する'));
    const dst = provinces.find(p => advice.includes('隣接する' + p.name + '（'));
    assert.ok(src && dst, advice);
    assert.equal(src.ownerId, clan);
    assert.equal(g.isAllied(clan, dst.ownerId), false);
    g.selectedProvId = src.id;
    g.openDeployModal();
    assert.ok(optionIds().includes(dst.id));
    assert.ok(optionIds().every(id => !g.isAllied(clan, provinces.find(p => p.id === id).ownerId)));
    g.selectedProvId = dst.id;
    g.openDeployModal();
    assert.equal(element('deployDstSelect').value, dst.id);
  });
}

test('今季の全隣国が同盟・停戦なら内政を案内し、出陣できない', () => {
  const home = { id: 'home', name: '本国', ownerId: 'a', neighbors: ['b', 'c'], troops: 1200, defense: 50 };
  const b = { id: 'b', name: '友邦', ownerId: 'b', neighbors: ['home'], troops: 80, defense: 40 };
  const c = { ...b, id: 'c', name: '停戦領', ownerId: 'c' };
  const g = setup('a', [home, b, c], [['a', 'b']]);
  g.addBreakawayTruce('a', 'c');
  g.renderDaimyoStrategyBriefing({id: 'a', startProvId: 'home'});
  assert.match(element('popupStrategyAdvice').textContent, /内政/);
  const diagram = element('popupStrategyDiagram').textContent;
  assert.match(diagram, /同盟/);
  assert.match(diagram, /停戦中/);
  assert.doesNotMatch(diagram, /攻略候補|進駐候補/);
  g.selectedProvId = home.id;
  g.openDeployModal();
  assert.equal(optionIds().length, 0);
  for (const dst of [b, c]) {
    g.selectedProvId = dst.id;
    g.openDeployModal();
    assert.equal(g.selectedProvId, dst.id);
    assert.match(g.lastMessage, /同盟|停戦/);
  }
});

test('佐渡航路・大宝寺・隣接・兵数・吹雪・直前の外交変化を判定する', () => {
  const src = { id: 'echigo', ownerId: 'a', troops: 1000, neighbors: ['sado'], region: '北陸' };
  const dst = { id: 'sado', ownerId: 'b', troops: 600, neighbors: ['echigo'], name: '佐渡' };
  const g = setup('a', [src, dst]);
  assert.equal(g.deploymentBlock('a', src, dst), null);
  assert.equal(g.deploymentBlock('a', src, {...dst, ownerId: 'a'}), '自領');
  assert.equal(g.deploymentBlock('a', {...src, id: 'noto'}, dst), '佐渡航路外');
  assert.equal(g.deploymentBlock('a', {...src, neighbors: []}, dst), '隣接経路なし');
  assert.equal(g.deploymentBlock('a', {...src, troops: 999}, dst), '出発地の兵力不足');
  assert.equal(g.deploymentBlock('daihoji', {...dst, ownerId: 'daihoji'}, src), '越後進攻制限');
  g.currentWeather = '吹雪';
  assert.equal(g.deploymentBlock('a', src, dst), '吹雪');
  g.currentWeather = '晴天';
  g.selectedProvId = src.id;
  g.openDeployModal();
  g.alliances.push(['a', 'b']);
  g.confirmDeploy();
  assert.match(g.lastMessage, /同盟/);
  assert.deepEqual([g.ap, g.rice, src.troops], [2, 500, 1000]);
});
