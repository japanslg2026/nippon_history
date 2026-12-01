/**
 * @file js/ui/UIManager.js - UI表示・モーダル・HUD・ジュークボックス制御の合成点
 * 戦国天下統一伝 ES6モジュール
 * 補助関数は UIManagerShared.js、メソッド群は parts/*.js に分割（2026-11-28）。
 */

import { StartScreenMethods } from './parts/StartScreen.js?v=h9fd8669841';
import { DaimyoSelectMethods } from './parts/DaimyoSelect.js?v=h9fd8669841';
import { OfficerModalsMethods } from './parts/OfficerModals.js?v=h9fd8669841';
import { ListModalsMethods } from './parts/ListModals.js?v=h9fd8669841';
import { RoninModalsMethods } from './parts/RoninModals.js?v=h9fd8669841';
import { ProvinceSelectMethods } from './parts/ProvinceSelect.js?v=h9fd8669841';
import { CommandModalsMethods } from './parts/CommandModals.js?v=h9fd8669841';
import { EndingMethods } from './parts/Ending.js?v=h9fd8669841';
import { StatusHeaderMethods } from './parts/StatusHeader.js?v=h9fd8669841';
import { SaveLoadUIMethods } from './parts/SaveLoadUI.js?v=h9fd8669841';
import { JukeboxMethods } from './parts/Jukebox.js?v=h9fd8669841';
import { HistoryEventsMethods } from './parts/HistoryEvents.js?v=h9fd8669841';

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
