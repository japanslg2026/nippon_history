/**
 * @file js/ui/UIManager.js - UI表示・モーダル・HUD・ジュークボックス制御の合成点
 * 戦国天下統一伝 ES6モジュール
 * 補助関数は UIManagerShared.js、メソッド群は parts/*.js に分割（2026-11-28）。
 */

import { StartScreenMethods } from './parts/StartScreen.js?v=ha90f9487de';
import { DaimyoSelectMethods } from './parts/DaimyoSelect.js?v=ha90f9487de';
import { OfficerModalsMethods } from './parts/OfficerModals.js?v=ha90f9487de';
import { ListModalsMethods } from './parts/ListModals.js?v=ha90f9487de';
import { RoninModalsMethods } from './parts/RoninModals.js?v=ha90f9487de';
import { ProvinceSelectMethods } from './parts/ProvinceSelect.js?v=ha90f9487de';
import { CommandModalsMethods } from './parts/CommandModals.js?v=ha90f9487de';
import { EndingMethods } from './parts/Ending.js?v=ha90f9487de';
import { StatusHeaderMethods } from './parts/StatusHeader.js?v=ha90f9487de';
import { SaveLoadUIMethods } from './parts/SaveLoadUI.js?v=ha90f9487de';
import { JukeboxMethods } from './parts/Jukebox.js?v=ha90f9487de';
import { HistoryEventsMethods } from './parts/HistoryEvents.js?v=ha90f9487de';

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
