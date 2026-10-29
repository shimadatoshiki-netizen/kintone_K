(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan;
  var GAP_MM = 36;

  FP.PEN_COLORS = [
    { id: 'black', value: '#222222', label: '黒' },
    { id: 'blue', value: '#2f6fe0', label: '青' },
    { id: 'green', value: '#3caf4a', label: '緑' },
    { id: 'yellow', value: '#e6b400', label: '黄' },
    { id: 'red', value: '#e23b3b', label: '赤' }
  ];
  FP.PEN_WIDTHS = [
    { id: 'w1', value: 32, label: '太さ 1' },
    { id: 'w2', value: 56, label: '太さ 2' },
    { id: 'w3', value: 90, label: '太さ 3' },
    { id: 'w4', value: 140, label: '太さ 4' },
    { id: 'w5', value: 210, label: '太さ 5' }
  ];
  FP.penStyle = { color: '#222222', width: 90 };

  FP.paintStroke = function (stroke) {
    var points = (stroke && stroke.points) || [];
    var ink = stroke.color || '#222222';
    var width = stroke.width || 90;
    if (!points.length) return [];
    if (points.length === 1) {
      return [{
        tag: 'circle',
        attrs: {
          cx: points[0].x,
          cy: points[0].y,
          r: Math.max(width / 2, 8),
          fill: ink,
          stroke: 'none'
        }
      }];
    }
    return [{
      tag: 'polyline',
      attrs: {
        points: points.map(function (p) { return p.x + ',' + p.y; }).join(' '),
        fill: 'none',
        stroke: ink,
        'stroke-width': width,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      }
    }];
  };

  FP.strokeDistance = function (point, stroke) {
    var pts = (stroke && stroke.points) || [];
    if (!pts.length) return Infinity;
    if (pts.length === 1) return FP.dist(point, pts[0]);
    var best = Infinity;
    var i;
    for (i = 1; i < pts.length; i++) {
      var d = FP.distToSegment(point, pts[i - 1], pts[i]);
      if (d < best) best = d;
    }
    return best;
  };

  FP.strokeAnchor = function (stroke) {
    var pts = (stroke && stroke.points) || [];
    if (!pts.length) return null;
    var x = 0;
    var y = 0;
    var i;
    for (i = 0; i < pts.length; i++) {
      x += pts[i].x;
      y += pts[i].y;
    }
    return { x: x / pts.length, y: y / pts.length };
  };

  function pushPoint(draft, mm) {
    var last = draft.points[draft.points.length - 1];
    if (!last || FP.dist(last, mm) >= GAP_MM) draft.points.push({ x: mm.x, y: mm.y });
  }

  FP.registerTool({
    id: 'pen',
    label: 'ペン',
    onPointerDown: function (ctx, event) {
      ctx.selection = null;
      ctx.draft = {
        kind: 'pen',
        color: FP.penStyle.color,
        width: FP.penStyle.width,
        points: [{ x: event.mm.x, y: event.mm.y }]
      };
      ctx.render();
    },
    onPointerMove: function (ctx, event) {
      if (!ctx.draft || ctx.draft.kind !== 'pen') return;
      pushPoint(ctx.draft, event.mm);
      ctx.render();
    },
    onPointerUp: function (ctx, event) {
      if (!ctx.draft || ctx.draft.kind !== 'pen') return;
      var draft = ctx.draft;
      ctx.draft = null;
      if (event && event.mm) {
        var tip = draft.points[draft.points.length - 1];
        if (!tip || FP.dist(tip, event.mm) >= 8) draft.points.push({ x: event.mm.x, y: event.mm.y });
      }
      if (!draft.points.length) {
        ctx.render();
        return;
      }
      ctx.commit(function (page) {
        if (!page.strokes) page.strokes = [];
        page.strokes.push({
          id: FP.uid('k'),
          color: draft.color,
          width: draft.width,
          points: draft.points.map(function (p) { return { x: p.x, y: p.y }; })
        });
      });
    },
    cancel: function (ctx) {
      ctx.draft = null;
      ctx.render();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
