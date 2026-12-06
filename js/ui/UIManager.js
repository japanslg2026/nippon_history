/**
 * @file js/ui/UIManager.js - UI表示・モーダル・HUD・ジュークボックス制御の合成点
 * 戦国天下統一伝 ES6モジュール
 * 補助関数は UIManagerShared.js、メソッド群は parts/*.js に分割（2026-11-28）。
 */

import { StartScreenMethods } from './parts/StartScreen.js?v=ha39774457a';
import { DaimyoSelectMethods } from './parts/DaimyoSelect.js?v=ha39774457a';
import { OfficerModalsMethods } from './parts/OfficerModals.js?v=ha39774457a';
import { ListModalsMethods } from './parts/ListModals.js?v=ha39774457a';
import { RoninModalsMethods } from './parts/RoninModals.js?v=ha39774457a';
import { ProvinceSelectMethods } from './parts/ProvinceSelect.js?v=ha39774457a';
import { CommandModalsMethods } from './parts/CommandModals.js?v=ha39774457a';
import { EndingMethods } from './parts/Ending.js?v=ha39774457a';
import { StatusHeaderMethods } from './parts/StatusHeader.js?v=ha39774457a';
import { SaveLoadUIMethods } from './parts/SaveLoadUI.js?v=ha39774457a';
import { JukeboxMethods } from './parts/Jukebox.js?v=ha39774457a';
import { HistoryEventsMethods } from './parts/HistoryEvents.js?v=ha39774457a';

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
