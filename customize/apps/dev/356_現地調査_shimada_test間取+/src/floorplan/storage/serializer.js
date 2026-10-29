(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  FP.stringifyDocument = function (doc) {
    return JSON.stringify(doc);
  };

  FP.parseDocument = function (text) {
    return FP.normalizeDocument(JSON.parse(text));
  };
})(typeof window !== 'undefined' ? window : globalThis);
