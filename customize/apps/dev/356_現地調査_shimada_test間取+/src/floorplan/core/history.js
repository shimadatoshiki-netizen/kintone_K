(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};
  var LIMIT = 50;

  FP.createHistory = function (doc) {
    var states = [FP.clone(doc)];
    var index = 0;

    return {
      commit: function (next) {
        var snap = FP.clone(next);
        if (JSON.stringify(snap) === JSON.stringify(states[index])) return false;
        states = states.slice(0, index + 1);
        states.push(snap);
        if (states.length > LIMIT) states.shift();
        index = states.length - 1;
        return true;
      },
      undo: function () {
        if (index <= 0) return null;
        index -= 1;
        return FP.clone(states[index]);
      },
      redo: function () {
        if (index >= states.length - 1) return null;
        index += 1;
        return FP.clone(states[index]);
      },
      canUndo: function () { return index > 0; },
      canRedo: function () { return index < states.length - 1; }
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
