(function () {
  'use strict';

  /**
   * 顧客情報の履歴関連レコード。
   * 新しい日付を上にし、指定件数だけ見せて残りは枠内スクロール。
   * dateHeaders は表示ラベル（見積日（表示用）は「見積日」で前方一致）。
   */
  var HISTORY_FIELDS = [
    { code: '工事情報_Ref', label: '施工履歴', dateHeaders: ['工事開始日'], visibleRows: 3 },
    { code: '見積もり履歴', label: '見積り履歴', dateHeaders: ['見積日'], visibleRows: 3 },
    { code: '問合せ内容_Ref', label: '問合せ内容', dateHeaders: ['通話日時'], visibleRows: 3 },
    {
      code: '問合せ内容_355_Ref',
      label: '問合せ内容（サドルテスト）',
      dateHeaders: ['通話日時'],
      visibleRows: 3
    },
    {
      code: '点検・アフターフォロー情報_Ref',
      label: '点検・アフター情報',
      dateHeaders: ['最新点検日'],
      visibleRows: 3
    },
    { code: 'モニタリング履歴', label: 'モニタリング履歴', dateHeaders: ['点検日'], visibleRows: 10 }
  ];

  var SHOW_EVENTS = [
    'app.record.detail.show',
    'app.record.edit.show',
    'app.record.create.show'
  ];

  function normalizeText(value) {
    return String(value || '').replace(/\s+/g, '');
  }

  function getFieldElement(config) {
    try {
      if (kintone.app.record && typeof kintone.app.record.getFieldElement === 'function') {
        var apiEl = kintone.app.record.getFieldElement(config.code);
        if (apiEl) {
          return apiEl.closest('.control-gaia') || apiEl;
        }
      }
    } catch (e) {}

    var needle = normalizeText(config.label);
    var controls = document.querySelectorAll('.control-reference_table-field-gaia');
    for (var i = 0; i < controls.length; i++) {
      var label = controls[i].querySelector('.control-label-gaia, .control-label-text-gaia');
      if (normalizeText(label && label.textContent) === needle) return controls[i];
    }
    return null;
  }

  function findTable(fieldEl) {
    return fieldEl.querySelector('table.reference-subtable-gaia, table.subtable-gaia, table');
  }

  function isTransparent(color) {
    return !color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)';
  }

  function sampleHeaderBackground(table) {
    var sample = document.querySelector(
      '.control-reference_table-field-gaia:not(.js-history-ref) th.subtable-label-gaia'
    );
    var sources = [
      sample,
      table.tHead && table.tHead.querySelector('th'),
      table.tHead
    ];
    for (var i = 0; i < sources.length; i++) {
      if (!sources[i]) continue;
      var bg = window.getComputedStyle(sources[i]).backgroundColor;
      if (!isTransparent(bg)) return bg;
    }
    return '';
  }

  function applyHeaderLook(table) {
    var bg = sampleHeaderBackground(table);
    if (!bg) return;
    var cells = table.querySelectorAll('thead th, thead td');
    for (var i = 0; i < cells.length; i++) {
      cells[i].style.backgroundColor = bg;
    }
  }

  function ensureScrollWrap(table) {
    var parent = table.parentElement;
    if (
      parent &&
      (parent.classList.contains('js-history-ref-scroll') ||
        parent.classList.contains('js-aftercare-ref-scroll'))
    ) {
      parent.classList.add('js-history-ref-scroll');
      return parent;
    }
    var wrap = document.createElement('div');
    wrap.className = 'js-history-ref-scroll';
    parent.insertBefore(wrap, table);
    wrap.appendChild(table);
    return wrap;
  }

  function parseDateMs(text) {
    var raw = String(text || '').trim();
    if (!raw) return 0;
    var normalized = raw
      .replace(/年/g, '-')
      .replace(/月/g, '-')
      .replace(/日/g, '')
      .replace(/\./g, '-')
      .replace(/\//g, '-');
    var ms = Date.parse(normalized);
    return isNaN(ms) ? 0 : ms;
  }

  function findDateColumnIndex(table, dateHeaders) {
    var row = table.tHead && table.tHead.rows[0];
    if (!row) return -1;
    var texts = [];
    var i;
    for (i = 0; i < row.cells.length; i++) {
      texts.push(normalizeText(row.cells[i].textContent));
    }
    var needles = (dateHeaders || []).map(normalizeText);
    var n;
    for (n = 0; n < needles.length; n++) {
      for (i = 0; i < texts.length; i++) {
        if (texts[i] === needles[n]) return i;
      }
    }
    for (n = 0; n < needles.length; n++) {
      for (i = 0; i < texts.length; i++) {
        if (needles[n] && texts[i].indexOf(needles[n]) === 0) return i;
      }
    }
    return -1;
  }

  function dateSignature(rows, col) {
    return rows
      .map(function (row) {
        return row.cells[col] ? normalizeText(row.cells[col].textContent) : '';
      })
      .join('|');
  }

  function sortLatestFirst(table, dateHeaders) {
    var tbody = table.tBodies && table.tBodies[0];
    if (!tbody || tbody.rows.length < 2) return;
    var col = findDateColumnIndex(table, dateHeaders);
    if (col < 0) return;

    var rows = Array.prototype.slice.call(tbody.rows);
    if (tbody.getAttribute('data-history-sorted') === dateSignature(rows, col)) return;

    rows.sort(function (a, b) {
      var aText = a.cells[col] ? a.cells[col].textContent : '';
      var bText = b.cells[col] ? b.cells[col].textContent : '';
      return parseDateMs(bText) - parseDateMs(aText);
    });
    rows.forEach(function (row) {
      tbody.appendChild(row);
    });
    tbody.setAttribute(
      'data-history-sorted',
      dateSignature(Array.prototype.slice.call(tbody.rows), col)
    );
  }

  function measureVisibleHeight(table, visibleRows) {
    var headerRow = table.tHead && table.tHead.rows[0];
    var headerH = headerRow ? headerRow.getBoundingClientRect().height : 0;
    var tbody = table.tBodies && table.tBodies[0];
    if (!tbody) return 0;
    var count = Math.min(visibleRows, tbody.rows.length);
    var rowsH = 0;
    for (var i = 0; i < count; i++) {
      rowsH += tbody.rows[i].getBoundingClientRect().height;
    }
    if (!rowsH) return 0;
    return Math.ceil(headerH + rowsH + 1);
  }

  function limitVisibleRows(fieldEl, config) {
    var table = findTable(fieldEl);
    if (!table) return false;

    var tbody = table.tBodies && table.tBodies[0];
    if (!tbody || !tbody.rows.length) return true;

    sortLatestFirst(table, config.dateHeaders);
    applyHeaderLook(table);

    var wrap = ensureScrollWrap(table);
    var visibleH = measureVisibleHeight(table, config.visibleRows);
    if (!visibleH) return false;

    var overflow = tbody.rows.length > config.visibleRows;
    wrap.style.overflowY = overflow ? 'auto' : 'hidden';
    wrap.style.maxHeight = overflow ? visibleH + 'px' : '';
    if (overflow) {
      var again = measureVisibleHeight(table, config.visibleRows);
      if (again) wrap.style.maxHeight = again + 'px';
    }
    return true;
  }

  function watchHistory(fieldEl, config) {
    if (fieldEl.getAttribute('data-history-watch') === '1') return;
    fieldEl.setAttribute('data-history-watch', '1');
    fieldEl.classList.add('js-history-ref');

    var applying = false;
    function run() {
      if (applying) return;
      applying = true;
      try {
        limitVisibleRows(fieldEl, config);
      } finally {
        applying = false;
      }
    }

    run();

    var timer = null;
    var observer = new MutationObserver(function () {
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, 50);
    });
    observer.observe(fieldEl, { childList: true, subtree: true });
  }

  function bindHistories() {
    var pending = false;
    HISTORY_FIELDS.forEach(function (config) {
      var fieldEl = getFieldElement(config);
      if (!fieldEl) {
        pending = true;
        return;
      }
      watchHistory(fieldEl, config);
    });
    return pending;
  }

  kintone.events.on(SHOW_EVENTS, function (event) {
    var tries = 0;
    function attempt() {
      var pending = bindHistories();
      tries += 1;
      if (pending && tries < 25) setTimeout(attempt, 200);
    }
    setTimeout(attempt, 0);
    return event;
  });
})();

