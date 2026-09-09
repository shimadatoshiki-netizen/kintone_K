(function () {
  'use strict';

  var FIELD_CODE = '閲覧用カルテルックアップ';
  var RELATED_APP = 337;
  var DIALOG_ID = 'js-karte-lookup-filter';
  var SHOW_EVENTS = ['app.record.create.show', 'app.record.edit.show'];
  var KARTE_ICON_SVG =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
      '<path fill="currentColor" d="M7 3h8l5 5v13H7V3zm8 1.5V9h4.5L15 4.5zM9 12h9v1.5H9V12zm0 3.5h9V17H9v-1.5zM9 8.5h4V10H9V8.5z"/>' +
    '</svg>';

  var opening = false;

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeQueryValue(value) {
    return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function normalizeLabel(value) {
    return String(value || '').replace(/\s+/g, '').trim();
  }

  function fieldText(record, code) {
    var field = record && record[code];
    if (!field) return '';
    return String(field.value == null ? '' : field.value);
  }

  function getLookupValue() {
    var rec = kintone.app.record.get();
    if (!rec || !rec.record || !rec.record[FIELD_CODE]) return '';
    return String(rec.record[FIELD_CODE].value || '').trim();
  }

  function setLookupValue(name) {
    var rec = kintone.app.record.get();
    if (!rec || !rec.record || !rec.record[FIELD_CODE]) return;
    rec.record[FIELD_CODE].value = name;
    kintone.app.record.set(rec);
  }

  function findFieldControl() {
    try {
      if (kintone.app.record && typeof kintone.app.record.getFieldElement === 'function') {
        var apiEl = kintone.app.record.getFieldElement(FIELD_CODE);
        if (apiEl) return apiEl.closest('.control-gaia') || apiEl;
      }
    } catch (e) {}
    return null;
  }

  function isExactAction(target, label) {
    var node = target;
    var hops = 0;
    while (node && node !== document.body && hops < 6) {
      var text = normalizeLabel(node.textContent);
      if (text === label) return node;
      if (text.length > 12) return null;
      node = node.parentElement;
      hops += 1;
    }
    return null;
  }

  function isDisplayed(el) {
    if (!el) return false;
    var style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }

  function getLookupPickerDialog() {
    var picker = document.querySelector('.lookup-selector-gaia');
    return picker ? picker.closest('.ocean-ui-dialog, .goog-modalpopup') : null;
  }

  function hideExtraDialogMasks() {
    var pickerDialog = getLookupPickerDialog();
    if (!pickerDialog) return;
    var pickerZ = parseInt(window.getComputedStyle(pickerDialog).zIndex, 10);
    if (isNaN(pickerZ)) return;
    Array.prototype.forEach.call(
      document.querySelectorAll('.ocean-ui-dialog-bg, .goog-modalpopup-bg'),
      function (bg) {
        var z = parseInt(window.getComputedStyle(bg).zIndex, 10);
        if (!isNaN(z) && z > pickerZ) bg.style.display = 'none';
      }
    );
  }

  function closeDialog() {
    opening = false;
    var overlay = document.getElementById(DIALOG_ID);
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    closeNativeLookupWindows();
  }

  function closeNativeLookupWindows() {
    Array.prototype.forEach.call(
      document.querySelectorAll('.lookup-selector-filter-dialog-gaia'),
      function (dialog) {
        if (!isDisplayed(dialog)) return;
        var closeBtn = dialog.querySelector(
          '.ocean-ui-dialog-close, .gaia-argoui-dialog-close, [class*="dialog-close"], [aria-label="閉じる"], [aria-label="Close"]'
        );
        if (closeBtn && typeof closeBtn.click === 'function') closeBtn.click();
        dialog.style.display = 'none';
        dialog.setAttribute('aria-hidden', 'true');
      }
    );
    hideExtraDialogMasks();
  }

  function buildQuery(nameKw, addrKw, andMode) {
    var parts = [];
    if (nameKw) parts.push('顧客名 like "' + escapeQueryValue(nameKw) + '"');
    if (addrKw) parts.push('住所 like "' + escapeQueryValue(addrKw) + '"');
    var cond = '';
    if (parts.length === 1) cond = parts[0];
    else if (parts.length > 1) cond = parts.join(andMode ? ' and ' : ' or ');
    return (cond ? cond + ' ' : '') + 'order by $id desc limit 100';
  }

  function renderRows(records) {
    if (!records.length) {
      return '<p class="js-karte-lookup-status">該当するレコードはありません。</p>';
    }
    var rows = records.map(function (record) {
      var id = fieldText(record, '$id');
      return (
        '<tr data-name="' + escapeHtml(fieldText(record, '顧客名')) + '" data-id="' + escapeHtml(id) + '">' +
          '<td>' +
            '<button type="button" class="js-karte-open-icon" data-id="' + escapeHtml(id) + '" title="カルテを表示" aria-label="カルテを表示">' +
              KARTE_ICON_SVG +
            '</button>' +
            '<span class="js-karte-lookup-name">' + escapeHtml(fieldText(record, '顧客名')) + '</span>' +
          '</td>' +
          '<td>' + escapeHtml(fieldText(record, '住所')) + '</td>' +
          '<td>' + escapeHtml(fieldText(record, 'フリガナ')) + '</td>' +
          '<td>' + escapeHtml(fieldText(record, '電話番号')) + '</td>' +
          '<td>' + escapeHtml(fieldText(record, '工事ID')) + '</td>' +
        '</tr>'
      );
    }).join('');
    return (
      '<div class="js-karte-lookup-table-wrap">' +
        '<table class="js-karte-lookup-table">' +
          '<thead><tr>' +
            '<th>顧客名</th><th>住所</th><th>フリガナ</th><th>電話番号</th><th>工事ID</th>' +
          '</tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table>' +
      '</div>'
    );
  }

  function searchRecords(overlay) {
    var nameKw = overlay.querySelector('[data-role="name"]').value.trim();
    var addrKw = overlay.querySelector('[data-role="address"]').value.trim();
    var andMode = overlay.querySelector('[data-role="logic-and"]').checked;
    var status = overlay.querySelector('[data-role="status"]');
    var result = overlay.querySelector('[data-role="result"]');
    status.textContent = '検索中...';
    result.innerHTML = '';

    kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
      app: RELATED_APP,
      query: buildQuery(nameKw, addrKw, andMode),
      fields: ['$id', '顧客名', '住所', 'フリガナ', '電話番号', '工事ID']
    }).then(function (resp) {
      var records = resp.records || [];
      status.textContent = records.length ? (records.length + '件') : '';
      result.innerHTML = renderRows(records);
    }).catch(function (err) {
      var message = (err && err.message) ? err.message : String(err);
      status.textContent = '検索に失敗しました: ' + message;
    });
  }

  function openDialog(namePrefill) {
    closeDialog();
    var overlay = document.createElement('div');
    overlay.id = DIALOG_ID;
    overlay.className = 'js-karte-lookup-overlay';
    overlay.innerHTML =
      '<div class="js-karte-lookup-dialog" role="dialog" aria-label="絞り込む">' +
        '<div class="js-karte-lookup-header">絞り込む</div>' +
        '<div class="js-karte-lookup-body">' +
          '<div class="js-karte-lookup-section-title">条件</div>' +
          '<div class="js-karte-lookup-row">' +
            '<select class="js-karte-lookup-select" disabled><option>顧客名</option></select>' +
            '<select class="js-karte-lookup-select" disabled><option>次のキーワードを含む</option></select>' +
            '<input class="js-karte-lookup-input" data-role="name" type="text">' +
          '</div>' +
          '<div class="js-karte-lookup-row">' +
            '<select class="js-karte-lookup-select" disabled><option>住所</option></select>' +
            '<select class="js-karte-lookup-select" disabled><option>次のキーワードを含む</option></select>' +
            '<input class="js-karte-lookup-input" data-role="address" type="text">' +
          '</div>' +
          '<div class="js-karte-lookup-logic">' +
            '<label><input type="radio" name="js-karte-lookup-logic" data-role="logic-and" checked> すべての条件を満たす</label>' +
            '<label><input type="radio" name="js-karte-lookup-logic" data-role="logic-or"> いずれかの条件を満たす</label>' +
          '</div>' +
          '<a href="#" class="js-karte-lookup-clear" data-role="clear">すべてクリア</a>' +
          '<div class="js-karte-lookup-actions">' +
            '<button type="button" class="js-karte-lookup-btn" data-role="cancel">キャンセル</button>' +
            '<button type="button" class="js-karte-lookup-btn js-karte-lookup-btn-primary" data-role="apply">適用</button>' +
          '</div>' +
          '<p class="js-karte-lookup-status" data-role="status"></p>' +
          '<div data-role="result"></div>' +
        '</div>' +
      '</div>';

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeDialog();
    });
    overlay.querySelector('[data-role="cancel"]').addEventListener('click', closeDialog);
    overlay.querySelector('[data-role="apply"]').addEventListener('click', function () {
      searchRecords(overlay);
    });
    overlay.querySelector('[data-role="clear"]').addEventListener('click', function (e) {
      e.preventDefault();
      overlay.querySelector('[data-role="name"]').value = '';
      overlay.querySelector('[data-role="address"]').value = '';
      overlay.querySelector('[data-role="logic-and"]').checked = true;
      overlay.querySelector('[data-role="status"]').textContent = '';
      overlay.querySelector('[data-role="result"]').innerHTML = '';
    });
    overlay.querySelector('[data-role="result"]').addEventListener('click', function (e) {
      var icon = e.target.closest('.js-karte-open-icon');
      if (icon) {
        e.preventDefault();
        e.stopPropagation();
        openKarteById(icon.getAttribute('data-id'));
        return;
      }
      var row = e.target.closest('tr[data-name]');
      if (!row) return;
      setLookupValue(row.getAttribute('data-name') || '');
      closeNativeLookupWindows();
      closeDialog();
    });

    document.body.appendChild(overlay);
    overlay.querySelector('[data-role="name"]').value = namePrefill || '';
    overlay.querySelector('[data-role="name"]').focus();
  }

  function openKarteById(recordId) {
    var id = String(recordId || '').trim();
    if (!id) return;
    if (typeof window.openKarteViewModal === 'function') {
      window.openKarteViewModal(id);
      return;
    }
    var url = location.origin + '/k/' + RELATED_APP + '/?openKarte=' + encodeURIComponent(id);
    var opened = window.open(url, '_blank');
    if (!opened) location.href = url;
  }

  function cellTextWithoutIcon(cell) {
    if (!cell) return '';
    var clone = cell.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll('.js-karte-open-icon'), function (el) {
      el.parentNode.removeChild(el);
    });
    return String(clone.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function findNameCell(row) {
    return (
      row.querySelector('td.value-5527159') ||
      row.querySelector('td[class*="value-5527159"]') ||
      row.querySelector('td.lookup-cell-gaia') ||
      row.querySelectorAll('td')[1] ||
      row.querySelector('td')
    );
  }

  function openKarteForLookupRow(row) {
    var name = cellTextWithoutIcon(findNameCell(row));
    if (!name) return;
    kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
      app: RELATED_APP,
      query: '顧客名 = "' + escapeQueryValue(name) + '" limit 1',
      fields: ['$id']
    }).then(function (resp) {
      var record = (resp.records || [])[0];
      if (!record) {
        alert('該当するカルテが見つかりませんでした。');
        return;
      }
      openKarteById(fieldText(record, '$id'));
    }).catch(function (err) {
      console.warn('[karte-lookup] open karte failed', err);
      alert('カルテの取得に失敗しました。');
    });
  }

  function placeKarteIcon(cell, btn) {
    var line = cell.querySelector('.line-cell-gaia') || cell;
    var nameEl = line.querySelector('span') || line.firstChild;
    if (nameEl) line.insertBefore(btn, nameEl);
    else line.insertBefore(btn, line.firstChild);
  }

  function decorateLookupPicker() {
    var rows = document.querySelectorAll(
      '.lookup-selector-gaia .lookup-tbody-gaia tr.lookup-tr-gaia, .lookup-tbody-gaia tr.lookup-tr-gaia'
    );
    Array.prototype.forEach.call(rows, function (row) {
      var cell = findNameCell(row);
      if (!cell) return;
      var existing = row.querySelector('.js-karte-open-icon');
      if (existing) {
        var line = cell.querySelector('.line-cell-gaia') || cell;
        var nameEl = line.querySelector('span');
        if (nameEl && existing.nextSibling === nameEl) return;
        placeKarteIcon(cell, existing);
        return;
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'js-karte-open-icon';
      btn.title = 'カルテを表示';
      btn.setAttribute('aria-label', 'カルテを表示');
      btn.innerHTML = KARTE_ICON_SVG;
      function stopAndOpen(e) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (e.type === 'click') openKarteForLookupRow(row);
      }
      btn.addEventListener('click', stopAndOpen, true);
      btn.addEventListener('mousedown', stopAndOpen, true);
      btn.addEventListener('pointerdown', stopAndOpen, true);
      placeKarteIcon(cell, btn);
    });
  }

  function watchLookupPicker() {
    var timer = null;
    var observer = new MutationObserver(function () {
      if (timer) return;
      timer = setTimeout(function () {
        timer = null;
        decorateLookupPicker();
      }, 80);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    decorateLookupPicker();
  }

  function openCustomFilter() {
    if (opening) return;
    opening = true;
    openDialog(getLookupValue());
    setTimeout(function () {
      opening = false;
    }, 400);
  }

  function interceptGet(e) {
    var control = findFieldControl();
    if (!control || !control.contains(e.target)) return;
    if (!isExactAction(e.target, '取得')) return;
    if (getLookupValue()) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    openCustomFilter();
  }

  function interceptLookupFilterButton(e) {
    if (!e.target || !e.target.closest) return;
    if (e.target.closest('#' + DIALOG_ID)) return;
    var btn = e.target.closest('.lookup-selector-filter-button-gaia');
    if (!btn || !btn.closest('.lookup-selector-gaia')) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    closeNativeLookupWindows();
    openCustomFilter();
  }

  function interceptShibori(e) {
    if (e.target.closest && e.target.closest('#' + DIALOG_ID)) return;
    if (!isExactAction(e.target, '絞り込む')) return;
    var dialog =
      e.target.closest &&
      e.target.closest('.ocean-ui-dialog, .goog-modalpopup, [role="dialog"]');
    if (!dialog) return;
    var cls = String(dialog.className || '');
    var isLookup =
      /lookup-selector/.test(cls) ||
      !!dialog.querySelector('[class*="lookup-selector"], [class*="lookup-picker"]');
    if (!isLookup) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    closeNativeLookupWindows();
    openCustomFilter();
  }

  function bindField() {
    var control = findFieldControl();
    if (!control || control.dataset.karteLookupBound === '1') return;
    control.dataset.karteLookupBound = '1';
    control.addEventListener('click', interceptGet, true);
    control.addEventListener('mousedown', interceptGet, true);
  }

  function bindWithRetry(remain) {
    bindField();
    var control = findFieldControl();
    if ((control && control.dataset.karteLookupBound === '1') || remain <= 0) return;
    setTimeout(function () {
      bindWithRetry(remain - 1);
    }, 200);
  }

  function watchNativeFilterReplace() {
    var timer = null;
    var observer = new MutationObserver(function () {
      if (timer) return;
      timer = setTimeout(function () {
        timer = null;
        var visible = null;
        Array.prototype.forEach.call(
          document.querySelectorAll('.lookup-selector-filter-dialog-gaia'),
          function (el) {
            if (!visible && isDisplayed(el)) visible = el;
          }
        );
        if (!visible) return;
        closeNativeLookupWindows();
        if (!document.getElementById(DIALOG_ID)) openCustomFilter();
      }, 0);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class']
    });
  }

  document.addEventListener('pointerdown', interceptLookupFilterButton, true);
  document.addEventListener('mousedown', interceptLookupFilterButton, true);
  document.addEventListener('click', interceptLookupFilterButton, true);
  document.addEventListener('click', interceptShibori, true);
  document.addEventListener('mousedown', interceptShibori, true);
  watchLookupPicker();
  watchNativeFilterReplace();

  SHOW_EVENTS.forEach(function (ev) {
    kintone.events.on(ev, function (event) {
      setTimeout(function () {
        bindWithRetry(10);
      }, 0);
      return event;
    });
  });
})();
