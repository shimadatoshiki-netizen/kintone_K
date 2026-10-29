(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(name, attrs) {
    var node = document.createElementNS(SVG_NS, name);
    var key;
    for (key in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, key)) node.setAttribute(key, attrs[key]);
    }
    return node;
  }

  function paintParts(svg, parts) {
    var i;
    for (i = 0; i < (parts || []).length; i++) {
      var node = svg.appendChild(svgEl(parts[i].tag, parts[i].attrs));
      if (parts[i].text != null) node.textContent = parts[i].text;
    }
  }

  function findById(list, id) {
    var i;
    for (i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  FP.openEditor = function (opts) {
    var existing = document.querySelector('.fp-modal');
    if (existing) {
      existing.style.setProperty('display', 'flex', 'important');
      existing.style.setProperty('z-index', '2147483646', 'important');
      return;
    }
    var shell = FP.mountModal();
    var closed = false;
    var destroySession = null;

    function removeShell() {
      closed = true;
      if (destroySession) destroySession();
      else {
        shell.root.remove();
        document.body.classList.remove('fp-modal-open');
      }
    }

    document.body.appendChild(shell.root);
    document.body.classList.add('fp-modal-open');
    shell.status.textContent = '読み込み中…';
    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'fp-btn';
    cancel.textContent = '閉じる';
    cancel.addEventListener('click', removeShell);
    shell.actions.appendChild(cancel);

    FP.loadDocument(opts.record).then(function (doc) {
      if (closed) return;
      shell.actions.innerHTML = '';
      destroySession = startSession(shell, doc, opts, removeShell);
    }).catch(function (error) {
      if (closed) return;
      shell.status.textContent = (error && error.message) || '読み込みに失敗しました';
      if (error && error.code === 'SCHEMA') {
        var reset = document.createElement('button');
        reset.type = 'button';
        reset.className = 'fp-btn';
        reset.textContent = '空の間取りで始める';
        reset.addEventListener('click', function () {
          if (closed) return;
          shell.actions.innerHTML = '';
          shell.status.textContent = '';
          destroySession = startSession(shell, FP.createEmptyDocument(), opts, removeShell);
        });
        shell.status.appendChild(reset);
      }
    });
  };

  function startSession(shell, initialDoc, opts, removeShell) {
    var state = { doc: initialDoc };
    var history = FP.createHistory(state.doc);
    var commitHistory = history.commit;
    history.commit = function (doc) {
      FP.preparePage(FP.activePage(doc));
      return commitHistory(doc);
    };
    var saved = FP.stringifyDocument(state.doc);
    var toolId = 'select';
    var saving = false;
    var raf = 0;
    var pinchBase = null;
    var alive = true;
    var wordPop = document.createElement('div');
    wordPop.className = 'fp-word-pop';
    wordPop.style.display = 'none';
    shell.svg.parentElement.appendChild(wordPop);

    var ctx = {
      svg: shell.svg,
      view: { x: -1000, y: -1000, w: 12000, h: 9000 },
      draft: null,
      selection: null,
      drag: null,
      panDrag: null,
      pendingText: null,
      page: function () { return FP.activePage(state.doc); },
      snapFree: function (mm) {
        return FP.snapFree(mm, FP.wallVertices(ctx.page(), null));
      },
      snapWallEnd: function (start, mm, vertices) {
        return FP.snapWallEnd(start, mm, vertices || FP.wallVertices(ctx.page(), null));
      },
      tolMm: function () {
        var rect = shell.svg.getBoundingClientRect();
        return Math.max(90, ctx.view.w / (rect.width || 1) * 16);
      },
      render: scheduleRender,
      renderPanel: renderPanel,
      placeWord: placeGlyphWord,
      commit: function (mutator) {
        mutator(ctx.page());
        FP.syncRoomAnchors(ctx.page());
        history.commit(state.doc);
        syncButtons();
        scheduleRender();
      },
      endGesture: function () {
        FP.syncRoomAnchors(ctx.page());
        history.commit(state.doc);
        syncButtons();
        scheduleRender();
        renderPanel();
      }
    };

    function setStatus(text) {
      shell.status.textContent = text;
    }

    function syncButtons() {
      FP.syncActions(shell.actions, {
        canUndo: history.canUndo(),
        canRedo: history.canRedo(),
        areaVisible: ctx.page().areaVisible,
        canDelete: canDeleteSelection()
      });
      var save = shell.actions.querySelector('[data-act="save"]');
      if (save) save.disabled = saving;
      var saveClose = shell.actions.querySelector('[data-act="save-close"]');
      if (saveClose) saveClose.disabled = saving;
    }

    function scheduleRender() {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        if (alive) renderNow();
      });
    }

    function renderNow() {
      var page = ctx.page();
      var view = ctx.view;
      var svg = shell.svg;
      var rect = svg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        var aspect = rect.height / rect.width;
        if (Math.abs(view.h / view.w - aspect) > 0.02) {
          var midY = view.y + view.h / 2;
          view.h = view.w * aspect;
          view.y = midY - view.h / 2;
        }
      }
      svg.setAttribute('viewBox', [view.x, view.y, view.w, view.h].join(' '));
      while (svg.firstChild) svg.removeChild(svg.firstChild);

      var step = FP.gridStep(view);
      var x0 = Math.ceil(view.x / step) * step;
      var y0 = Math.ceil(view.y / step) * step;
      var x;
      var y;
      for (x = x0; x < view.x + view.w; x += step) {
        svg.appendChild(svgEl('line', {
          x1: x, y1: view.y, x2: x, y2: view.y + view.h,
          stroke: Math.round(x) % 1000 === 0 ? '#c5ccd6' : '#e6eaf0',
          'stroke-width': Math.round(x) % 1000 === 0 ? 1.5 : 1,
          'vector-effect': 'non-scaling-stroke'
        }));
      }
      for (y = y0; y < view.y + view.h; y += step) {
        svg.appendChild(svgEl('line', {
          x1: view.x, y1: y, x2: view.x + view.w, y2: y,
          stroke: Math.round(y) % 1000 === 0 ? '#c5ccd6' : '#e6eaf0',
          'stroke-width': Math.round(y) % 1000 === 0 ? 1.5 : 1,
          'vector-effect': 'non-scaling-stroke'
        }));
      }
      if (ctx.snapGuides) {
        var guide;
        for (i = 0; i < (ctx.snapGuides.x || []).length; i++) {
          guide = ctx.snapGuides.x[i];
          svg.appendChild(svgEl('line', {
            x1: guide, y1: view.y, x2: guide, y2: view.y + view.h,
            stroke: '#2f6fad',
            'stroke-width': 2.5,
            'vector-effect': 'non-scaling-stroke'
          }));
        }
        for (i = 0; i < (ctx.snapGuides.y || []).length; i++) {
          guide = ctx.snapGuides.y[i];
          svg.appendChild(svgEl('line', {
            x1: view.x, y1: guide, x2: view.x + view.w, y2: guide,
            stroke: '#2f6fad',
            'stroke-width': 2.5,
            'vector-effect': 'non-scaling-stroke'
          }));
        }
      }

      var drawTatami = FP.visibleSorted(page, page.tatami);
      var drawWalls = FP.visibleSorted(page, page.walls);
      var drawTexts = FP.visibleSorted(page, page.texts);
      var drawSymbols = FP.visibleSorted(page, page.symbols);
      var drawStrokes = FP.visibleSorted(page, page.strokes);
      var faces = FP.detectFaces(drawWalls);
      var pairs = FP.matchRooms(FP.visibleSorted(page, page.rooms), faces);
      var i;
      for (i = 0; i < pairs.length; i++) {
        var face = pairs[i].face;
        var selectedRoom = ctx.selection && ctx.selection.type === 'room' &&
          FP.pointInPoly({ x: ctx.selection.x, y: ctx.selection.y }, face.points);
        svg.appendChild(svgEl('polygon', {
          points: face.points.map(function (p) { return p.x + ',' + p.y; }).join(' '),
          fill: FP.roomShadeFill(pairs[i].room && pairs[i].room.shade) || (selectedRoom ? '#b9d3ea' : '#d7e6f4'),
          'fill-opacity': '0.85',
          stroke: 'none'
        }));
      }

      for (i = 0; i < drawTatami.length; i++) {
        var tatamiGroup = drawTatami[i];
        var tatamiSelected = ctx.selection && ctx.selection.type === 'tatami' && ctx.selection.id === tatamiGroup.id;
        paintParts(svg, FP.paintTatami(tatamiGroup, tatamiSelected ? '#1d4e89' : '#333333'));
      }

      for (i = 0; i < drawWalls.length; i++) {
        var wall = drawWalls[i];
        var selected = ctx.selection && ctx.selection.type === 'wall' && ctx.selection.id === wall.id;
        svg.appendChild(svgEl('line', {
          x1: wall.x1, y1: wall.y1, x2: wall.x2, y2: wall.y2,
          stroke: selected ? '#1d4e89' : '#222222',
          'stroke-width': selected ? 5 : 3,
          'stroke-linecap': 'square',
          'vector-effect': 'non-scaling-stroke'
        }));
      }

      if (ctx.draft && ctx.draft.kind === 'rect') {
        svg.appendChild(svgEl('rect', {
          x: Math.min(ctx.draft.x1, ctx.draft.x2),
          y: Math.min(ctx.draft.y1, ctx.draft.y2),
          width: Math.abs(ctx.draft.x2 - ctx.draft.x1),
          height: Math.abs(ctx.draft.y2 - ctx.draft.y1),
          fill: 'none',
          stroke: '#8ea0b5',
          'stroke-width': 1.25,
          'vector-effect': 'non-scaling-stroke'
        }));
      } else if (ctx.draft && ctx.draft.kind === 'path') {
        var scrubTrace = FP.traceTip(ctx.draft);
        var scrubbing = FP.isScrub(scrubTrace);
        if (scrubbing) {
          svg.appendChild(svgEl('polyline', {
            points: scrubTrace.map(function (p) { return p.x + ',' + p.y; }).join(' '),
            fill: 'none',
            stroke: '#c45555',
            'stroke-width': 1.25,
            'stroke-linejoin': 'round',
            'stroke-linecap': 'round',
            'vector-effect': 'non-scaling-stroke'
          }));
          var marks = FP.scrubMarks(drawWalls, scrubTrace, FP.scrubRadius(ctx.tolMm()));
          for (i = 0; i < marks.length; i++) {
            svg.appendChild(svgEl('line', {
              x1: marks[i].x1, y1: marks[i].y1, x2: marks[i].x2, y2: marks[i].y2,
              stroke: '#d25b5b',
              'stroke-width': 8,
              'stroke-linecap': 'square',
              'vector-effect': 'non-scaling-stroke'
            }));
          }
        } else {
          var seq = FP.strokePreview(ctx.draft);
          if (seq.length >= 2) {
            svg.appendChild(svgEl('polyline', {
              points: seq.map(function (p) { return p.x + ',' + p.y; }).join(' '),
              fill: 'none',
              stroke: '#8ea0b5',
              'stroke-width': 1.25,
              'stroke-linejoin': 'miter',
              'vector-effect': 'non-scaling-stroke'
            }));
          }
          for (i = 0; i < ctx.draft.points.length; i++) {
            svg.appendChild(svgEl('circle', {
              cx: ctx.draft.points[i].x,
              cy: ctx.draft.points[i].y,
              r: 70,
              fill: '#8ea0b5',
              stroke: 'none'
            }));
          }
        }
      } else if (ctx.draft && ctx.draft.kind === 'mark') {
        paintParts(svg, FP.paintMarker(FP.markerFromDraft(ctx.draft, page, step), '#8ea0b5'));
      } else if (ctx.draft && ctx.draft.kind === 'pen') {
        paintParts(svg, FP.paintStroke(ctx.draft));
      } else if (ctx.draft && ctx.draft.kind === 'tatami') {
        var tatamiDraft = FP.tatamiFromDraft(ctx.draft, step);
        paintParts(svg, FP.paintTatami(tatamiDraft, '#b7b1a6'));
        svg.appendChild(svgEl('rect', {
          x: tatamiDraft.x,
          y: tatamiDraft.y,
          width: tatamiDraft.w,
          height: tatamiDraft.h,
          fill: 'none',
          stroke: '#222222',
          'stroke-width': 3,
          'vector-effect': 'non-scaling-stroke'
        }));
      } else if (ctx.draft) {
        svg.appendChild(svgEl('line', {
          x1: ctx.draft.x1, y1: ctx.draft.y1, x2: ctx.draft.x2, y2: ctx.draft.y2,
          stroke: '#8ea0b5',
          'stroke-width': 1.25,
          'vector-effect': 'non-scaling-stroke'
        }));
      }

      for (i = 0; i < pairs.length; i++) {
        face = pairs[i].face;
        if (pairs[i].room && pairs[i].room.name) {
          svg.appendChild(svgEl('text', {
            x: face.cx,
            y: face.cy - (page.areaVisible ? 90 : 0),
            'text-anchor': 'middle',
            'dominant-baseline': 'middle',
            'font-size': 280,
            fill: ctx.selection && ctx.selection.type === 'glyph' && ctx.selection.editing && !ctx.selection.textId && ctx.selection.word === pairs[i].room.name ? '#1d4e89' : '#222222',
            'font-family': 'sans-serif'
          })).textContent = pairs[i].room.name;
        }
        if (page.areaVisible) {
          svg.appendChild(svgEl('text', {
            x: face.cx,
            y: face.cy + 190,
            'text-anchor': 'middle',
            'dominant-baseline': 'middle',
            'font-size': 220,
            fill: '#555555',
            'font-family': 'sans-serif'
          })).textContent = FP.formatArea(face.areaM2) + '㎡';
        }
      }

      for (i = 0; i < drawTexts.length; i++) {
        var text = drawTexts[i];
        var textSelected = (ctx.selection && ctx.selection.type === 'text' && ctx.selection.id === text.id) ||
          (ctx.selection && ctx.selection.type === 'glyph' && ctx.selection.textId === text.id);
        var node = svg.appendChild(svgEl('text', {
          x: text.x,
          y: text.y,
          'text-anchor': 'middle',
          'dominant-baseline': 'middle',
          'font-size': text.sizeMm || 280,
          fill: textSelected ? '#1d4e89' : '#222222',
          'font-family': 'sans-serif'
        }));
        node.textContent = text.text || '';
      }

      for (i = 0; i < drawSymbols.length; i++) {
        var symbol = drawSymbols[i];
        var symbolColor = ctx.selection && ctx.selection.type === 'symbol' && ctx.selection.id === symbol.id ? '#1d4e89' : '#222222';
        paintParts(svg, FP.paintMarker(symbol, symbolColor));
      }

      for (i = 0; i < drawStrokes.length; i++) {
        var stroke = drawStrokes[i];
        var strokeSelected = ctx.selection && ctx.selection.type === 'stroke' && ctx.selection.id === stroke.id;
        if (strokeSelected) {
          paintParts(svg, FP.paintStroke({ points: stroke.points, color: '#ffffff', width: stroke.width + 46 }));
        }
        paintParts(svg, FP.paintStroke(stroke));
      }

      if (ctx.ink && ctx.ink.strokes) {
        for (i = 0; i < ctx.ink.strokes.length; i++) {
          var inkStroke = ctx.ink.strokes[i];
          if (inkStroke.length < 2) continue;
          svg.appendChild(svgEl('polyline', {
            points: inkStroke.map(function (p) { return p.x + ',' + p.y; }).join(' '),
            fill: 'none',
            stroke: '#1d4e89',
            'stroke-width': 2,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
            'vector-effect': 'non-scaling-stroke'
          }));
        }
      }

      if (ctx.selection && ctx.selection.type === 'wall') {
        var selectedWall = findById(page.walls, ctx.selection.id);
        if (selectedWall && FP.layerShows(page, selectedWall)) {
          var radius = ctx.tolMm() * 0.55;
          svg.appendChild(svgEl('circle', { cx: selectedWall.x1, cy: selectedWall.y1, r: radius, fill: '#ffffff', stroke: '#1d4e89', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }));
          svg.appendChild(svgEl('circle', { cx: selectedWall.x2, cy: selectedWall.y2, r: radius, fill: '#ffffff', stroke: '#1d4e89', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }));
        }
      }

      if (ctx.draft && ctx.draft.kind === 'rect') {
        var settled = FP.settleRect(
          { x: ctx.draft.x1, y: ctx.draft.y1 },
          { x: ctx.draft.x2, y: ctx.draft.y2 },
          FP.wallVertices(page, null),
          step
        );
        var width = Math.round(Math.abs(settled.x2 - settled.x1));
        var height = Math.round(Math.abs(settled.y2 - settled.y1));
        setStatus('四角 ' + width + ' × ' + height + ' mm。離すと実線になります。');
      } else if (ctx.draft && ctx.draft.kind === 'path') {
        if (FP.isScrub(FP.traceTip(ctx.draft))) {
          setStatus('こすった箇所を消します。離すと消えます。');
        } else {
          var drawn = FP.finishStroke(ctx.draft);
          setStatus('線 ' + Math.max(0, drawn.length - 1) + '本。斜めもそのまま。離すと実線になります。');
        }
      } else if (ctx.draft && ctx.draft.kind === 'pen') {
        setStatus('書いています。');
      } else if (ctx.draft && ctx.draft.kind === 'tatami') {
        setStatus('離すと、外側だけ実線になり、中央に和室と入ります。');
      } else if (ctx.draft && ctx.draft.kind === 'mark') {
        var markerPreview = FP.markerFromDraft(ctx.draft, page, step);
        setStatus(markerPreview.kind === 'number'
          ? '離すと番号 ' + markerPreview.n + ' を置きます。'
          : '離すと矢印を置きます。');
      } else if (ctx.draft) {
        var draftLen = Math.round(FP.dist({ x: ctx.draft.x1, y: ctx.draft.y1 }, { x: ctx.draft.x2, y: ctx.draft.y2 }));
        setStatus('壁 ' + draftLen + ' mm');
      } else if (ctx.ink) {
        setStatus('頭文字を書いてください。少し待つと、言葉を入力できます。');
      } else if (ctx.selection && ctx.selection.type === 'room' && !saving) {
        setStatus('部屋の中をドラッグすると、図形ごと移動します。線は、その線をドラッグします。');
      } else if (ctx.selection && ctx.selection.type === 'glyph') {
        setStatus(ctx.selection.word
          ? '「' + ctx.selection.word + '」を置きました。図の上の候補で替えられます。'
          : (ctx.selection.initial
            ? '頭文字「' + ctx.selection.initial + '」。図の上の候補から選べます。'
            : '頭文字を判別できませんでした。図の上から選ぶか、キーボードで入力してください。'));
      } else if (toolId === 'mark' && !saving) {
        setStatus('タップで番号 ' + FP.nextMarkerNumber(page) + '。ドラッグすると矢印になります。');
      } else if (toolId === 'pen' && !saving) {
        setStatus('色と太さを選んで、そのまま書けます。');
      } else if (toolId === 'tatami' && !saving) {
        setStatus('ドラッグすると、外側だけ実線になり、中央に和室と入ります。');
      } else if (!saving) {
        var names = { select: '選択', wall: '四角', path: '線', text: '文字', pen: 'ペン', tatami: '畳', mark: '記号', pan: '移動' };
        setStatus((names[toolId] || '') + '。線は角を折って描けます。消すときはギザギザにこすってください。文字は四角の中に頭文字を書きます。');
      }
      updateWordPop();
      syncButtons();
    }

    function placeGlyphWord(glyph, value) {
      var word = String(value || '').replace(/^\s+|\s+$/g, '');
      if (!glyph || !word) return;
      var page = ctx.page();
      if (glyph.textId) {
        var text = findById(page.texts, glyph.textId);
        if (!text) {
          glyph.textId = FP.uid('t');
          page.texts.push({ id: glyph.textId, x: glyph.x, y: glyph.y, text: word, sizeMm: 280 });
        } else {
          text.text = word;
        }
      } else {
        var face = FP.faceAt(page, { x: glyph.x, y: glyph.y });
        if (face) {
          var pairs = FP.matchRooms(page.rooms || [], [face]);
          var room = pairs[0] && pairs[0].room;
          if (!room) page.rooms.push({ id: FP.uid('r'), name: word, cx: face.cx, cy: face.cy });
          else {
            room.name = word;
            room.cx = face.cx;
            room.cy = face.cy;
          }
        } else {
          glyph.textId = FP.uid('t');
          page.texts.push({ id: glyph.textId, x: glyph.x, y: glyph.y, text: word, sizeMm: 280 });
        }
      }
      glyph.word = word;
      history.commit(state.doc);
      syncButtons();
      scheduleRender();
      renderPanel();
    }

    function clearGlyphWord(glyph) {
      if (!glyph) return;
      var page = ctx.page();
      if (glyph.textId) {
        page.texts = page.texts.filter(function (text) { return text.id !== glyph.textId; });
      } else {
        var face = FP.faceAt(page, { x: glyph.x, y: glyph.y });
        if (face && glyph.word) {
          var pairs = FP.matchRooms(page.rooms || [], [face]);
          var room = pairs[0] && pairs[0].room;
          if (room && room.name === glyph.word) room.name = '';
          FP.syncRoomAnchors(page);
        }
      }
      ctx.selection = null;
      history.commit(state.doc);
      syncButtons();
      scheduleRender();
      renderPanel();
    }

    function updateWordPop() {
      var glyph = ctx.selection && ctx.selection.type === 'glyph' ? ctx.selection : null;
      if (!glyph) {
        wordPop.style.display = 'none';
        wordPop.removeAttribute('data-sig');
        return;
      }
      var words = FP.wordsForInitial(glyph.initial);
      if (!words.length) words = ['洗面所', 'トイレ', '風呂', 'キッチン', '洋室', '和室', '居間', '廊下', 'リビング', '玄関'];
      var sig = (glyph.editing ? 'edit' : 'new') + '|' + glyph.initial + '|' + (glyph.word || '') + '|' + words.join(',');
      if (wordPop.getAttribute('data-sig') !== sig) {
        var keyboardOpen = !!wordPop.querySelector('input');
        wordPop.setAttribute('data-sig', sig);
        wordPop.innerHTML = '';
        var keyRow = document.createElement('div');
        keyRow.className = 'fp-word-pop-row';
        var keyBtn = document.createElement('button');
        keyBtn.type = 'button';
        keyBtn.textContent = 'キーボードで入力';
        keyBtn.addEventListener('click', function () {
          var input = wordPop.querySelector('input');
          if (!input) {
            input = document.createElement('input');
            input.type = 'text';
            input.placeholder = glyph.initial ? glyph.initial + '…' : '部屋名';
            input.value = glyph.word || '';
            input.addEventListener('keydown', function (event) {
              if (event.key !== 'Enter') return;
              placeGlyphWord(glyph, input.value);
            });
            keyRow.appendChild(input);
          }
          input.focus();
        });
        keyRow.appendChild(keyBtn);
        if (keyboardOpen) keyBtn.click();
        var row = document.createElement('div');
        row.className = 'fp-word-pop-row';
        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.textContent = glyph.editing ? '削除' : 'キャンセル';
        cancel.addEventListener('click', function () { clearGlyphWord(glyph); });
        row.appendChild(cancel);
        words.forEach(function (word) {
          var button = document.createElement('button');
          button.type = 'button';
          button.className = word === glyph.word ? 'is-active' : '';
          button.textContent = word;
          button.addEventListener('click', function () { placeGlyphWord(glyph, word); });
          row.appendChild(button);
        });
        wordPop.appendChild(keyRow);
        wordPop.appendChild(row);
      }
      var rect = shell.svg.getBoundingClientRect();
      var stage = shell.svg.parentElement.getBoundingClientRect();
      var px = rect.left + (glyph.x - ctx.view.x) / ctx.view.w * rect.width - stage.left;
      var py = rect.top + (glyph.y - ctx.view.y) / ctx.view.h * rect.height - stage.top;
      wordPop.style.display = 'flex';
      var width = wordPop.offsetWidth || 240;
      var height = wordPop.offsetHeight || 80;
      var left = px - 12;
      var top = py - height - 18;
      var limit = (stage.width || 0) - width - 8;
      if (left > limit) left = limit;
      if (left < 8) left = 8;
      if (top < 8) top = py + 28;
      wordPop.style.left = left + 'px';
      wordPop.style.top = top + 'px';
    }

    function roomForFace(page, face, create) {
      var pairs = FP.matchRooms(page.rooms || [], [face]);
      var room = pairs[0] && pairs[0].room;
      if (room) {
        room.cx = face.cx;
        room.cy = face.cy;
        return room;
      }
      if (!create) return null;
      room = { id: FP.uid('r'), name: '', cx: face.cx, cy: face.cy, shade: '' };
      page.rooms.push(room);
      return room;
    }

    function renderPanel(force) {
      FP.renderProperties(shell.props, {
        page: ctx.page(),
        selection: ctx.selection,
        force: !!force,
        onWallLength: function (id, mm) {
          var wall = findById(ctx.page().walls, id);
          if (!wall || !isFinite(mm) || mm < FP.MIN_WALL_MM) return;
          var len = FP.wallLength(wall) || 1;
          wall.x2 = wall.x1 + (wall.x2 - wall.x1) / len * mm;
          wall.y2 = wall.y1 + (wall.y2 - wall.y1) / len * mm;
          FP.syncRoomAnchors(ctx.page());
          history.commit(state.doc);
          syncButtons();
          scheduleRender();
        },
        onDeleteWall: function (id) {
          var page = ctx.page();
          page.walls = page.walls.filter(function (wall) { return wall.id !== id; });
          ctx.selection = null;
          FP.syncRoomAnchors(page);
          history.commit(state.doc);
          syncButtons();
          scheduleRender();
          renderPanel();
        },
        onText: function (id, value) {
          var text = findById(ctx.page().texts, id);
          if (!text) return;
          text.text = value;
          scheduleRender();
        },
        onTextCommit: function () {
          ctx.page().rooms = (ctx.page().rooms || []).filter(function (room) { return room.name || FP.roomShadeFill(room.shade); });
          history.commit(state.doc);
          syncButtons();
        },
        onRoomName: function (face, value) {
          var page = ctx.page();
          var room = roomForFace(page, face, !!value);
          if (!room) return;
          room.name = value;
          scheduleRender();
        },
        onRoomShade: function (face, shade) {
          var page = ctx.page();
          var room = roomForFace(page, face, true);
          if (!room) return;
          room.shade = FP.roomShadeFill(shade) ? shade : '';
          if (!room.name && !room.shade) {
            page.rooms = page.rooms.filter(function (item) { return item.id !== room.id; });
          }
          history.commit(state.doc);
          syncButtons();
          scheduleRender();
          renderPanel();
        },
        onDeleteText: function (id) {
          var page = ctx.page();
          page.texts = page.texts.filter(function (text) { return text.id !== id; });
          ctx.selection = null;
          history.commit(state.doc);
          syncButtons();
          scheduleRender();
          renderPanel();
        },
        onGlyphWord: function (glyph, value) {
          placeGlyphWord(glyph, value);
        }
      });
    }

    function eventMm(event) {
      return FP.clientToMm(shell.svg, ctx.view, event.clientX, event.clientY);
    }

    function toolEvent(event) {
      var mm = eventMm(event);
      return {
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        clientX: event.clientX,
        clientY: event.clientY,
        mm: mm
      };
    }

    function currentTool() {
      return FP.getTool(toolId);
    }

    function setTool(id) {
      var prev = currentTool();
      if (prev && prev.cancel) prev.cancel(ctx);
      toolId = id;
      FP.fillTools(shell.tools, toolId, setTool);
    }

    function applyHistory(next) {
      if (!next) return;
      state.doc = next;
      ctx.selection = null;
      ctx.draft = null;
      ctx.drag = null;
      syncButtons();
      scheduleRender();
      renderPanel();
    }

    function onAction(id, value) {
      if (id === 'undo') applyHistory(history.undo());
      else if (id === 'redo') applyHistory(history.redo());
      else if (id === 'zoom-in' || id === 'zoom-out') {
        var rect = shell.svg.getBoundingClientRect();
        FP.zoomViewAt(shell.svg, ctx.view, rect.left + rect.width / 2, rect.top + rect.height / 2, id === 'zoom-in' ? 0.8 : 1.25);
        scheduleRender();
      } else if (id === 'fit') {
        FP.fitView(shell.svg, ctx.view, ctx.page());
        scheduleRender();
      } else if (id === 'area') {
        ctx.page().areaVisible = !!value;
        history.commit(state.doc);
        syncButtons();
        scheduleRender();
      }       else if (id === 'save') save();
      else if (id === 'save-close') save(true);
      else if (id === 'close') close();
      else if (id === 'delete') deleteSelection();
    }

    function canDeleteSelection() {
      var sel = ctx.selection;
      return !!(sel && (sel.type === 'wall' || sel.type === 'text' || sel.type === 'room' || sel.type === 'glyph' || sel.type === 'symbol' || sel.type === 'stroke' || sel.type === 'tatami'));
    }

    function deleteSelection() {
      var sel = ctx.selection;
      if (!sel) return;
      if (sel.type === 'glyph') {
        clearGlyphWord(sel);
        return;
      }
      var page = ctx.page();
      if (sel.type === 'wall') {
        page.walls = page.walls.filter(function (wall) { return wall.id !== sel.id; });
      } else if (sel.type === 'text') {
        page.texts = page.texts.filter(function (text) { return text.id !== sel.id; });
      } else if (sel.type === 'symbol') {
        page.symbols = (page.symbols || []).filter(function (symbol) { return symbol.id !== sel.id; });
      } else if (sel.type === 'stroke') {
        page.strokes = (page.strokes || []).filter(function (stroke) { return stroke.id !== sel.id; });
      } else if (sel.type === 'tatami') {
        var tatamiGroup = null;
        var ti;
        for (ti = 0; ti < (page.tatami || []).length; ti++) {
          if (page.tatami[ti].id === sel.id) tatamiGroup = page.tatami[ti];
        }
        if (tatamiGroup && tatamiGroup.wallIds && tatamiGroup.wallIds.length) {
          var dropWall = {};
          tatamiGroup.wallIds.forEach(function (id) { dropWall[id] = 1; });
          page.walls = page.walls.filter(function (wall) { return !dropWall[wall.id]; });
        }
        if (tatamiGroup && tatamiGroup.roomId) {
          page.rooms = (page.rooms || []).filter(function (room) { return room.id !== tatamiGroup.roomId; });
        }
        page.tatami = (page.tatami || []).filter(function (item) { return item.id !== sel.id; });
      } else if (sel.type === 'room') {
        var face = FP.faceAt(page, { x: sel.x, y: sel.y });
        if (!face) return;
        var ids = {};
        FP.wallsTouchingFace(page, face).forEach(function (id) { ids[id] = 1; });
        page.walls = page.walls.filter(function (wall) { return !ids[wall.id]; });
        page.texts = page.texts.filter(function (text) {
          return !FP.pointInPoly({ x: text.x, y: text.y }, face.points);
        });
        page.symbols = (page.symbols || []).filter(function (symbol) {
          var anchor = FP.symbolAnchor(symbol);
          return !anchor || !FP.pointInPoly(anchor, face.points);
        });
        page.strokes = (page.strokes || []).filter(function (stroke) {
          var anchor = FP.strokeAnchor(stroke);
          return !anchor || !FP.pointInPoly(anchor, face.points);
        });
        page.tatami = (page.tatami || []).filter(function (item) {
          return !FP.pointInPoly({ x: item.x + item.w / 2, y: item.y + item.h / 2 }, face.points);
        });
      } else {
        return;
      }
      ctx.selection = null;
      FP.syncRoomAnchors(page);
      history.commit(state.doc);
      syncButtons();
      scheduleRender();
      renderPanel();
    }

    function save(andClose) {
      if (saving) return;
      if (shell.props.contains(document.activeElement)) document.activeElement.blur();
      if (andClose && FP.stringifyDocument(state.doc) === saved) {
        removeShell();
        return;
      }
      if (!opts.editable) {
        setStatus('レコードの編集画面で保存してください。');
        return;
      }
      saving = true;
      syncButtons();
      setStatus('保存しています…');
      var built = FP.buildPlanSvg(state.doc);
      FP.svgToPngBlob(built).catch(function () { return null; }).then(function (png) {
        return FP.saveDocument(state.doc, png).then(function (keys) {
          saved = FP.stringifyDocument(state.doc);
          if (opts.onSaved) opts.onSaved(keys, png);
          if (andClose) {
            removeShell();
            return;
          }
          setStatus('間取りを記録しました。画面上部の保存でレコードに確定してください。');
        });
      }).catch(function (error) {
        setStatus((error && error.message) || '保存に失敗しました');
      }).then(function () {
        saving = false;
        if (alive) syncButtons();
      });
    }

    function close() {
      if (shell.props.contains(document.activeElement)) document.activeElement.blur();
      if (FP.stringifyDocument(state.doc) !== saved) {
        if (!window.confirm('保存していない変更は破棄されます。閉じますか？')) return;
      }
      removeShell();
    }

    function onKey(event) {
      if (!alive) return;
      var typing = event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA');
      var key = event.key;
      if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'z') {
        if (typing) return;
        event.preventDefault();
        applyHistory(event.shiftKey ? history.redo() : history.undo());
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'y') {
        if (typing) return;
        event.preventDefault();
        applyHistory(history.redo());
        return;
      }
      if (key === 'Escape') {
        var tool = currentTool();
        if (ctx.ink || ctx.draft || ctx.drag) {
          if (tool && tool.cancel) tool.cancel(ctx);
          if (ctx.selection && ctx.selection.type === 'glyph') ctx.selection = null;
          scheduleRender();
          renderPanel();
          return;
        }
        if (ctx.selection && ctx.selection.type === 'glyph') {
          ctx.selection = null;
          renderPanel();
          return;
        }
        close();
        return;
      }
      if ((key === 'Delete' || key === 'Backspace') && !typing && canDeleteSelection()) {
        event.preventDefault();
        deleteSelection();
      }
    }

    function onWheel(event) {
      event.preventDefault();
      var rect = shell.svg.getBoundingClientRect();
      var dx = event.deltaX;
      var dy = event.deltaY;
      if (event.deltaMode === 1) {
        dx *= 16;
        dy *= 16;
      } else if (event.deltaMode === 2) {
        dx *= rect.width || 1;
        dy *= rect.height || 1;
      }
      if (event.ctrlKey || event.metaKey) {
        FP.zoomViewAt(shell.svg, ctx.view, event.clientX, event.clientY, dy > 0 ? 1.12 : 0.88);
        scheduleRender();
        return;
      }
      ctx.view.x += dx / (rect.width || 1) * ctx.view.w;
      ctx.view.y += dy / (rect.height || 1) * ctx.view.h;
      scheduleRender();
    }

    var detachPointer = FP.attachPointers(shell.svg, {
      cancel: function () {
        var tool = currentTool();
        if (tool && tool.cancel) tool.cancel(ctx);
      },
      down: function (event) {
        var tool = currentTool();
        if (tool && tool.onPointerDown) tool.onPointerDown(ctx, toolEvent(event));
      },
      move: function (event) {
        var tool = currentTool();
        if (tool && tool.onPointerMove) tool.onPointerMove(ctx, toolEvent(event));
      },
      up: function (event) {
        var tool = currentTool();
        if (tool && tool.onPointerUp) tool.onPointerUp(ctx, toolEvent(event));
      },
      pinchStart: function (info) {
        pinchBase = info;
      },
      pinch: function (info) {
        if (!pinchBase) return;
        var rect = shell.svg.getBoundingClientRect();
        ctx.view.x -= (info.x - pinchBase.x) / (rect.width || 1) * ctx.view.w;
        ctx.view.y -= (info.y - pinchBase.y) / (rect.height || 1) * ctx.view.h;
        pinchBase = { x: info.x, y: info.y };
        scheduleRender();
      },
      pinchEnd: function () {
        pinchBase = null;
      }
    });

    FP.fillTools(shell.tools, toolId, setTool);
    function dropHiddenSelection() {
      var sel = ctx.selection;
      if (!sel || !sel.id) return;
      var page = ctx.page();
      var lists = {
        wall: page.walls,
        text: page.texts,
        room: page.rooms,
        symbol: page.symbols,
        stroke: page.strokes,
        tatami: page.tatami
      };
      var list = lists[sel.type];
      if (!list) return;
      var item = findById(list, sel.id);
      if (item && !FP.layerShows(page, item)) ctx.selection = null;
    }

    FP.fillActions(shell.actions, onAction, {
      page: function () { return ctx.page(); },
      change: function (mutator) {
        mutator(ctx.page());
        FP.preparePage(ctx.page());
        FP.syncRoomAnchors(ctx.page());
        dropHiddenSelection();
        history.commit(state.doc);
        syncButtons();
        scheduleRender();
        renderPanel();
      }
    });
    syncButtons();
    renderPanel();
    window.addEventListener('keydown', onKey);
    shell.svg.addEventListener('wheel', onWheel, { passive: false });
    shell.svg.addEventListener('contextmenu', function (event) { event.preventDefault(); });

    requestAnimationFrame(function () {
      if (!alive) return;
      FP.fitView(shell.svg, ctx.view, ctx.page());
      renderNow();
    });

    return function destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      var tool = currentTool();
      if (tool && tool.cancel) tool.cancel(ctx);
      detachPointer();
      window.removeEventListener('keydown', onKey);
      shell.svg.removeEventListener('wheel', onWheel);
      shell.root.remove();
      document.body.classList.remove('fp-modal-open');
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
