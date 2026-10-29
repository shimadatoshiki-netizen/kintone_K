(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  FP.FIELD_JSON = '間取りJSON';
  FP.FIELD_PNG = '間取りPNG';

  var memory = {
    recordId: '',
    doc: null,
    jsonKey: '',
    pngKey: ''
  };

  function currentRecordId() {
    try {
      if (typeof kintone === 'undefined' || !kintone.app || !kintone.app.record || !kintone.app.record.getId) return 'new';
      var id = kintone.app.record.getId();
      return id == null || id === '' ? 'new' : String(id);
    } catch (error) {
      return 'new';
    }
  }

  function cacheStorageKey() {
    var appId = '';
    try {
      if (typeof kintone !== 'undefined' && kintone.app && kintone.app.getId) appId = String(kintone.app.getId() || '');
    } catch (error) {}
    return 'survey-floorplan:' + appId;
  }

  function readCache() {
    try {
      var text = root.sessionStorage.getItem(cacheStorageKey());
      if (!text) return null;
      var parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !parsed.doc) return null;
      return parsed;
    } catch (error) {
      return null;
    }
  }

  function writeCache(bundle) {
    try {
      root.sessionStorage.setItem(cacheStorageKey(), JSON.stringify(bundle));
    } catch (error) {}
  }

  function usableDoc(raw) {
    try {
      return FP.normalizeDocument(FP.clone(raw));
    } catch (error) {
      return null;
    }
  }

  function remember(bundle) {
    var doc = usableDoc(bundle.doc);
    if (!doc) return null;
    memory.recordId = String(bundle.recordId || '');
    memory.doc = doc;
    memory.jsonKey = bundle.jsonKey || '';
    memory.pngKey = bundle.pngKey || '';
    return doc;
  }

  function pendingBundle() {
    var id = currentRecordId();
    if (memory.doc && memory.recordId === id && memory.jsonKey) {
      return {
        recordId: id,
        doc: memory.doc,
        jsonKey: memory.jsonKey,
        pngKey: memory.pngKey
      };
    }
    var cached = readCache();
    if (cached && String(cached.recordId) === id && cached.jsonKey) return cached;
    return null;
  }

  function cachedBundle() {
    var id = currentRecordId();
    if (memory.doc && memory.recordId === id) {
      return {
        recordId: id,
        doc: memory.doc,
        jsonKey: memory.jsonKey,
        pngKey: memory.pngKey
      };
    }
    var cached = readCache();
    if (cached && String(cached.recordId) === id) return cached;
    return null;
  }

  function firstFile(record, code) {
    var field = record && record[code];
    var list = field && field.value;
    if (!list || !list.length) return null;
    return list[0];
  }

  function fileUrl(fileKey) {
    var query = '?fileKey=' + encodeURIComponent(fileKey);
    if (typeof kintone !== 'undefined' && kintone.api && kintone.api.url) {
      return kintone.api.url('/k/v1/file', true) + query;
    }
    return '/k/v1/file.json' + query;
  }

  FP.floorplanFileUrl = fileUrl;

  function uploadBlob(blob, filename) {
    return new Promise(function (resolve, reject) {
      var form = new FormData();
      form.append('__REQUEST_TOKEN__', kintone.getRequestToken());
      form.append('file', blob, filename);
      var xhr = new XMLHttpRequest();
      xhr.open('POST', kintone.api.url('/k/v1/file', true));
      xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
      xhr.onload = function () {
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error('アップロードに失敗しました (' + xhr.status + ')'));
          return;
        }
        try {
          resolve(JSON.parse(xhr.responseText).fileKey);
        } catch (error) {
          reject(error);
        }
      };
      xhr.onerror = function () { reject(new Error('アップロードに失敗しました')); };
      xhr.send(form);
    });
  }

  function downloadText(fileKey) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', fileUrl(fileKey));
      xhr.responseType = 'text';
      xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
      xhr.withCredentials = true;
      xhr.onload = function () {
        if (xhr.status !== 200 || !xhr.responseText) reject(new Error('間取りデータの読み込みに失敗しました'));
        else resolve(String(xhr.responseText).replace(/^\uFEFF/, ''));
      };
      xhr.onerror = function () { reject(new Error('間取りデータの読み込みに失敗しました')); };
      xhr.send();
    });
  }

  function liveRecord(record) {
    if (record) return record;
    try {
      var app = kintone.app.record.get();
      return app && app.record ? app.record : null;
    } catch (error) {
      return null;
    }
  }

  function bundleDoc(bundle) {
    var doc = remember(bundle);
    return doc ? FP.clone(doc) : null;
  }

  FP.loadDocument = function (record) {
    record = liveRecord(record);
    var id = currentRecordId();
    if (memory.doc && memory.recordId === id) {
      return Promise.resolve(FP.clone(memory.doc));
    }
    var recordKey = '';
    var file = firstFile(record, FP.FIELD_JSON);
    if (file && file.fileKey) recordKey = file.fileKey;
    var cached = readCache();
    var cacheForHere = cached && String(cached.recordId) === id ? cached : null;
    if (cacheForHere && cacheForHere.doc && (!recordKey || (cacheForHere.jsonKey && cacheForHere.jsonKey !== recordKey))) {
      var fromCache = bundleDoc(cacheForHere);
      if (fromCache) return Promise.resolve(fromCache);
    }
    if (recordKey) {
      var pngFile = firstFile(record, FP.FIELD_PNG);
      return downloadText(recordKey).then(FP.parseDocument).then(function (doc) {
        var loaded = bundleDoc({
          recordId: id,
          doc: doc,
          jsonKey: recordKey,
          pngKey: pngFile && pngFile.fileKey ? pngFile.fileKey : ''
        });
        return loaded || doc;
      }).catch(function () {
        if (cacheForHere) {
          var fallback = bundleDoc(cacheForHere);
          if (fallback) return fallback;
        }
        throw new Error('間取りデータの読み込みに失敗しました');
      });
    }
    if (cacheForHere) {
      var onlyCache = bundleDoc(cacheForHere);
      if (onlyCache) return Promise.resolve(onlyCache);
    }
    return Promise.resolve(FP.createEmptyDocument());
  };

  FP.previewFileKey = function (record) {
    var file = firstFile(record, FP.FIELD_PNG);
    return file && file.fileKey ? file.fileKey : '';
  };

  FP.previewFallbackKey = function () {
    var bundle = cachedBundle();
    return bundle && bundle.pngKey ? bundle.pngKey : '';
  };

  function putFileFields(jsonKey, pngKey) {
    var patch = { record: {} };
    patch.record[FP.FIELD_JSON] = { type: 'FILE', value: [{ fileKey: jsonKey }] };
    if (pngKey) patch.record[FP.FIELD_PNG] = { type: 'FILE', value: [{ fileKey: pngKey }] };
    kintone.app.record.set(patch);
  }

  FP.saveDocument = function (doc, pngBlob) {
    var jsonBlob = new Blob([FP.stringifyDocument(doc)], { type: 'application/json' });
    var jsonKey = '';
    var pngKey = '';
    return uploadBlob(jsonBlob, 'floorplan.json').then(function (key) {
      jsonKey = key;
      if (!pngBlob) return '';
      return uploadBlob(pngBlob, 'floorplan.png').catch(function () { return ''; });
    }).then(function (key) {
      pngKey = key || '';
      var bundle = {
        recordId: currentRecordId(),
        doc: doc,
        jsonKey: jsonKey,
        pngKey: pngKey
      };
      var stored = remember(bundle);
      if (stored) {
        bundle.doc = stored;
        writeCache(bundle);
      }
      try { putFileFields(jsonKey, pngKey); } catch (error) {}
      return { jsonKey: jsonKey, pngKey: pngKey };
    });
  };

  function fieldKey(field) {
    var list = field && field.value;
    if (!list || !list.length || !list[0]) return '';
    return list[0].fileKey || '';
  }

  function applyPending(record) {
    var bundle = pendingBundle();
    if (!bundle || !record) return;
    if (record[FP.FIELD_JSON] && fieldKey(record[FP.FIELD_JSON]) !== bundle.jsonKey) {
      record[FP.FIELD_JSON].value = [{ fileKey: bundle.jsonKey }];
    }
    if (bundle.pngKey && record[FP.FIELD_PNG] && fieldKey(record[FP.FIELD_PNG]) !== bundle.pngKey) {
      record[FP.FIELD_PNG].value = [{ fileKey: bundle.pngKey }];
    }
  }

  function retargetNewRecord(event) {
    if (!event || event.recordId == null || event.recordId === '') return;
    var id = String(event.recordId);
    if (memory.recordId === 'new') memory.recordId = id;
    var cached = readCache();
    if (cached && String(cached.recordId) === 'new') {
      cached.recordId = id;
      writeCache(cached);
    }
  }

  if (typeof kintone !== 'undefined' && kintone.events && !root.__surveyFloorplanStoreBound) {
    root.__surveyFloorplanStoreBound = true;
    kintone.events.on([
      'app.record.create.submit',
      'app.record.edit.submit'
    ], function (event) {
      try { applyPending(event.record); } catch (error) {}
      return event;
    });
    kintone.events.on([
      'app.record.create.submit.success',
      'app.record.edit.submit.success'
    ], function (event) {
      try { retargetNewRecord(event); } catch (error) {}
      return event;
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