(function () {
  'use strict';

  var CONSTRUCTION_HISTORY_FIELD_CODE = '工事情報_Ref';
  var CONSTRUCTION_HISTORY_LABEL = '施工履歴';
  var CONSTRUCTION_ID_HEADER = '工事ID';
  var WORK_REPORT_APP_ID = 294;
  var KARTE_APP_ID = 337;
  var CONSTRUCTION_ID_FIELD_CODE = '工事ID';

  if (!window.__constructionHistoryKarteJumpBound) {
    window.__constructionHistoryKarteJumpBound = true;
    ['pointerdown', 'mousedown', 'click'].forEach(function (eventName) {
      document.addEventListener(eventName, function (event) {
        handleConstructionHistoryShowEvent(event, eventName);
      }, true);
    });
  }

  function handleConstructionHistoryShowEvent(event, eventName) {
    var action = findConstructionHistoryShowAction(event.target);
    if (!action) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (eventName !== 'click') return;

    openMatchingKarte(action.row, action.table, action.anchor);
  }

  function findConstructionHistoryShowAction(target) {
    if (!target || !target.closest) return null;

    var cell = target.closest(
      'td.listTable-action-show-gaia, td.listTable-actionCell-gaia, a.listTable-action-gaia, span.show-image-gaia'
    );
    if (!cell) return null;

    var fieldEl = cell.closest('.control-reference_table-field-gaia');
    if (!isConstructionHistoryField(fieldEl)) return null;

    var row = cell.closest('tr');
    var table = fieldEl.querySelector('table.reference-subtable-gaia, table');
    if (!row || !table) return null;

    var anchor = cell.closest('a') || (row.querySelector && row.querySelector('a.listTable-action-gaia'));
    return { fieldEl: fieldEl, row: row, table: table, anchor: anchor };
  }

  function isConstructionHistoryField(fieldEl) {
    if (!fieldEl) return false;
    try {
      if (kintone.app.record && typeof kintone.app.record.getFieldElement === 'function') {
        var apiEl = kintone.app.record.getFieldElement(CONSTRUCTION_HISTORY_FIELD_CODE);
        var wrap = apiEl && (apiEl.closest('.control-gaia') || apiEl);
        if (wrap && (wrap === fieldEl || wrap.contains(fieldEl) || fieldEl.contains(wrap))) {
          return true;
        }
      }
    } catch (e) {}

    var label = fieldEl.querySelector('.control-label-gaia, .control-label-text-gaia');
    var text = label ? String(label.textContent || '').replace(/\s+/g, '') : '';
    return text.indexOf(CONSTRUCTION_HISTORY_LABEL.replace(/\s+/g, '')) !== -1;
  }

  function getHeaderIndex(table, headerText) {
    var headers = table.querySelectorAll('thead th, thead td');
    var needle = String(headerText || '').replace(/\s+/g, '');
    for (var i = 0; i < headers.length; i++) {
      var text = String(headers[i].textContent || '').replace(/\s+/g, '');
      if (text.indexOf(needle) !== -1) return i;
    }
    return -1;
  }

  function getConstructionIdFromRow(row, table) {
    var col = getHeaderIndex(table, CONSTRUCTION_ID_HEADER);
    if (col < 0) return '';
    var cell = row.cells[col];
    return cell ? String(cell.textContent || '').replace(/,/g, '').trim() : '';
  }

  function getWorkReportRecordIdFromAnchor(anchor) {
    if (!anchor) return '';
    var href = String(anchor.getAttribute('href') || anchor.href || '');
    var appMatch = href.match(/\/k\/(?:guest\/\d+\/)?(\d+)\//);
    if (appMatch && Number(appMatch[1]) !== WORK_REPORT_APP_ID) return '';
    var recordMatch = href.match(/[#&]record=(\d+)/);
    return recordMatch ? recordMatch[1] : '';
  }

  function showJumpError(message) {
    if (typeof window.alert === 'function') {
      window.alert(message);
    }
  }

  function openKarteInCurrentTab(karteRecordId) {
    if (typeof window.openKarteViewModal === 'function') {
      window.openKarteViewModal(karteRecordId);
      return;
    }
    var url = buildKarteListUrl(karteRecordId);
    var opened = window.open(url, '_blank');
    if (!opened) location.href = url;
  }

  function buildKarteListUrl(karteRecordId) {
    var query = '$id = ' + karteRecordId + ' order by $id desc';
    return '/k/' + KARTE_APP_ID + '/?query=' + encodeURIComponent(query) +
      '&openKarte=' + encodeURIComponent(String(karteRecordId));
  }

  function getConstructionIdFromWorkReport(recordId) {
    return kintone.api(kintone.api.url('/k/v1/record.json', true), 'GET', {
      app: WORK_REPORT_APP_ID,
      id: recordId
    }).then(function (resp) {
      var field = resp && resp.record && resp.record[CONSTRUCTION_ID_FIELD_CODE];
      return field && field.value != null ? String(field.value).trim() : '';
    });
  }

  function getKarteRecordIdByConstructionId(constructionId) {
    var numericId = Number(String(constructionId).replace(/,/g, '').trim());
    if (!numericId) return Promise.resolve('');
    return kintone.api(kintone.api.url('/k/v1/records.json', true), 'GET', {
      app: KARTE_APP_ID,
      query: CONSTRUCTION_ID_FIELD_CODE + ' = ' + numericId + ' order by $id desc limit 1',
      fields: ['$id', CONSTRUCTION_ID_FIELD_CODE]
    }).then(function (resp) {
      var record = resp && resp.records && resp.records[0];
      if (!record || !record.$id || record.$id.value == null) return '';
      return String(record.$id.value);
    });
  }

  function openMatchingKarte(row, table, anchor) {
    if (row.getAttribute('data-karte-jumping') === '1') return;
    row.setAttribute('data-karte-jumping', '1');

    var constructionId = getConstructionIdFromRow(row, table);
    var workReportRecordId = getWorkReportRecordIdFromAnchor(anchor);

    Promise.resolve(constructionId)
      .then(function (id) {
        if (id) return id;
        if (!workReportRecordId) return '';
        return getConstructionIdFromWorkReport(workReportRecordId);
      })
      .then(function (id) {
        if (!id) {
          throw new Error('工事IDを取得できませんでした。');
        }
        constructionId = id;
        return getKarteRecordIdByConstructionId(id);
      })
      .then(function (karteRecordId) {
        if (!karteRecordId) {
          throw new Error('工事ID ' + constructionId + ' に対応するカルテが見つかりません。');
        }
        openKarteInCurrentTab(karteRecordId);
        row.removeAttribute('data-karte-jumping');
      })
      .catch(function (error) {
        console.warn('[construction-history-karte-jump]', error);
        showJumpError(error && error.message ? error.message : '対応するカルテを開けませんでした。');
        row.removeAttribute('data-karte-jumping');
      });
  }
})();
