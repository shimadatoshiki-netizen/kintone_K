(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  function svg(body) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + body + '</svg>';
  }

  var ICONS = {
    select: svg('<path d="M6 3.5l4.2 15 1.6-5.6L17.5 11z"/>'),
    wall: svg('<rect x="4.5" y="5" width="15" height="14" rx="1.2"/>'),
    path: svg('<path d="M5 19L19 5"/>'),
    mark: svg('<circle cx="8" cy="9" r="5.2"/><text x="8" y="9.4" text-anchor="middle" dominant-baseline="central" font-size="8" fill="currentColor" stroke="none" font-family="sans-serif">1</text><path d="M14 18.5L20.2 12.3"/><path d="M15.4 12.3h4.8v4.6"/>'),
    text: svg('<path d="M6 18L12 5l6 13"/><path d="M8.2 13.2h7.6"/>'),
    pen: svg('<path d="M4.2 19.8l4-1.1L19.2 7.7a2.1 2.1 0 0 0 0-3l-.2-.2a2.1 2.1 0 0 0-3 0L5 15.6z"/><path d="M13.2 6.2l4.6 4.6"/>'),
    tatami: svg('<rect x="3.5" y="3.5" width="17" height="17"/><path d="M3.5 9.2h10.2M3.5 14.8h10.2M13.7 3.5v17"/>'),
    pan: svg('<path d="M12 3v18M3 12h18"/><path d="M12 3l-2.4 2.6M12 3l2.4 2.6M12 21l-2.4-2.6M12 21l2.4-2.6M3 12l2.6-2.4M3 12l2.6 2.4M21 12l-2.6-2.4M21 12l-2.6 2.4"/>'),
    undo: svg('<path d="M8 8H4.5V4.5"/><path d="M5 8.2a7.2 7.2 0 1 1-.8 5.8"/>'),
    redo: svg('<path d="M16 8h3.5V4.5"/><path d="M19 8.2a7.2 7.2 0 1 0 .8 5.8"/>'),
    trash: svg('<path d="M5 7h14"/><path d="M9 7V4.8h6V7"/><path d="M7.5 7l.8 13h7.4l.8-13"/>'),
    layers: svg('<path d="M12 3.2l8.2 4.2L12 11.6 3.8 7.4z"/><path d="M3.8 12l8.2 4.2L20.2 12"/><path d="M3.8 16.4L12 20.6l8.2-4.2"/>'),
    gear: svg('<path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z"/><path d="M19.4 13.1a7.6 7.6 0 0 0 .1-2.2l1.7-1.3-1.6-2.8-2 .7a7.4 7.4 0 0 0-1.9-1.1L15.3 4h-3.2l-.4 2.4a7.4 7.4 0 0 0-1.9 1.1l-2-.7-1.6 2.8 1.7 1.3a7.6 7.6 0 0 0 .1 2.2l-1.7 1.3 1.6 2.8 2-.7c.5.4 1.1.7 1.9 1.1l.4 2.4h3.2l.4-2.4a7.4 7.4 0 0 0 1.9-1.1l2 .7 1.6-2.8-1.7-1.3z"/>')
  };

  function iconButton(id, label, icon) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'fp-btn';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('data-act', id);
    button.innerHTML = ICONS[icon || id] || '';
    return button;
  }

  FP.fillTools = function (container, activeId, onPick) {
    var oldPop = document.querySelector('.fp-pen-width-pop');
    if (oldPop) oldPop.remove();
    container.innerHTML = '';
    FP.toolOrder.forEach(function (id) {
      var tool = FP.getTool(id);
      if (!tool) return;
      var button = iconButton(id, tool.label, id);
      if (id === activeId) button.className += ' is-active';
      button.addEventListener('click', function () { onPick(id); });
      container.appendChild(button);
      if (id === 'pen' && activeId === 'pen') {
        var penRow = penOptions();
        container.appendChild(penRow);
        if (penRow.appendPop) penRow.appendPop();
      }
    });
  };

  function penWidthIndex() {
    var best = 0;
    var bestDiff = Infinity;
    var i;
    for (i = 0; i < FP.PEN_WIDTHS.length; i++) {
      var diff = Math.abs(FP.PEN_WIDTHS[i].value - FP.penStyle.width);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = i;
      }
    }
    return best;
  }

  function penOptions() {
    var row = document.createElement('div');
    row.className = 'fp-pen-opts';
    var wrap = document.createElement('div');
    wrap.className = 'fp-pen-width-wrap';
    var widthButton = document.createElement('button');
    widthButton.type = 'button';
    widthButton.className = 'fp-pen-width';
    widthButton.title = '太さ';
    widthButton.setAttribute('aria-label', '太さ');
    var bar = document.createElement('span');
    widthButton.appendChild(bar);
    var pop = document.createElement('div');
    pop.className = 'fp-pen-width-pop';
    pop.hidden = true;

    function paintBar() {
      var index = penWidthIndex();
      var heights = [2, 3, 5, 7, 9];
      bar.style.height = heights[index] + 'px';
      widthButton.title = FP.PEN_WIDTHS[index].label;
      widthButton.setAttribute('aria-label', FP.PEN_WIDTHS[index].label);
    }

    function closePop() {
      pop.hidden = true;
      widthButton.classList.remove('is-active');
    }

    function openPop() {
      var rect = widthButton.getBoundingClientRect();
      pop.style.left = Math.max(8, rect.left) + 'px';
      pop.style.top = (rect.bottom + 6) + 'px';
      pop.hidden = false;
      widthButton.classList.add('is-active');
      var choices = pop.querySelectorAll('.fp-pen-width-choice');
      var index = penWidthIndex();
      var i;
      for (i = 0; i < choices.length; i++) choices[i].classList.toggle('is-active', i === index);
    }

    FP.PEN_WIDTHS.forEach(function (spec, index) {
      var choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'fp-pen-width-choice';
      choice.title = spec.label;
      choice.setAttribute('aria-label', spec.label);
      var line = document.createElement('span');
      line.style.height = [2, 4, 7, 11, 16][index] + 'px';
      choice.appendChild(line);
      choice.addEventListener('click', function () {
        FP.penStyle.width = spec.value;
        paintBar();
        closePop();
      });
      pop.appendChild(choice);
    });

    widthButton.addEventListener('click', function () {
      if (pop.hidden) openPop();
      else closePop();
    });
    paintBar();
    wrap.appendChild(widthButton);
    row.appendChild(wrap);
    var host = row.parentNode;
    var onDoc = function (event) {
      if (!pop.isConnected) {
        document.removeEventListener('pointerdown', onDoc, true);
        return;
      }
      if (wrap.contains(event.target) || pop.contains(event.target)) return;
      closePop();
    };
    document.addEventListener('pointerdown', onDoc, true);
    row.appendPop = function () {
      host = wrap.closest('.fp-modal') || document.body;
      host.appendChild(pop);
    };
    var gap = document.createElement('span');
    gap.className = 'fp-bar-gap';
    row.appendChild(gap);
    FP.PEN_COLORS.forEach(function (spec) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'fp-pen-color' + (spec.value === FP.penStyle.color ? ' is-active' : '');
      button.title = spec.label;
      button.setAttribute('aria-label', spec.label);
      button.style.background = spec.value;
      button.addEventListener('click', function () {
        FP.penStyle.color = spec.value;
        var nodes = row.querySelectorAll('.fp-pen-color');
        var i;
        for (i = 0; i < nodes.length; i++) nodes[i].classList.toggle('is-active', nodes[i] === button);
      });
      row.appendChild(button);
    });
    return row;
  }

  FP.fillActions = function (container, onAction, layersApi) {
    container.innerHTML = '';
    [
      { id: 'undo', label: '戻す' },
      { id: 'redo', label: '進む' }
    ].forEach(function (spec) {
      var button = iconButton(spec.id, spec.label);
      button.addEventListener('click', function () { onAction(spec.id); });
      container.appendChild(button);
    });

    var gap = document.createElement('span');
    gap.className = 'fp-bar-gap';
    container.appendChild(gap);

    var trash = iconButton('delete', '削除', 'trash');
    trash.addEventListener('click', function () { onAction('delete'); });
    container.appendChild(trash);

    var gear = iconButton('menu', 'その他', 'gear');
    gear.textContent = '⚙';
    gear.className += ' fp-gear-btn';
    var menu = document.createElement('div');
    menu.className = 'fp-menu';
    menu.hidden = true;

    function closeMenu() {
      menu.hidden = true;
    }

    function menuButton(id, label, primary) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'fp-menu-btn' + (primary ? ' is-primary' : '');
      button.setAttribute('data-act', id);
      button.textContent = label;
      button.addEventListener('click', function () {
        closeMenu();
        onAction(id);
      });
      return button;
    }

    menu.appendChild(menuButton('zoom-out', '縮小'));
    menu.appendChild(menuButton('zoom-in', '拡大'));
    menu.appendChild(menuButton('fit', '全体'));

    var label = document.createElement('label');
    label.className = 'fp-area-toggle';
    var box = document.createElement('input');
    box.type = 'checkbox';
    box.setAttribute('data-act', 'area');
    box.addEventListener('change', function () { onAction('area', box.checked); });
    label.appendChild(box);
    label.appendChild(document.createTextNode('面積表示'));
    menu.appendChild(label);

    menu.appendChild(menuButton('save', '保存', true));
    menu.appendChild(menuButton('close', '閉じる'));

    var layersBtn = iconButton('layers', 'レイヤー', 'layers');
    var layerPop = document.createElement('div');
    layerPop.className = 'fp-layer-pop';
    layerPop.hidden = true;

    function closeLayers() {
      layerPop.hidden = true;
      layersBtn.classList.remove('is-active');
    }

    function miniButton(label, text, onClick) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'fp-layer-mini';
      button.title = label;
      button.setAttribute('aria-label', label);
      button.textContent = text;
      button.addEventListener('click', function (event) {
        event.stopPropagation();
        onClick();
        layerPop.removeAttribute('data-sig');
        paintLayers();
      });
      return button;
    }

    function layerRow(page, layer, index) {
      var row = document.createElement('div');
      row.className = 'fp-layer-row' + (layer.id === page.activeLayerId ? ' is-active' : '');
      var eye = document.createElement('button');
      eye.type = 'button';
      eye.className = 'fp-layer-eye' + (layer.visible === false ? '' : ' is-on');
      eye.title = layer.visible === false ? '表示する' : '隠す';
      eye.setAttribute('aria-label', eye.title);
      eye.textContent = layer.visible === false ? '隠' : '見';
      eye.addEventListener('click', function (event) {
        event.stopPropagation();
        layersApi.change(function (current) { FP.toggleLayer(current, layer.id); });
        layerPop.removeAttribute('data-sig');
        paintLayers();
      });
      var name = document.createElement('input');
      name.type = 'text';
      name.value = layer.name;
      name.addEventListener('click', function (event) { event.stopPropagation(); });
      name.addEventListener('focus', function () {
        if (layer.id === page.activeLayerId && layer.visible !== false) return;
        layersApi.change(function (current) { FP.setActiveLayer(current, layer.id); });
      });
      name.addEventListener('change', function () {
        layersApi.change(function (current) { FP.renameLayer(current, layer.id, name.value); });
      });
      var up = miniButton('上へ', '↑', function () {
        layersApi.change(function (current) { FP.moveLayer(current, layer.id, 1); });
      });
      up.disabled = index >= page.layers.length - 1;
      var down = miniButton('下へ', '↓', function () {
        layersApi.change(function (current) { FP.moveLayer(current, layer.id, -1); });
      });
      down.disabled = index <= 0;
      var del = miniButton('この層を削除', '×', function () {
        layersApi.change(function (current) { FP.deleteLayer(current, layer.id); });
      });
      del.disabled = page.layers.length <= 1;
      row.addEventListener('click', function () {
        layersApi.change(function (current) { FP.setActiveLayer(current, layer.id); });
        layerPop.removeAttribute('data-sig');
        paintLayers();
      });
      row.appendChild(eye);
      row.appendChild(name);
      row.appendChild(up);
      row.appendChild(down);
      row.appendChild(del);
      return row;
    }

    function paintLayers() {
      if (layerPop.hidden || !layersApi || !layersApi.page) return;
      var page = layersApi.page();
      if (!page) return;
      FP.preparePage(page);
      if (layerPop.querySelector('input:focus')) return;
      var active = null;
      var i;
      for (i = 0; i < page.layers.length; i++) {
        if (page.layers[i].id === page.activeLayerId) active = page.layers[i];
      }
      var sig = page.layers.map(function (layer) {
        return layer.id + ':' + layer.name + ':' + (layer.visible === false ? '0' : '1');
      }).join('|') + '#' + page.activeLayerId;
      if (layerPop.getAttribute('data-sig') === sig) return;
      layerPop.setAttribute('data-sig', sig);
      layerPop.innerHTML = '';
      var title = document.createElement('div');
      title.className = 'fp-layer-title';
      title.textContent = 'レイヤー ' + page.layers.length + ' / ' + FP.LAYER_MAX;
      layerPop.appendChild(title);
      if (active && active.visible === false) {
        var note = document.createElement('p');
        note.className = 'fp-layer-note';
        note.textContent = '描画先は非表示です。描いたものは見えません。';
        layerPop.appendChild(note);
      }
      for (i = page.layers.length - 1; i >= 0; i--) layerPop.appendChild(layerRow(page, page.layers[i], i));
      var add = document.createElement('button');
      add.type = 'button';
      add.className = 'fp-menu-btn';
      add.textContent = '層を追加';
      add.disabled = page.layers.length >= FP.LAYER_MAX;
      add.addEventListener('click', function () {
        layersApi.change(function (current) { FP.addLayer(current); });
        layerPop.removeAttribute('data-sig');
        paintLayers();
      });
      layerPop.appendChild(add);
    }

    layersBtn.addEventListener('click', function () {
      if (!layerPop.hidden) {
        closeLayers();
        return;
      }
      closeMenu();
      var rect = layersBtn.getBoundingClientRect();
      var host = layersBtn.closest('.fp-modal') || document.body;
      if (layerPop.parentNode !== host) host.appendChild(layerPop);
      layerPop.style.top = (rect.bottom + 6) + 'px';
      layerPop.style.left = Math.max(8, rect.right - 300) + 'px';
      layerPop.hidden = false;
      layerPop.removeAttribute('data-sig');
      layersBtn.classList.add('is-active');
      paintLayers();
    });
    container._fpPaintLayers = paintLayers;

    gear.addEventListener('click', function () {
      closeLayers();
      menu.hidden = !menu.hidden;
    });
    container.appendChild(layersBtn);
    container.appendChild(gear);

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'fp-btn fp-gear-btn fp-close-btn';
    closeBtn.title = '保存して閉じる';
    closeBtn.setAttribute('aria-label', '保存して閉じる');
    closeBtn.setAttribute('data-act', 'save-close');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', function () {
      closeMenu();
      onAction('save-close');
    });
    container.appendChild(closeBtn);
    container.appendChild(menu);

    var onDoc = function (event) {
      if (!container.isConnected) {
        document.removeEventListener('pointerdown', onDoc, true);
        return;
      }
      if (container.contains(event.target) || layerPop.contains(event.target)) return;
      closeMenu();
    };
    document.addEventListener('pointerdown', onDoc, true);
  };

  FP.syncActions = function (container, state) {
    var undo = container.querySelector('[data-act="undo"]');
    var redo = container.querySelector('[data-act="redo"]');
    var area = container.querySelector('[data-act="area"]');
    var trash = container.querySelector('[data-act="delete"]');
    if (undo) undo.disabled = !state.canUndo;
    if (redo) redo.disabled = !state.canRedo;
    if (trash) trash.disabled = !state.canDelete;
    if (area && document.activeElement !== area) area.checked = !!state.areaVisible;
    if (typeof container._fpPaintLayers === 'function') container._fpPaintLayers();
  };
})(typeof window !== 'undefined' ? window : globalThis);
