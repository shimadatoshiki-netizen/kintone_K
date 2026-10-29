(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan;

  function lastStroke(ink) {
    return ink.strokes[ink.strokes.length - 1];
  }

  function inkPoint(ink) {
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    var i;
    var j;
    for (i = 0; i < ink.strokes.length; i++) {
      for (j = 0; j < ink.strokes[i].length; j++) {
        var p = ink.strokes[i][j];
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
    if (!isFinite(minX)) return { x: 0, y: 0 };
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  }

  function finishInk(ctx) {
    var ink = ctx.ink;
    ctx.ink = null;
    if (!ink || !ink.strokes.length) {
      ctx.render();
      return;
    }
    var point = inkPoint(ink);
    var face = FP.faceAt(ctx.page(), point);
    var initial = FP.recognizeInitial(ink.strokes);
    var words = FP.wordsForInitial(initial);
    var glyph = {
      type: 'glyph',
      x: point.x,
      y: point.y,
      initial: initial,
      inside: !!face,
      word: ''
    };
    ctx.selection = glyph;
    if (words.length && ctx.placeWord) ctx.placeWord(glyph, words[0]);
    ctx.render();
    ctx.renderPanel(true);
  }

  FP.registerTool({
    id: 'text',
    label: '文字',
    onPointerDown: function (ctx, event) {
      if (!ctx.ink || !ctx.ink.strokes.length) {
        var label = FP.hitLabel(ctx.page(), event.mm);
        if (label) {
          if (ctx.ink && ctx.ink.timer) clearTimeout(ctx.ink.timer);
          ctx.ink = null;
          ctx.selection = {
            type: 'glyph',
            x: label.x,
            y: label.y,
            initial: FP.initialForWord(label.word),
            inside: label.kind === 'room',
            word: label.word,
            textId: label.textId || '',
            editing: true
          };
          ctx.render();
          ctx.renderPanel(true);
          return;
        }
      }
      if (ctx.ink && ctx.ink.timer) clearTimeout(ctx.ink.timer);
      if (!ctx.ink) ctx.ink = { strokes: [], timer: 0 };
      ctx.ink.strokes.push([{ x: event.mm.x, y: event.mm.y }]);
      ctx.selection = null;
      ctx.render();
    },
    onPointerMove: function (ctx, event) {
      if (!ctx.ink || !ctx.ink.strokes.length) return;
      var stroke = lastStroke(ctx.ink);
      var prev = stroke[stroke.length - 1];
      if (FP.dist(prev, event.mm) < 8) return;
      stroke.push({ x: event.mm.x, y: event.mm.y });
      ctx.render();
    },
    onPointerUp: function (ctx) {
      if (!ctx.ink) return;
      if (ctx.ink.timer) clearTimeout(ctx.ink.timer);
      ctx.ink.timer = setTimeout(function () { finishInk(ctx); }, 700);
    },
    cancel: function (ctx) {
      if (ctx.ink && ctx.ink.timer) clearTimeout(ctx.ink.timer);
      ctx.ink = null;
      ctx.render();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
