(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan;
  var UNIT = 900;

  FP.TATAMI_UNIT = UNIT;

  function cover(cols, rows) {
    var used = [];
    var r;
    var c;
    for (r = 0; r < rows; r++) {
      used[r] = [];
      for (c = 0; c < cols; c++) used[r][c] = 0;
    }
    var cells = [];
    function take(c0, r0, cw, ch) {
      var i;
      var j;
      for (j = 0; j < ch; j++) {
        for (i = 0; i < cw; i++) used[r0 + j][c0 + i] = 1;
      }
      cells.push({ c: c0, r: r0, cw: cw, ch: ch });
    }
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        if (used[r][c]) continue;
        var preferH = r % 2 === 0;
        var canH = c + 1 < cols && !used[r][c + 1];
        var canV = r + 1 < rows && !used[r + 1][c];
        if (preferH && canH) take(c, r, 2, 1);
        else if (!preferH && canV) take(c, r, 1, 2);
        else if (canH) take(c, r, 2, 1);
        else if (canV) take(c, r, 1, 2);
        else take(c, r, 1, 1);
      }
    }
    return cells;
  }

  FP.layoutTatami = function (x1, y1, x2, y2) {
    var signX = x2 >= x1 ? 1 : -1;
    var signY = y2 >= y1 ? 1 : -1;
    var cols = Math.max(1, Math.round(Math.abs(x2 - x1) / UNIT));
    var rows = Math.max(1, Math.round(Math.abs(y2 - y1) / UNIT));
    if (cols === 1 && rows === 1) {
      if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) cols = 2;
      else rows = 2;
    }
    var w = cols * UNIT;
    var h = rows * UNIT;
    var x = signX > 0 ? x1 : x1 - w;
    var y = signY > 0 ? y1 : y1 - h;
    var cells = cover(cols, rows);
    return {
      x: x,
      y: y,
      w: w,
      h: h,
      mats: cells.map(function (cell) {
        return {
          x: x + cell.c * UNIT,
          y: y + cell.r * UNIT,
          w: cell.cw * UNIT,
          h: cell.ch * UNIT
        };
      })
    };
  };

  FP.paintTatami = function (group, stroke) {
    var ink = stroke || '#333333';
    var mats = (group && group.mats) || [];
    var parts = [];
    var i;
    for (i = 0; i < mats.length; i++) {
      var mat = mats[i];
      parts.push({
        tag: 'rect',
        attrs: {
          x: mat.x,
          y: mat.y,
          width: mat.w,
          height: mat.h,
          fill: '#f6f3ec',
          stroke: ink,
          'stroke-width': 1.4,
          'vector-effect': 'non-scaling-stroke'
        }
      });
    }
    return parts;
  };

  FP.tatamiAt = function (page, point) {
    var list = (page && page.tatami) || [];
    var i;
    var j;
    var best = null;
    var bestRank = -1;
    for (i = list.length - 1; i >= 0; i--) {
      if (!FP.layerShows(page, list[i])) continue;
      var mats = list[i].mats || [];
      var inside = false;
      for (j = 0; j < mats.length; j++) {
        var mat = mats[j];
        if (point.x >= mat.x && point.x <= mat.x + mat.w && point.y >= mat.y && point.y <= mat.y + mat.h) inside = true;
      }
      if (!inside) continue;
      var rank = FP.layerRank(page, list[i]);
      if (!best || rank > bestRank) {
        best = list[i];
        bestRank = rank;
      }
    }
    return best;
  };

  FP.tatamiFromDraft = function (draft, step) {
    var a = FP.settlePoint({ x: draft.x1, y: draft.y1 }, [], step);
    var b = FP.settlePoint({ x: draft.x2, y: draft.y2 }, [], step);
    return FP.layoutTatami(a.x, a.y, b.x, b.y);
  };

  FP.registerTool({
    id: 'tatami',
    label: '畳',
    onPointerDown: function (ctx, event) {
      ctx.selection = null;
      ctx.draft = { kind: 'tatami', x1: event.mm.x, y1: event.mm.y, x2: event.mm.x, y2: event.mm.y };
      ctx.render();
    },
    onPointerMove: function (ctx, event) {
      if (!ctx.draft || ctx.draft.kind !== 'tatami') return;
      ctx.draft.x2 = event.mm.x;
      ctx.draft.y2 = event.mm.y;
      ctx.render();
    },
    onPointerUp: function (ctx) {
      if (!ctx.draft || ctx.draft.kind !== 'tatami') return;
      var draft = ctx.draft;
      ctx.draft = null;
      if (Math.abs(draft.x2 - draft.x1) < 200 && Math.abs(draft.y2 - draft.y1) < 200) {
        ctx.render();
        return;
      }
      var laid = FP.tatamiFromDraft(draft, FP.gridStep(ctx.view));
      ctx.commit(function (page) {
        if (!page.tatami) page.tatami = [];
        var x = laid.x;
        var y = laid.y;
        var right = x + laid.w;
        var bottom = y + laid.h;
        var wallIds = [FP.uid('w'), FP.uid('w'), FP.uid('w'), FP.uid('w')];
        page.walls.push(
          { id: wallIds[0], x1: x, y1: y, x2: right, y2: y },
          { id: wallIds[1], x1: right, y1: y, x2: right, y2: bottom },
          { id: wallIds[2], x1: right, y1: bottom, x2: x, y2: bottom },
          { id: wallIds[3], x1: x, y1: bottom, x2: x, y2: y }
        );
        var roomId = FP.uid('r');
        page.rooms.push({
          id: roomId,
          name: '和室',
          cx: (x + right) / 2,
          cy: (y + bottom) / 2
        });
        laid.id = FP.uid('tm');
        laid.wallIds = wallIds;
        laid.roomId = roomId;
        page.tatami.push(laid);
      });
      ctx.selection = { type: 'tatami', id: laid.id };
      ctx.renderPanel();
    },
    cancel: function (ctx) {
      ctx.draft = null;
      ctx.render();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
