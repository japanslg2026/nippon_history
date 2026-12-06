/**
 * @file js/ui/UIManager.js - UI表示・モーダル・HUD・ジュークボックス制御の合成点
 * 戦国天下統一伝 ES6モジュール
 * 補助関数は UIManagerShared.js、メソッド群は parts/*.js に分割（2026-11-28）。
 */

import { StartScreenMethods } from './parts/StartScreen.js?v=h73d068795f';
import { DaimyoSelectMethods } from './parts/DaimyoSelect.js?v=h73d068795f';
import { OfficerModalsMethods } from './parts/OfficerModals.js?v=h73d068795f';
import { ListModalsMethods } from './parts/ListModals.js?v=h73d068795f';
import { RoninModalsMethods } from './parts/RoninModals.js?v=h73d068795f';
import { ProvinceSelectMethods } from './parts/ProvinceSelect.js?v=h73d068795f';
import { CommandModalsMethods } from './parts/CommandModals.js?v=h73d068795f';
import { EndingMethods } from './parts/Ending.js?v=h73d068795f';
import { StatusHeaderMethods } from './parts/StatusHeader.js?v=h73d068795f';
import { SaveLoadUIMethods } from './parts/SaveLoadUI.js?v=h73d068795f';
import { JukeboxMethods } from './parts/Jukebox.js?v=h73d068795f';
import { HistoryEventsMethods } from './parts/HistoryEvents.js?v=h73d068795f';

export class UIManager {

  constructor(game) {

    this.game = game;

  }

}

export const UIManagerMethods = {
  ...StartScreenMethods,
  ...DaimyoSelectMethods,
  ...OfficerModalsMethods,
  ...ListModalsMethods,
  ...RoninModalsMethods,
  ...ProvinceSelectMethods,
  ...CommandModalsMethods,
  ...EndingMethods,
  ...StatusHeaderMethods,
  ...SaveLoadUIMethods,
  ...JukeboxMethods,
  ...HistoryEventsMethods,
};
