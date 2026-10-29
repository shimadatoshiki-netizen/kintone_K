(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan;
  var DRAG_MM = 400;

  FP.markerRadius = function (n) {
    return n >= 10 ? 340 : 280;
  };

  FP.markerFont = function (n) {
    return n >= 10 ? 230 : 300;
  };

  FP.nextMarkerNumber = function (page) {
    var n = 0;
    var i;
    var list = (page && page.symbols) || [];
    for (i = 0; i < list.length; i++) {
      if (list[i].kind === 'number' && list[i].n > n) n = list[i].n;
    }
    return n + 1;
  };

  FP.symbolAnchor = function (symbol) {
    if (!symbol) return null;
    if (symbol.kind === 'arrow') {
      return { x: (symbol.x1 + symbol.x2) / 2, y: (symbol.y1 + symbol.y2) / 2 };
    }
    if (isFinite(symbol.x) && isFinite(symbol.y)) return { x: symbol.x, y: symbol.y };
    return null;
  };

  FP.arrowParts = function (x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len;
    var uy = dy / len;
    var headLen = Math.min(300, Math.max(140, len * 0.42));
    if (headLen > len * 0.72) headLen = len * 0.72;
    var wing = headLen * 0.46;
    var bx = x2 - ux * headLen;
    var by = y2 - uy * headLen;
    var px = -uy;
    var py = ux;
    return {
      x1: x1,
      y1: y1,
      x2: bx,
      y2: by,
      head: [
        { x: x2, y: y2 },
        { x: bx + px * wing, y: by + py * wing },
        { x: bx - px * wing, y: by - py * wing }
      ]
    };
  };

  FP.paintMarker = function (symbol, color) {
    var ink = color || '#222222';
    if (!symbol) return [];
    if (symbol.kind === 'number') {
      var r = FP.markerRadius(symbol.n);
      return [
        {
          tag: 'circle',
          attrs: {
            cx: symbol.x,
            cy: symbol.y,
            r: r,
            fill: '#ffffff',
            stroke: ink,
            'stroke-width': 28
          }
        },
        {
          tag: 'text',
          attrs: {
            x: symbol.x,
            y: symbol.y,
            'text-anchor': 'middle',
            'dominant-baseline': 'central',
            'font-size': FP.markerFont(symbol.n),
            fill: ink,
            stroke: 'none',
            'font-family': 'sans-serif'
          },
          text: String(symbol.n)
        }
      ];
    }
    if (symbol.kind === 'arrow') {
      var parts = FP.arrowParts(symbol.x1, symbol.y1, symbol.x2, symbol.y2);
      return [
        {
          tag: 'line',
          attrs: {
            x1: parts.x1,
            y1: parts.y1,
            x2: parts.x2,
            y2: parts.y2,
            stroke: ink,
            'stroke-width': 36,
            'stroke-linecap': 'round'
          }
        },
        {
          tag: 'polygon',
          attrs: {
            points: parts.head.map(function (p) { return p.x + ',' + p.y; }).join(' '),
            fill: ink,
            stroke: ink,
            'stroke-width': 8,
            'stroke-linejoin': 'round'
          }
        }
      ];
    }
    return [];
  };

  FP.markerFromDraft = function (draft, page, step) {
    var a = FP.settlePoint({ x: draft.x1, y: draft.y1 }, [], step);
    var b = FP.settlePoint({ x: draft.x2, y: draft.y2 }, [], step);
    if (FP.dist(a, b) < DRAG_MM) {
      return { kind: 'number', x: a.x, y: a.y, n: FP.nextMarkerNumber(page) };
    }
    return { kind: 'arrow', x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  };

  FP.registerTool({
    id: 'mark',
    label: '記号',
    onPointerDown: function (ctx, event) {
      ctx.selection = null;
      ctx.draft = { kind: 'mark', x1: event.mm.x, y1: event.mm.y, x2: event.mm.x, y2: event.mm.y };
      ctx.render();
    },
    onPointerMove: function (ctx, event) {
      if (!ctx.draft || ctx.draft.kind !== 'mark') return;
      ctx.draft.x2 = event.mm.x;
      ctx.draft.y2 = event.mm.y;
      ctx.render();
    },
    onPointerUp: function (ctx) {
      if (!ctx.draft || ctx.draft.kind !== 'mark') return;
      var draft = ctx.draft;
      ctx.draft = null;
      var made = FP.markerFromDraft(draft, ctx.page(), FP.gridStep(ctx.view));
      ctx.commit(function (page) {
        if (!page.symbols) page.symbols = [];
        made.id = FP.uid('s');
        if (made.kind === 'number') made.n = FP.nextMarkerNumber(page);
        page.symbols.push(made);
      });
      ctx.selection = { type: 'symbol', id: made.id };
      ctx.renderPanel();
    },
    cancel: function (ctx) {
      ctx.draft = null;
      ctx.render();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
