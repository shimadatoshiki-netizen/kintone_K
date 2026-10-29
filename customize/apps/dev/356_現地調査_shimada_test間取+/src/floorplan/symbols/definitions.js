(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  // 調査記号は後からこの配列へ足す。エディタ本体は定義を描画するだけにする。
  // { id, label, icon, category, defaultSize }
  FP.symbolDefinitions = [];
})(typeof window !== 'undefined' ? window : globalThis);
