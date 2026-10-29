(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};
  var tools = {};

  FP.registerTool = function (tool) {
    tools[tool.id] = tool;
  };

  FP.getTool = function (id) {
    return tools[id] || null;
  };

  FP.toolOrder = ['select', 'wall', 'path', 'text', 'pen', 'tatami', 'mark', 'pan'];
})(typeof window !== 'undefined' ? window : globalThis);
