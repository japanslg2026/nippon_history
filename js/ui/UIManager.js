/**
 * @file js/ui/UIManager.js - UI表示・モーダル・HUD・ジュークボックス制御の合成点
 * 戦国天下統一伝 ES6モジュール
 * 補助関数は UIManagerShared.js、メソッド群は parts/*.js に分割（2026-11-28）。
 */

import { StartScreenMethods } from './parts/StartScreen.js?v=h5c9fe2cc8b';
import { DaimyoSelectMethods } from './parts/DaimyoSelect.js?v=h5c9fe2cc8b';
import { OfficerModalsMethods } from './parts/OfficerModals.js?v=h5c9fe2cc8b';
import { ListModalsMethods } from './parts/ListModals.js?v=h5c9fe2cc8b';
import { RoninModalsMethods } from './parts/RoninModals.js?v=h5c9fe2cc8b';
import { ProvinceSelectMethods } from './parts/ProvinceSelect.js?v=h5c9fe2cc8b';
import { CommandModalsMethods } from './parts/CommandModals.js?v=h5c9fe2cc8b';
import { EndingMethods } from './parts/Ending.js?v=h5c9fe2cc8b';
import { StatusHeaderMethods } from './parts/StatusHeader.js?v=h5c9fe2cc8b';
import { SaveLoadUIMethods } from './parts/SaveLoadUI.js?v=h5c9fe2cc8b';
import { JukeboxMethods } from './parts/Jukebox.js?v=h5c9fe2cc8b';
import { HistoryEventsMethods } from './parts/HistoryEvents.js?v=h5c9fe2cc8b';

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
