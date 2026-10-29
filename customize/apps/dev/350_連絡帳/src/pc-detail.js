(function () {
  'use strict';

  var FIELD_CODE = '閲覧用カルテルックアップ';
  var RELATED_APP = 337;
  var REPORT_APP = 294;
  var DIALOG_ID = 'js-karte-lookup-filter';
  var DISPLAY_FIELD = '閲覧用カルテ';
  var ID_FIELD = '閲覧用カルテID';
  var SHOW_EVENTS = ['app.record.create.show', 'app.record.edit.show'];
  var FILTER_FIELDS = [
    { code: 'name', label: '顧客名・フリガナ', opLabel: '次のキーワードを含む', kind: 'karte-name' },
    { code: 'address', label: '住所', opLabel: '次のキーワードを含む', kind: 'karte-like', fields: ['住所'] },
    { code: 'phone', label: '電話番号', opLabel: '次のキーワードを含む', kind: 'report-like', fields: ['電話番号', '電話番号_予備'] },
    { code: 'site-address', label: '現場住所(工事先)', opLabel: '次のキーワードを含む', kind: 'report-like', fields: ['現場場所'] },
    { code: 'work-date', label: '施工日', opLabel: '等しい', kind: 'report-date', fields: ['日付_15'] }
  ];
  var MAX_EXTRA_ROWS = 3;
  var TEXT_OPERATORS = [
    { code: 'eq', label: '=（等しい）' },
    { code: 'ne', label: '≠（等しくない）' },
    { code: 'in', label: '次のいずれかと等しい' },
    { code: 'like', label: '次のキーワードを含む' },
    { code: 'not-like', label: '次のキーワードを含まない' }
  ];
  var KARTE_ICON_SVG =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
      '<path fill="currentColor" d="M7 3h8l5 5v13H7V3zm8 1.5V9h4.5L15 4.5zM9 12h9v1.5H9V12zm0 3.5h9V17H9v-1.5zM9 8.5h4V10H9V8.5z"/>' +
    '</svg>';

  var opening = false;
  var allowNativeGet = false;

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

  function setLookupValue(name, workId) {
    var rec = kintone.app.record.get();
    if (!rec || !rec.record || !rec.record[FIELD_CODE]) return;
    var trimmed = String(name || '').trim();
    rec.record[FIELD_CODE].value = trimmed;
    kintone.app.record.set(rec);
    if (!trimmed) return;
    allowNativeGet = true;
    acquireLookup({
      name: trimmed,
      workId: String(workId || '').trim(),
      remain: 45,
      closeTries: 0,
      clickedGet: false,
      setTries: 0
    });
  }

  function finishNativeGet() {
    allowNativeGet = false;
  }

  function lookupInputReady(control, expected) {
    var input = control.querySelector('input.input-text-cybozu, input');
    return !input || input.value === expected;
  }

  function lookupAcquired(control) {
    return !!(control && control.querySelector('.validator-valid-cybozu'));
  }

  function laterAcquire(state, wait) {
    setTimeout(function () {
      acquireLookup(state);
    }, wait || 200);
  }

  function hideNativeLookupQuietly() {
    Array.prototype.forEach.call(
      document.querySelectorAll('.lookup-selector-gaia, .lookup-selector-filter-dialog-gaia'),
      function (node) {
        var dialog = node.closest('.ocean-ui-dialog, .goog-modalpopup') || node;
        dialog.style.display = 'none';
        dialog.setAttribute('aria-hidden', 'true');
        var prev = dialog.previousElementSibling;
        if (prev && /ocean-ui-dialog-bg|goog-modalpopup-bg/.test(String(prev.className || ''))) {
          prev.style.display = 'none';
        }
      }
    );
  }

  function visibleLookupSelector() {
    var nodes = document.querySelectorAll('.lookup-selector-gaia');
    for (var i = 0; i < nodes.length; i++) {
      if (isDisplayed(nodes[i])) return nodes[i];
    }
    return null;
  }

  function closeVisibleLookupSelectors() {
    var closed = false;
    var nodes = document.querySelectorAll('.lookup-selector-gaia');
    for (var i = 0; i < nodes.length; i++) {
      var dialog = nodes[i].closest('.ocean-ui-dialog, .goog-modalpopup') || nodes[i];
      var closeBtn = dialog.querySelector(
        '.ocean-ui-dialog-title-close, .ocean-ui-dialog-close, .gaia-argoui-dialog-close, [class*="dialog-close"], [aria-label="閉じる"], [aria-label="Close"]'
      );
      if (closeBtn && typeof closeBtn.click === 'function') closeBtn.click();
      dialog.style.display = 'none';
      dialog.setAttribute('aria-hidden', 'true');
      var prev = dialog.previousElementSibling;
      if (prev && /ocean-ui-dialog-bg|goog-modalpopup-bg/.test(String(prev.className || ''))) {
        prev.style.display = 'none';
      }
      closed = true;
    }
    if (!closed) return;
    var visibleDialog = false;
    Array.prototype.forEach.call(
      document.querySelectorAll('.ocean-ui-dialog, .goog-modalpopup'),
      function (dialog) {
        if (dialog.style.display === 'none') return;
        if (isDisplayed(dialog)) visibleDialog = true;
      }
    );
    if (visibleDialog) return;
    Array.prototype.forEach.call(
      document.querySelectorAll('.ocean-ui-dialog-bg, .goog-modalpopup-bg'),
      function (bg) {
        bg.style.display = 'none';
      }
    );
  }

  function acquireLookup(state) {
    if (!allowNativeGet) return;
    bindField();
    var control = findFieldControl();
    if (!control || !state.name) {
      finishNativeGet();
      return;
    }
    if (lookupAcquired(control)) {
      finishNativeGet();
      return;
    }
    if (!lookupInputReady(control, state.name)) {
      if (state.remain > 0) {
        state.remain -= 1;
        laterAcquire(state, 80);
        return;
      }
      finishNativeGet();
      return;
    }
    if (!state.clickedGet) {
      if (visibleLookupSelector() && state.closeTries < 8) {
        state.closeTries += 1;
        closeVisibleLookupSelectors();
        laterAcquire(state, 250);
        return;
      }
      state.clickedGet = true;
      var opener = control.querySelector('button.input-lookup-gaia');
      if (opener) opener.click();
      laterAcquire(state, 500);
      return;
    }
    var setButton = findMatchingSet(state.name, state.workId);
    if (setButton && state.setTries < 4) {
      state.setTries += 1;
      setButton.click();
      laterAcquire(state, 400);
      return;
    }
    if (state.remain > 0) {
      state.remain -= 1;
      laterAcquire(state, 200);
      return;
    }
    finishNativeGet();
  }

  function isSetButton(button) {
    if (!button || button.classList.contains('js-karte-open-icon')) return false;
    if (button.classList.contains('input-lookup-gaia')) return false;
    var label = normalizeLabel(button.textContent).toLowerCase();
    return label === '選択' || label === 'set' || label === '取得';
  }

  function findSetButton(row) {
    var buttons = row.querySelectorAll('button');
    var fallback = null;
    for (var i = 0; i < buttons.length; i++) {
      if (buttons[i].classList.contains('js-karte-open-icon')) continue;
      if (isSetButton(buttons[i])) return buttons[i];
      if (!fallback && buttons[i].classList.contains('button-simple-cybozu')) fallback = buttons[i];
    }
    return fallback;
  }

  function rowCellLabels(row) {
    var labels = [];
    var cells = row.querySelectorAll('td');
    for (var i = 0; i < cells.length; i++) {
      labels.push(normalizeLabel(cellTextWithoutIcon(cells[i])));
    }
    return labels;
  }

  function findMatchingSet(name, workId) {
    var wantedName = normalizeLabel(name);
    var wantedWorkId = normalizeLabel(workId);
    var rows = document.querySelectorAll(
      '.lookup-selector-gaia tr.lookup-tr-gaia, .lookup-tbody-gaia tr.lookup-tr-gaia'
    );
    var nameOnly = null;
    for (var i = 0; i < rows.length; i++) {
      var dialog = rows[i].closest('.ocean-ui-dialog, .lookup-selector-gaia');
      if (dialog && !isDisplayed(dialog)) continue;
      var labels = rowCellLabels(rows[i]);
      if (labels.indexOf(wantedName) === -1) continue;
      if (wantedWorkId && labels.indexOf(wantedWorkId) !== -1) {
        return findSetButton(rows[i]);
      }
      if (!nameOnly) nameOnly = rows[i];
    }
    if (wantedWorkId) return null;
    return nameOnly && findSetButton(nameOnly);
  }

  function hideKarteIdField() {
    try {
      kintone.app.record.setFieldShown(ID_FIELD, false);
    } catch (error) {}
    try {
      kintone.app.record.setFieldShown(FIELD_CODE, false);
    } catch (error) {}
  }

  function showKarteSavedNotice(name) {
    var existing = document.getElementById('js-karte-saved-notice');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    var notice = document.createElement('div');
    notice.id = 'js-karte-saved-notice';
    notice.className = 'js-karte-saved-notice';
    notice.setAttribute('role', 'status');
    notice.textContent = '「閲覧用カルテ」欄に入力しました。';
    document.body.appendChild(notice);
    setTimeout(function () {
      if (notice.parentNode) notice.parentNode.removeChild(notice);
    }, 1800);
  }

  function setKarteSelection(name, recordId) {
    var rec = kintone.app.record.get();
    if (!rec || !rec.record) return;
    var trimmed = String(name || '').trim();
    var id = String(recordId || '').trim();
    if (!trimmed || !rec.record[DISPLAY_FIELD]) return;
    rec.record[DISPLAY_FIELD].value = trimmed;
    if (rec.record[ID_FIELD]) rec.record[ID_FIELD].value = id;
    kintone.app.record.set(rec);
    setTimeout(function () {
      mountPickerButton();
      var current = '';
      try {
        var next = kintone.app.record.get();
        current = String((next.record[DISPLAY_FIELD] && next.record[DISPLAY_FIELD].value) || '').trim();
      } catch (error) {}
      if (current === trimmed) showKarteSavedNotice(trimmed);
    }, 0);
  }

  function mountPickerButton(remain) {
    var left = remain == null ? 20 : remain;
    var el = null;
    try {
      el = kintone.app.record.getFieldElement(DISPLAY_FIELD);
    } catch (error) {}
    if (!el) {
      if (left > 0) setTimeout(function () { mountPickerButton(left - 1); }, 200);
      return;
    }
    var input = el.querySelector('input.input-text-cybozu, input');
    if (input) input.readOnly = true;
    if (el.querySelector('.js-karte-pick-btn')) return;
    var valueEl = el.querySelector('.control-value-gaia') || el;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'js-karte-pick-btn';
    button.textContent = 'カルテを検索';
    button.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var current = '';
      try {
        var rec = kintone.app.record.get();
        current = String((rec.record[DISPLAY_FIELD] && rec.record[DISPLAY_FIELD].value) || '');
      } catch (err) {}
      openDialog(current.trim());
    });
    valueEl.appendChild(button);
  }

  function openSavedKarte(recordId, name) {
    var id = String(recordId || '').trim();
    if (id) {
      openKarteById(id);
      return;
    }
    var customerName = String(name || '').trim();
    if (!customerName) return;
    kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
      app: RELATED_APP,
      query: '顧客名 = "' + escapeQueryValue(customerName) + '" order by $id desc limit 1',
      fields: ['$id']
    }).then(function (resp) {
      var record = (resp.records || [])[0];
      if (!record) {
        alert('該当するカルテが見つかりませんでした。');
        return;
      }
      openKarteById(fieldText(record, '$id'));
    }).catch(function (err) {
      console.warn('[karte-lookup] open saved karte failed', err);
      alert('カルテの取得に失敗しました。');
    });
  }

  function renderSavedKarteLink(name, recordId) {
    var boundName = String(name || '').trim();
    var boundId = String(recordId || '').trim();
    if (!boundName) return;

    function displayContent() {
      var el = null;
      try {
        el = kintone.app.record.getFieldElement(DISPLAY_FIELD);
      } catch (error) {}
      if (el) {
        var found = el.querySelector('.control-value-content-gaia');
        if (found) return found;
        if (el.classList && el.classList.contains('control-value-content-gaia')) return el;
      }
      var labels = document.querySelectorAll('.control-label-text-gaia');
      for (var i = 0; i < labels.length; i++) {
        if (normalizeLabel(labels[i].textContent) !== normalizeLabel(DISPLAY_FIELD)) continue;
        var control = labels[i].closest('.control-gaia');
        var content = control && control.querySelector('.control-value-content-gaia');
        if (content) return content;
      }
      return null;
    }

    function apply() {
      var content = displayContent();
      if (!content) return;
      if (normalizeLabel(content.textContent) !== normalizeLabel(boundName)) return;
      if (content.dataset.karteLinkBound === '1') return;
      content.dataset.karteLinkBound = '1';
      content.classList.add('js-karte-saved-link');
      content.setAttribute('role', 'link');
      content.tabIndex = 0;
      content.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        openSavedKarte(boundId, boundName);
      });
      content.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        openSavedKarte(boundId, boundName);
      });
    }

    apply();
    var root = document.getElementById('record-gaia') || document.body;
    if (root.dataset.karteLinkWatch !== '1') {
      root.dataset.karteLinkWatch = '1';
      var timer = null;
      var observer = new MutationObserver(function () {
        if (timer) return;
        timer = setTimeout(function () {
          timer = null;
          apply();
        }, 50);
      });
      observer.observe(root, { childList: true, subtree: true });
    }
    var tries = 0;
    var poll = setInterval(function () {
      tries += 1;
      apply();
      var content = displayContent();
      if ((content && content.dataset.karteLinkBound === '1') || tries > 40) clearInterval(poll);
    }, 250);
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
    closeVisibleLookupSelectors();
    setTimeout(closeVisibleLookupSelectors, 0);
    setTimeout(closeVisibleLookupSelectors, 300);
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

  function extraFieldByCode(code) {
    for (var i = 0; i < FILTER_FIELDS.length; i++) {
      if (FILTER_FIELDS[i].code === code) return FILTER_FIELDS[i];
    }
    return FILTER_FIELDS[0];
  }

  function extraFieldOptions(selected) {
    return FILTER_FIELDS.map(function (field) {
      var picked = field.code === selected ? ' selected' : '';
      return '<option value="' + escapeHtml(field.code) + '"' + picked + '>' + escapeHtml(field.label) + '</option>';
    }).join('');
  }

  function operatorOptions(field) {
    if (field.kind === 'report-date') {
      return '<option value="eq">' + escapeHtml(field.opLabel) + '</option>';
    }
    return TEXT_OPERATORS.map(function (op) {
      var picked = op.code === 'like' ? ' selected' : '';
      return '<option value="' + op.code + '"' + picked + '>' + escapeHtml(op.label) + '</option>';
    }).join('');
  }

  function textFieldCodes(field) {
    if (field.kind === 'karte-name') return ['顧客名', 'フリガナ'];
    return field.fields || [];
  }

  function splitMatchValues(value) {
    return String(value || '').split(/[,、\n]/).map(function (part) {
      return part.trim();
    }).filter(function (part) { return part; });
  }

  function fieldExpression(code, op, value) {
    if (op === 'in') {
      var quoted = splitMatchValues(value).map(function (part) {
        return '"' + escapeQueryValue(part) + '"';
      });
      if (!quoted.length) return '';
      return code + ' in (' + quoted.join(',') + ')';
    }
    var escaped = escapeQueryValue(value);
    if (op === 'eq') return code + ' = "' + escaped + '"';
    if (op === 'ne') return code + ' != "' + escaped + '"';
    if (op === 'not-like') return code + ' not like "' + escaped + '"';
    return code + ' like "' + escaped + '"';
  }

  function textClause(field, op, value) {
    var codes = textFieldCodes(field);
    var joiner = (op === 'ne' || op === 'not-like') ? ' and ' : ' or ';
    var parts = codes.map(function (code) {
      return fieldExpression(code, op, value);
    }).filter(function (part) { return part; });
    if (!parts.length) return '';
    if (parts.length === 1) return parts[0];
    return '(' + parts.join(joiner) + ')';
  }

  function conditionRowMarkup(selectedCode) {
    var field = extraFieldByCode(selectedCode);
    var disabled = field.kind === 'report-date' ? ' disabled' : '';
    return (
      '<select class="js-karte-lookup-select" data-role="extra-field">' + extraFieldOptions(field.code) + '</select>' +
      '<select class="js-karte-lookup-select" data-role="extra-op"' + disabled + '>' + operatorOptions(field) + '</select>' +
      '<input class="js-karte-lookup-input" data-role="extra-value" type="text">' +
      '<button type="button" class="js-karte-lookup-remove" data-role="condition-remove" aria-label="条件を削除">－</button>'
    );
  }

  function bindConditionRow(row, overlay) {
    var fieldSelect = row.querySelector('[data-role="extra-field"]');
    var opSelect = row.querySelector('[data-role="extra-op"]');
    fieldSelect.addEventListener('change', function () {
      var field = extraFieldByCode(fieldSelect.value);
      var keep = opSelect.disabled ? '' : opSelect.value;
      opSelect.innerHTML = operatorOptions(field);
      opSelect.disabled = field.kind === 'report-date';
      if (keep) opSelect.value = keep;
    });
    row.querySelector('[data-role="condition-remove"]').addEventListener('click', function () {
      if (row.parentNode) row.parentNode.removeChild(row);
      syncAddConditionButton(overlay);
    });
  }

  function normalizeDate(value) {
    var text = String(value || '').trim().replace(/[./]/g, '-');
    var match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!match) {
      var compact = text.match(/^(\d{4})(\d{2})(\d{2})$/);
      if (!compact) return '';
      match = compact;
    }
    return match[1] + '-' + ('0' + match[2]).slice(-2) + '-' + ('0' + match[3]).slice(-2);
  }

  function workIdClause(ids) {
    if (!ids || !ids.length) return '__NO_MATCH__';
    if (ids.length === 1) return '工事ID = ' + ids[0];
    return '工事ID in (' + ids.join(',') + ')';
  }

  function workIdsForExtra(field, value, op) {
    var query = '';
    if (field.kind === 'report-date') {
      query = field.fields[0] + ' = "' + normalizeDate(value) + '"';
    } else {
      query = textClause(field, op || 'like', value);
      if (!query) return Promise.resolve([]);
    }
    return kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
      app: REPORT_APP,
      query: query + ' order by $id desc limit 500',
      fields: ['工事ID']
    }).then(function (resp) {
      var ids = [];
      (resp.records || []).forEach(function (record) {
        var id = String(fieldText(record, '工事ID') || '').trim();
        if (/^\d+$/.test(id) && ids.indexOf(id) === -1) ids.push(id);
      });
      return ids;
    });
  }

  function buildQuery(parts, andMode) {
    var filled = (parts || []).filter(function (part) { return part; });
    var cond = '';
    if (filled.length === 1) cond = filled[0];
    else if (filled.length > 1) cond = filled.join(andMode ? ' and ' : ' or ');
    return (cond ? cond + ' ' : '') + 'order by $id desc limit 100';
  }

  function syncAddConditionButton(overlay) {
    var button = overlay.querySelector('[data-role="add-condition"]');
    var rows = overlay.querySelectorAll('[data-role="extra-row"]');
    if (button) button.disabled = rows.length >= MAX_EXTRA_ROWS;
  }

  function addExtraCondition(overlay) {
    var list = overlay.querySelector('[data-role="extra-conditions"]');
    if (!list) return;
    if (list.querySelectorAll('[data-role="extra-row"]').length >= MAX_EXTRA_ROWS) return;
    var row = document.createElement('div');
    row.className = 'js-karte-lookup-row';
    row.setAttribute('data-role', 'extra-row');
    row.setAttribute('data-condition', '1');
    row.innerHTML = conditionRowMarkup('phone');
    list.appendChild(row);
    bindConditionRow(row, overlay);
    syncAddConditionButton(overlay);
    row.querySelector('[data-role="extra-value"]').focus();
  }

  function renderRows(records) {
    if (!records.length) {
      return '<p class="js-karte-lookup-status">該当するレコードはありません。</p>';
    }
    var rows = records.map(function (record) {
      var id = fieldText(record, '$id');
      return (
        '<tr data-name="' + escapeHtml(fieldText(record, '顧客名')) + '" data-id="' + escapeHtml(id) + '" data-work-id="' + escapeHtml(fieldText(record, '工事ID')) + '">' +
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
    var andMode = overlay.querySelector('[data-role="logic-and"]').checked;
    var status = overlay.querySelector('[data-role="status"]');
    var result = overlay.querySelector('[data-role="result"]');
    var parts = [];
    var extras = [];
    var conditionRows = overlay.querySelectorAll('[data-condition]');
    for (var i = 0; i < conditionRows.length; i++) {
      var code = conditionRows[i].querySelector('[data-role="extra-field"]').value;
      var op = conditionRows[i].querySelector('[data-role="extra-op"]').value || 'like';
      var value = String(conditionRows[i].querySelector('[data-role="extra-value"]').value || '').trim();
      if (!value) continue;
      var field = extraFieldByCode(code);
      if (field.kind === 'report-date' && !normalizeDate(value)) {
        status.textContent = field.label + 'は YYYY-MM-DD で入力してください。';
        return;
      }
      if (field.kind === 'karte-name' || field.kind === 'karte-like') {
        var clause = textClause(field, op, value);
        if (clause) parts.push(clause);
      } else {
        extras.push({ field: field, value: value, op: op });
      }
    }
    status.textContent = '検索中...';
    result.innerHTML = '';

    Promise.all(extras.map(function (extra) {
      return workIdsForExtra(extra.field, extra.value, extra.op);
    })).then(function (idLists) {
      var hadNoMatch = false;
      for (var n = 0; n < idLists.length; n++) {
        var clause = workIdClause(idLists[n]);
        if (clause === '__NO_MATCH__') {
          hadNoMatch = true;
          if (andMode) {
            status.textContent = '';
            result.innerHTML = renderRows([]);
            return null;
          }
          continue;
        }
        parts.push(clause);
      }
      if (!parts.length && hadNoMatch) {
        status.textContent = '';
        result.innerHTML = renderRows([]);
        return null;
      }
      return kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
        app: RELATED_APP,
        query: buildQuery(parts, andMode),
        fields: ['$id', '顧客名', '住所', 'フリガナ', '電話番号', '工事ID']
      });
    }).then(function (resp) {
      if (!resp) return;
      var records = resp.records || [];
      status.textContent = records.length ? (records.length + '件') : '';
      result.innerHTML = renderRows(records);
    }).catch(function (err) {
      var message = (err && err.message) ? err.message : String(err);
      status.textContent = '検索に失敗しました: ' + message;
    });
  }

  function openDialog(namePrefill) {
    if (document.getElementById(DIALOG_ID)) return;
    closeDialog();
    var overlay = document.createElement('div');
    overlay.id = DIALOG_ID;
    overlay.className = 'js-karte-lookup-overlay';
    overlay.innerHTML =
      '<div class="js-karte-lookup-dialog" role="dialog" aria-label="絞り込む">' +
        '<div class="js-karte-lookup-header">絞り込む</div>' +
        '<div class="js-karte-lookup-body">' +
          '<div class="js-karte-lookup-section-title">条件</div>' +
          '<div class="js-karte-lookup-row" data-condition="1" data-default="name">' +
            conditionRowMarkup('name') +
          '</div>' +
          '<div class="js-karte-lookup-row" data-condition="1" data-default="address">' +
            conditionRowMarkup('address') +
          '</div>' +
          '<div data-role="extra-conditions"></div>' +
          '<button type="button" class="js-karte-lookup-add" data-role="add-condition" aria-label="条件を追加">＋</button>' +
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
    overlay.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing) return;
      if (!e.target.classList || !e.target.classList.contains('js-karte-lookup-input')) return;
      e.preventDefault();
      searchRecords(overlay);
    });
    overlay.querySelector('[data-role="add-condition"]').addEventListener('click', function () {
      addExtraCondition(overlay);
    });
    var initialRows = overlay.querySelectorAll('[data-condition]');
    for (var i = 0; i < initialRows.length; i++) bindConditionRow(initialRows[i], overlay);
    overlay.querySelector('[data-role="clear"]').addEventListener('click', function (e) {
      e.preventDefault();
      var defaults = overlay.querySelectorAll('[data-default]');
      for (var n = 0; n < defaults.length; n++) {
        var code = defaults[n].getAttribute('data-default');
        var field = extraFieldByCode(code);
        var select = defaults[n].querySelector('[data-role="extra-field"]');
        var op = defaults[n].querySelector('[data-role="extra-op"]');
        var input = defaults[n].querySelector('[data-role="extra-value"]');
        if (select) select.value = field.code;
        if (op) {
          op.innerHTML = operatorOptions(field);
          op.disabled = field.kind === 'report-date';
        }
        if (input) input.value = '';
      }
      overlay.querySelector('[data-role="logic-and"]').checked = true;
      overlay.querySelector('[data-role="extra-conditions"]').innerHTML = '';
      overlay.querySelector('[data-role="status"]').textContent = '';
      overlay.querySelector('[data-role="result"]').innerHTML = '';
      syncAddConditionButton(overlay);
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
      setKarteSelection(row.getAttribute('data-name') || '', row.getAttribute('data-id') || '');
      hideNativeLookupQuietly();
    });

    document.body.appendChild(overlay);
    var nameRow = overlay.querySelector('[data-default="name"]');
    var nameInput = nameRow ? nameRow.querySelector('[data-role="extra-value"]') : null;
    if (nameInput) {
      nameInput.value = namePrefill || '';
      nameInput.focus();
    }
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
    if (document.getElementById(DIALOG_ID)) return;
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
    if (allowNativeGet || getLookupValue()) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    openCustomFilter();
  }

  function interceptLookupFilterButton(e) {
    if (allowNativeGet) return;
    if (!e.target || !e.target.closest) return;
    if (e.target.closest('#' + DIALOG_ID)) return;
    var btn = e.target.closest('.lookup-selector-filter-button-gaia');
    if (!btn || !btn.closest('.lookup-selector-gaia')) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    closeNativeLookupWindows();
    if (!document.getElementById(DIALOG_ID)) openCustomFilter();
  }

  function interceptShibori(e) {
    if (allowNativeGet) return;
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
    if (!document.getElementById(DIALOG_ID)) openCustomFilter();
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
        if (!visible || allowNativeGet) return;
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
      if (event.record[DISPLAY_FIELD]) event.record[DISPLAY_FIELD].disabled = true;
      if (event.record[ID_FIELD]) event.record[ID_FIELD].disabled = true;
      setTimeout(function () {
        hideKarteIdField();
        mountPickerButton();
        bindWithRetry(10);
      }, 0);
      return event;
    });
  });

  kintone.events.on('app.record.detail.show', function (event) {
    hideKarteIdField();
    var record = event.record || {};
    var name = String((record[DISPLAY_FIELD] && record[DISPLAY_FIELD].value) || '').trim();
    var recordId = String((record[ID_FIELD] && record[ID_FIELD].value) || '').trim();
    if (name) {
      setTimeout(function () {
        renderSavedKarteLink(name, recordId, 10);
      }, 0);
    }
    return event;
  });
})();
