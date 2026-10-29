(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  FP.SCHEMA_VERSION = 1;
  FP.GRID_MM = 100;
  FP.GUIDE_MM = 500;
  FP.VERTEX_SNAP_MM = 220;
  FP.AXIS_SNAP_DEG = 12;
  FP.MIN_WALL_MM = 80;
  FP.PATH_ESTABLISH_MM = 100;
  FP.PATH_POINT_GAP_MM = 900;
  FP.POINT_MERGE_MM = 50;
  FP.LAYER_MAX = 10;

  FP.uid = function (prefix) {
    return prefix + Math.random().toString(36).slice(2, 10);
  };

  FP.clone = function (value) {
    return JSON.parse(JSON.stringify(value));
  };

  FP.createPage = function (id, name) {
    var layerId = 'layer1';
    return {
      id: id || FP.uid('p'),
      name: name || '1F',
      kind: 'floor',
      layers: [{ id: layerId, name: 'レイヤー1', visible: true }],
      activeLayerId: layerId,
      walls: [],
      rooms: [],
      texts: [],
      symbols: [],
      strokes: [],
      tatami: [],
      background: null,
      areaVisible: false
    };
  };

  FP.createEmptyDocument = function () {
    var page = FP.createPage('p1', '1F');
    return {
      schemaVersion: FP.SCHEMA_VERSION,
      unit: 'mm',
      activePageId: page.id,
      pages: [page]
    };
  };

  FP.ROOM_SHADES = [
    { id: '', fill: '', label: '標準' },
    { id: 'light', fill: '#d5d5d5', label: '薄い' },
    { id: 'mid', fill: '#b0b0b0', label: '中' },
    { id: 'dark', fill: '#7e7e7e', label: '濃い' },
    { id: 'black', fill: '#2a2a2a', label: '黒' }
  ];

  FP.roomShadeFill = function (shade) {
    var i;
    for (i = 0; i < FP.ROOM_SHADES.length; i++) {
      if (FP.ROOM_SHADES[i].id === shade && FP.ROOM_SHADES[i].fill) return FP.ROOM_SHADES[i].fill;
    }
    return '';
  };

  function num(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  function normalizeSymbol(symbol) {
    if (!symbol || typeof symbol !== 'object') return null;
    if (symbol.kind === 'number') {
      if (!isFinite(Number(symbol.x)) || !isFinite(Number(symbol.y))) return null;
      return {
        id: symbol.id || FP.uid('s'),
        kind: 'number',
        x: num(symbol.x, 0),
        y: num(symbol.y, 0),
        n: Math.max(1, Math.round(num(symbol.n, 1))),
        layerId: symbol.layerId ? String(symbol.layerId) : ''
      };
    }
    if (symbol.kind === 'arrow') {
      if (!isFinite(Number(symbol.x1)) || !isFinite(Number(symbol.y1)) || !isFinite(Number(symbol.x2)) || !isFinite(Number(symbol.y2))) return null;
      return {
        id: symbol.id || FP.uid('s'),
        kind: 'arrow',
        x1: num(symbol.x1, 0),
        y1: num(symbol.y1, 0),
        x2: num(symbol.x2, 0),
        y2: num(symbol.y2, 0),
        layerId: symbol.layerId ? String(symbol.layerId) : ''
      };
    }
    symbol.id = symbol.id || FP.uid('s');
    symbol.layerId = symbol.layerId ? String(symbol.layerId) : '';
    return symbol;
  }

  function normalizeStroke(stroke) {
    if (!stroke || !Array.isArray(stroke.points)) return null;
    var points = [];
    var i;
    for (i = 0; i < stroke.points.length; i++) {
      var point = stroke.points[i];
      if (!point || !isFinite(Number(point.x)) || !isFinite(Number(point.y))) continue;
      points.push({ x: num(point.x, 0), y: num(point.y, 0) });
    }
    if (!points.length) return null;
    var color = typeof stroke.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(stroke.color) ? stroke.color : '#222222';
    var width = num(stroke.width, 90);
    if (width < 20) width = 20;
    if (width > 400) width = 400;
    return {
      id: stroke.id || FP.uid('k'),
      color: color,
      width: width,
      points: points,
      layerId: stroke.layerId ? String(stroke.layerId) : ''
    };
  }

  function normalizeTatami(item) {
    if (!item || !isFinite(Number(item.x)) || !isFinite(Number(item.y))) return null;
    var mats = [];
    var i;
    for (i = 0; i < (item.mats || []).length; i++) {
      var mat = item.mats[i];
      if (!mat || !isFinite(Number(mat.x)) || !isFinite(Number(mat.y)) || !isFinite(Number(mat.w)) || !isFinite(Number(mat.h))) continue;
      if (Number(mat.w) <= 0 || Number(mat.h) <= 0) continue;
      mats.push({
        x: num(mat.x, 0),
        y: num(mat.y, 0),
        w: num(mat.w, 0),
        h: num(mat.h, 0)
      });
    }
    if (!mats.length) return null;
    var wallIds = [];
    for (i = 0; i < (item.wallIds || []).length; i++) {
      if (item.wallIds[i]) wallIds.push(String(item.wallIds[i]));
    }
    return {
      id: item.id || FP.uid('tm'),
      x: num(item.x, 0),
      y: num(item.y, 0),
      w: num(item.w, 0),
      h: num(item.h, 0),
      mats: mats,
      wallIds: wallIds,
      roomId: item.roomId ? String(item.roomId) : '',
      layerId: item.layerId ? String(item.layerId) : ''
    };
  }

  function normalizePage(page) {
    page.id = page.id || FP.uid('p');
    page.name = page.name || '1F';
    page.kind = page.kind || 'floor';
    page.walls = (page.walls || []).filter(function (wall) {
      return wall && isFinite(wall.x1) && isFinite(wall.y1) && isFinite(wall.x2) && isFinite(wall.y2);
    }).map(function (wall) {
      return {
        id: wall.id || FP.uid('w'),
        x1: num(wall.x1, 0),
        y1: num(wall.y1, 0),
        x2: num(wall.x2, 0),
        y2: num(wall.y2, 0),
        layerId: wall.layerId ? String(wall.layerId) : ''
      };
    });
    page.rooms = (page.rooms || []).filter(function (room) {
      return room && (room.name || FP.roomShadeFill(room.shade)) && isFinite(room.cx) && isFinite(room.cy);
    }).map(function (room) {
      return {
        id: room.id || FP.uid('r'),
        name: room.name ? String(room.name) : '',
        cx: num(room.cx, 0),
        cy: num(room.cy, 0),
        shade: FP.roomShadeFill(room.shade) ? String(room.shade) : '',
        layerId: room.layerId ? String(room.layerId) : ''
      };
    });
    page.texts = (page.texts || []).filter(function (text) {
      return text && isFinite(text.x) && isFinite(text.y);
    }).map(function (text) {
      return {
        id: text.id || FP.uid('t'),
        x: num(text.x, 0),
        y: num(text.y, 0),
        text: text.text == null ? '' : String(text.text),
        sizeMm: num(text.sizeMm, 280),
        layerId: text.layerId ? String(text.layerId) : ''
      };
    });
    page.symbols = (page.symbols || []).map(normalizeSymbol).filter(Boolean);
    page.strokes = (page.strokes || []).map(normalizeStroke).filter(Boolean);
    page.tatami = (page.tatami || []).map(normalizeTatami).filter(Boolean);
    if (page.background === undefined) page.background = null;
    page.areaVisible = !!page.areaVisible;
    normalizeLayers(page);
    return page;
  }

  function eachItemList(page, fn) {
    fn(page.walls);
    fn(page.rooms);
    fn(page.texts);
    fn(page.symbols);
    fn(page.strokes);
    fn(page.tatami);
  }

  function normalizeLayers(page) {
    var layers = [];
    var seen = {};
    var i;
    for (i = 0; i < (page.layers || []).length; i++) {
      var layer = page.layers[i];
      if (!layer || !layer.id || seen[layer.id] || layers.length >= FP.LAYER_MAX) continue;
      var id = String(layer.id);
      seen[id] = 1;
      layers.push({
        id: id,
        name: layer.name ? String(layer.name).slice(0, 24) : ('レイヤー' + (layers.length + 1)),
        visible: layer.visible !== false
      });
    }
    if (!layers.length) {
      layers.push({ id: 'layer1', name: 'レイヤー1', visible: true });
      seen.layer1 = 1;
    }
    page.layers = layers;
    if (!page.activeLayerId || !seen[page.activeLayerId]) page.activeLayerId = layers[0].id;
    var fallback = page.activeLayerId;
    eachItemList(page, function (list) {
      var n;
      for (n = 0; n < (list || []).length; n++) {
        if (!list[n].layerId || !seen[list[n].layerId]) list[n].layerId = fallback;
      }
    });
  }

  FP.preparePage = function (page) {
    if (!page) return page;
    normalizeLayers(page);
    return page;
  };

  FP.layerShows = function (page, item) {
    var layers = page && page.layers;
    if (!layers || !layers.length || !item) return true;
    var i;
    for (i = 0; i < layers.length; i++) {
      if (layers[i].id === item.layerId) return layers[i].visible !== false;
    }
    return true;
  };

  FP.layerRank = function (page, item) {
    var layers = page && page.layers;
    var i;
    if (!layers || !item) return 0;
    for (i = 0; i < layers.length; i++) {
      if (layers[i].id === item.layerId) return i;
    }
    return 0;
  };

  FP.visibleSorted = function (page, list) {
    var indexed = [];
    var i;
    for (i = 0; i < (list || []).length; i++) {
      if (!FP.layerShows(page, list[i])) continue;
      indexed.push({ item: list[i], i: i, rank: FP.layerRank(page, list[i]) });
    }
    indexed.sort(function (a, b) {
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.i - b.i;
    });
    var out = [];
    for (i = 0; i < indexed.length; i++) out.push(indexed[i].item);
    return out;
  };

  FP.visibleWalls = function (page) {
    return FP.visibleSorted(page, page && page.walls);
  };

  function layerById(page, id) {
    var i;
    for (i = 0; i < page.layers.length; i++) {
      if (page.layers[i].id === id) return page.layers[i];
    }
    return null;
  }

  FP.addLayer = function (page) {
    FP.preparePage(page);
    if (page.layers.length >= FP.LAYER_MAX) return null;
    var layer = {
      id: FP.uid('ly'),
      name: 'レイヤー' + (page.layers.length + 1),
      visible: true
    };
    page.layers.push(layer);
    page.activeLayerId = layer.id;
    return layer;
  };

  FP.setActiveLayer = function (page, id) {
    FP.preparePage(page);
    var layer = layerById(page, id);
    if (!layer) return;
    layer.visible = true;
    page.activeLayerId = layer.id;
  };

  FP.toggleLayer = function (page, id) {
    FP.preparePage(page);
    var layer = layerById(page, id);
    if (!layer) return;
    var show = layer.visible === false;
    if (!show && layer.id === page.activeLayerId) {
      var i;
      var other = null;
      for (i = page.layers.length - 1; i >= 0; i--) {
        if (page.layers[i].id !== layer.id) other = page.layers[i];
        if (other) break;
      }
      if (other) {
        other.visible = true;
        page.activeLayerId = other.id;
      }
    }
    layer.visible = show;
  };

  FP.renameLayer = function (page, id, name) {
    FP.preparePage(page);
    var layer = layerById(page, id);
    if (!layer) return;
    var next = String(name || '').replace(/^\s+|\s+$/g, '').slice(0, 24);
    if (!next) return;
    layer.name = next;
  };

  FP.moveLayer = function (page, id, dir) {
    FP.preparePage(page);
    var index = -1;
    var i;
    for (i = 0; i < page.layers.length; i++) {
      if (page.layers[i].id === id) index = i;
    }
    var next = index + dir;
    if (index < 0 || next < 0 || next >= page.layers.length) return;
    var layer = page.layers[index];
    page.layers.splice(index, 1);
    page.layers.splice(next, 0, layer);
  };

  FP.deleteLayer = function (page, id) {
    FP.preparePage(page);
    if (page.layers.length <= 1 || !layerById(page, id)) return;
    function keep(list) {
      return (list || []).filter(function (item) { return item.layerId !== id; });
    }
    page.walls = keep(page.walls);
    page.rooms = keep(page.rooms);
    page.texts = keep(page.texts);
    page.symbols = keep(page.symbols);
    page.strokes = keep(page.strokes);
    page.tatami = keep(page.tatami);
    page.layers = page.layers.filter(function (layer) { return layer.id !== id; });
    if (page.activeLayerId === id) page.activeLayerId = page.layers[page.layers.length - 1].id;
  };

  FP.normalizeDocument = function (raw) {
    if (!raw || typeof raw !== 'object') return FP.createEmptyDocument();
    if (raw.schemaVersion !== FP.SCHEMA_VERSION) {
      var error = new Error('この間取りデータの形式には未対応です (schemaVersion: ' + raw.schemaVersion + ')');
      error.code = 'SCHEMA';
      throw error;
    }
    if (!Array.isArray(raw.pages) || !raw.pages.length) raw.pages = [FP.createPage('p1', '1F')];
    raw.unit = 'mm';
    raw.pages.forEach(normalizePage);
    if (!raw.activePageId || !raw.pages.some(function (page) { return page.id === raw.activePageId; })) {
      raw.activePageId = raw.pages[0].id;
    }
    return raw;
  };

  FP.activePage = function (doc) {
    var i;
    for (i = 0; i < doc.pages.length; i++) {
      if (doc.pages[i].id === doc.activePageId) return doc.pages[i];
    }
    return doc.pages[0];
  };
})(typeof window !== 'undefined' ? window : globalThis);
