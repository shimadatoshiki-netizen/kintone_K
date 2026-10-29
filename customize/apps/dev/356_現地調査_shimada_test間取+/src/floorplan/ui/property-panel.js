(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  function fieldLabel(text) {
    var el = document.createElement('div');
    el.className = 'fp-prop-label';
    el.textContent = text;
    return el;
  }

  function help(text) {
    var el = document.createElement('p');
    el.className = 'fp-prop-help';
    el.textContent = text;
    return el;
  }

  FP.renderProperties = function (container, state) {
    var active = document.activeElement;
    var keepFocus = active && container.contains(active) && !state.force;
    if (keepFocus) return;
    container.innerHTML = '';

    var page = state.page;
    var faces = FP.detectFaces(FP.visibleWalls(page));
    var total = document.createElement('div');
    total.className = 'fp-prop-total';
    total.textContent = '図面全体 ' + FP.formatArea(FP.totalAreaM2(faces)) + ' ㎡';
    container.appendChild(total);

    if (state.selection && state.selection.type === 'glyph') {
      container.appendChild(fieldLabel(state.selection.initial ? '頭文字「' + state.selection.initial + '」' : '頭文字'));
      container.appendChild(help(state.selection.word
        ? '「' + state.selection.word + '」を置きました。ほかの候補を押すと入れ替わります。'
        : '頭文字から始まる言葉を入力できます。'));
      var words = FP.wordsForInitial(state.selection.initial);
      if (words.length) {
        var chips = document.createElement('div');
        chips.className = 'fp-word-list';
        words.forEach(function (word) {
          var chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'fp-btn' + (word === state.selection.word ? ' is-active' : '');
          chip.textContent = word;
          chip.addEventListener('click', function () {
            state.onGlyphWord(state.selection, word);
          });
          chips.appendChild(chip);
        });
        container.appendChild(chips);
      }
      var wordInput = document.createElement('input');
      wordInput.type = 'text';
      wordInput.className = 'fp-prop-input';
      wordInput.placeholder = state.selection.initial ? state.selection.initial + '…' : '部屋名';
      wordInput.value = state.selection.word || '';
      wordInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') state.onGlyphWord(state.selection, wordInput.value);
      });
      container.appendChild(wordInput);
      var place = document.createElement('button');
      place.type = 'button';
      place.className = 'fp-btn fp-btn-primary';
      place.textContent = 'ここに置く';
      place.addEventListener('click', function () {
        state.onGlyphWord(state.selection, wordInput.value);
      });
      container.appendChild(place);
      if (state.force) wordInput.focus();
      return;
    }

    if (!state.selection) {
      container.appendChild(help('壁を引いて部屋を閉じると面積を計算できます。面積の数値は「面積表示」を入れたときだけ図面に出ます。'));
      return;
    }

    if (state.selection.type === 'wall') {
      var wall = null;
      var i;
      for (i = 0; i < page.walls.length; i++) {
        if (page.walls[i].id === state.selection.id) wall = page.walls[i];
      }
      if (!wall) return;
      container.appendChild(fieldLabel('壁の長さ (mm)'));
      var input = document.createElement('input');
      input.type = 'number';
      input.className = 'fp-prop-input';
      input.min = String(FP.MIN_WALL_MM);
      input.step = '10';
      input.value = String(Math.round(FP.wallLength(wall)));
      input.addEventListener('change', function () {
        state.onWallLength(wall.id, Number(input.value));
      });
      container.appendChild(input);
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'fp-btn fp-btn-danger';
      del.textContent = '壁を削除';
      del.addEventListener('click', function () { state.onDeleteWall(wall.id); });
      container.appendChild(del);
      return;
    }

    if (state.selection.type === 'text') {
      var text = null;
      for (i = 0; i < page.texts.length; i++) {
        if (page.texts[i].id === state.selection.id) text = page.texts[i];
      }
      if (!text) return;
      container.appendChild(fieldLabel('文字'));
      var textInput = document.createElement('input');
      textInput.type = 'text';
      textInput.className = 'fp-prop-input';
      textInput.value = text.text || '';
      textInput.addEventListener('input', function () { state.onText(text.id, textInput.value); });
      textInput.addEventListener('blur', function () { state.onTextCommit(); });
      container.appendChild(textInput);
      var delText = document.createElement('button');
      delText.type = 'button';
      delText.className = 'fp-btn fp-btn-danger';
      delText.textContent = '文字を削除';
      delText.addEventListener('click', function () { state.onDeleteText(text.id); });
      container.appendChild(delText);
      if (state.force) textInput.focus();
      return;
    }

    if (state.selection.type === 'tatami') {
      container.appendChild(help('畳はドラッグで動かせます。右上のごみ箱で消せます。'));
      return;
    }

    if (state.selection.type === 'stroke') {
      container.appendChild(help('手書きはドラッグで動かせます。右上のごみ箱で消せます。'));
      return;
    }

    if (state.selection.type === 'symbol') {
      container.appendChild(help('番号や矢印はドラッグで動かせます。右上のごみ箱で消せます。'));
      return;
    }

    if (state.selection.type === 'room') {
      var face = FP.faceAt(page, { x: state.selection.x, y: state.selection.y });
      if (!face) {
        container.appendChild(help('部屋が開いています。壁を閉じると面積を計算できます。'));
        return;
      }
      var pairs = FP.matchRooms(page.rooms || [], [face]);
      var room = pairs[0] && pairs[0].room;
      container.appendChild(fieldLabel('この部屋 ' + FP.formatArea(face.areaM2) + ' ㎡'));
      container.appendChild(fieldLabel('塗り'));
      var shades = document.createElement('div');
      shades.className = 'fp-shade-list';
      var currentShade = room && room.shade ? room.shade : '';
      FP.ROOM_SHADES.forEach(function (spec) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'fp-shade' + (spec.id === currentShade ? ' is-active' : '');
        chip.title = spec.label;
        chip.setAttribute('aria-label', spec.label);
        chip.style.background = spec.fill || '#d7e6f4';
        chip.addEventListener('click', function () { state.onRoomShade(face, spec.id); });
        shades.appendChild(chip);
      });
      container.appendChild(shades);
      var name = document.createElement('input');
      name.type = 'text';
      name.className = 'fp-prop-input';
      name.placeholder = '部屋名';
      name.value = room ? room.name : '';
      name.addEventListener('input', function () { state.onRoomName(face, name.value); });
      name.addEventListener('blur', function () { state.onTextCommit(); });
      container.appendChild(name);
      container.appendChild(help('玄関、LDK、和室など。図面の中央に表示されます。'));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
