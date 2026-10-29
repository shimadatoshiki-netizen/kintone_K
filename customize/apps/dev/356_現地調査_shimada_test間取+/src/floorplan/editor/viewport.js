(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  FP.clientToMm = function (svg, view, clientX, clientY) {
    var rect = svg.getBoundingClientRect();
    var width = rect.width || 1;
    var height = rect.height || 1;
    return {
      x: view.x + (clientX - rect.left) / width * view.w,
      y: view.y + (clientY - rect.top) / height * view.h
    };
  };

  FP.zoomViewAt = function (svg, view, clientX, clientY, factor) {
    var rect = svg.getBoundingClientRect();
    var fx = (clientX - rect.left) / (rect.width || 1);
    var fy = (clientY - rect.top) / (rect.height || 1);
    var mm = FP.clientToMm(svg, view, clientX, clientY);
    var nextW = view.w * factor;
    if (nextW < 800) nextW = 800;
    if (nextW > 80000) nextW = 80000;
    var nextH = nextW * (view.h / view.w);
    view.w = nextW;
    view.h = nextH;
    view.x = mm.x - fx * nextW;
    view.y = mm.y - fy * nextH;
  };

  FP.fitView = function (svg, view, page) {
    var rect = svg.getBoundingClientRect();
    var aspect = (rect.height || 1) / (rect.width || 1);
    var points = FP.pagePoints(page);
    var bounds = FP.boundsOf(points) || { minX: 0, minY: 0, maxX: 8000, maxY: 6000 };
    var padX = Math.max(600, (bounds.maxX - bounds.minX) * 0.12);
    var padY = Math.max(600, (bounds.maxY - bounds.minY) * 0.12);
    var minX = bounds.minX - padX;
    var minY = bounds.minY - padY;
    var bw = Math.max(1000, bounds.maxX - bounds.minX + padX * 2);
    var bh = Math.max(1000, bounds.maxY - bounds.minY + padY * 2);
    if (bh / bw < aspect) {
      var nextH = bw * aspect;
      minY -= (nextH - bh) / 2;
      bh = nextH;
    } else {
      var nextW = bh / aspect;
      minX -= (nextW - bw) / 2;
      bw = nextW;
    }
    view.x = minX;
    view.y = minY;
    view.w = bw;
    view.h = bh;
  };
})(typeof window !== 'undefined' ? window : globalThis);
