(function () {
  'use strict';

  var DIALOG_ID = 'js-survey-list-filter';
  var FILTER_FIELDS = [
    { code: 'name', label: '顧客名・フリガナ', kind: 'text', fields: ['顧客名'] },
    { code: 'address', label: '住所', kind: 'text', fields: ['顧客住所'] },
    { code: 'phone', label: '電話番号', kind: 'text', fields: ['電話番号'] },
    { code: 'date', label: '調査日', kind: 'date', fields: ['調査日'] },
    { code: 'staff', label: '担当者', kind: 'text', fields: ['担当者名'] }
  ];
  var TEXT_OPERATORS = [
    { code: 'eq', label: '=（等しい）' },
    { code: 'ne', label: '≠（等しくない）' },
    { code: 'in', label: '次のいずれかと等しい' },
    { code: 'like', label: '次のキーワードを含む' },
    { code: 'not-like', label: '次のキーワードを含まない' }
  ];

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

  function fieldByCode(code) {
    for (var i = 0; i < FILTER_FIELDS.length; i++) {
      if (FILTER_FIELDS[i].code === code) return FILTER_FIELDS[i];
    }
    return FILTER_FIELDS[0];
  }

  function fieldOptions(selected) {
    return FILTER_FIELDS.map(function (field) {
      return '<option value="' + escapeHtml(field.code) + '"' + (field.code === selected ? ' selected' : '') + '>' + escapeHtml(field.label) + '</option>';
    }).join('');
  }

  function operatorOptions(field) {
    if (field.kind === 'date') {
      return '<option value="eq">等しい</option>';
    }
    return TEXT_OPERATORS.map(function (op) {
      return '<option value="' + op.code + '"' + (op.code === 'like' ? ' selected' : '') + '>' + escapeHtml(op.label) + '</option>';
    }).join('');
  }

  function rowMarkup(selectedCode) {
    var field = fieldByCode(selectedCode);
    return (
      '<select class="js-survey-filter-select" data-role="field">' + fieldOptions(field.code) + '</select>' +
      '<select class="js-survey-filter-select" data-role="op"' + (field.kind === 'date' ? ' disabled' : '') + '>' + operatorOptions(field) + '</select>' +
      '<input class="js-survey-filter-input" data-role="value" type="text">' +
      '<button type="button" class="js-survey-filter-remove" data-role="remove" aria-label="条件を削除">－</button>'
    );
  }

  function syncAddButton(overlay) {
    var button = overlay.querySelector('[data-role="add"]');
    if (button) button.disabled = overlay.querySelectorAll('[data-condition]').length >= FILTER_FIELDS.length;
  }

  function bindRow(row, overlay) {
    var fieldSelect = row.querySelector('[data-role="field"]');
    var opSelect = row.querySelector('[data-role="op"]');
    fieldSelect.addEventListener('change', function () {
      var field = fieldByCode(fieldSelect.value);
      var keep = opSelect.disabled ? '' : opSelect.value;
      opSelect.innerHTML = operatorOptions(field);
      opSelect.disabled = field.kind === 'date';
      if (keep) opSelect.value = keep;
    });
    row.querySelector('[data-role="remove"]').addEventListener('click', function () {
      if (row.parentNode) row.parentNode.removeChild(row);
      syncAddButton(overlay);
    });
  }

  function addRow(overlay, code) {
    var list = overlay.querySelector('[data-role="rows"]');
    if (!list || list.querySelectorAll('[data-condition]').length >= FILTER_FIELDS.length) return;
    var row = document.createElement('div');
    row.className = 'js-survey-filter-row';
    row.setAttribute('data-condition', '1');
    row.innerHTML = rowMarkup(code || 'phone');
    list.appendChild(row);
    bindRow(row, overlay);
    syncAddButton(overlay);
    var input = row.querySelector('[data-role="value"]');
    if (input) input.focus();
  }

  function resetRows(overlay) {
    var list = overlay.querySelector('[data-role="rows"]');
    list.innerHTML =
      '<div class="js-survey-filter-row" data-condition="1" data-default="name">' + rowMarkup('name') + '</div>' +
      '<div class="js-survey-filter-row" data-condition="1" data-default="address">' + rowMarkup('address') + '</div>';
    var rows = list.querySelectorAll('[data-condition]');
    for (var i = 0; i < rows.length; i++) bindRow(rows[i], overlay);
    overlay.querySelector('[data-role="logic-and"]').checked = true;
    overlay.querySelector('[data-role="status"]').textContent = '';
    syncAddButton(overlay);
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
    var joiner = (op === 'ne' || op === 'not-like') ? ' and ' : ' or ';
    var parts = field.fields.map(function (code) {
      return fieldExpression(code, op, value);
    }).filter(function (part) { return part; });
    if (!parts.length) return '';
    if (parts.length === 1) return parts[0];
    return '(' + parts.join(joiner) + ')';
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

  function buildCondition(overlay) {
    var andMode = overlay.querySelector('[data-role="logic-and"]').checked;
    var status = overlay.querySelector('[data-role="status"]');
    var parts = [];
    var rows = overlay.querySelectorAll('[data-condition]');
    for (var i = 0; i < rows.length; i++) {
      var code = rows[i].querySelector('[data-role="field"]').value;
      var op = rows[i].querySelector('[data-role="op"]').value || 'like';
      var value = String(rows[i].querySelector('[data-role="value"]').value || '').trim();
      if (!value) continue;
      var field = fieldByCode(code);
      if (field.kind === 'date') {
        var iso = normalizeDate(value);
        if (!iso) {
          status.textContent = '調査日は YYYY-MM-DD で入力してください。';
          return null;
        }
        parts.push(field.fields[0] + ' = "' + iso + '"');
        continue;
      }
      var clause = textClause(field, op, value);
      if (clause) parts.push(clause);
    }
    status.textContent = '';
    if (!parts.length) return '';
    if (parts.length === 1) return parts[0];
    return parts.join(andMode ? ' and ' : ' or ');
  }

  function applyListQuery(condition) {
    var params = new URLSearchParams(location.search);
    var view = params.get('view');
    var url = '/k/' + kintone.app.getId() + '/';
    var qs = [];
    if (view) qs.push('view=' + encodeURIComponent(view));
    if (condition) qs.push('query=' + encodeURIComponent(condition));
    location.href = url + (qs.length ? '?' + qs.join('&') : '');
  }

  function mountFilter(root) {
    if (!root || root.getAttribute('data-ready') === '1') return;
    root.setAttribute('data-ready', '1');
    root.innerHTML =
      '<div class="js-survey-filter-main">' +
        '<div data-role="rows"></div>' +
        '<button type="button" class="js-survey-filter-add" data-role="add" aria-label="条件を追加">＋</button>' +
      '</div>' +
      '<div class="js-survey-filter-side">' +
        '<div class="js-survey-filter-logic">' +
          '<label><input type="radio" name="js-survey-filter-logic" data-role="logic-and" checked> すべての条件を満たす</label>' +
          '<label><input type="radio" name="js-survey-filter-logic" data-role="logic-or"> いずれかの条件を満たす</label>' +
        '</div>' +
        '<div class="js-survey-filter-actions">' +
          '<button type="button" class="js-survey-filter-btn" data-role="clear">クリア</button>' +
          '<button type="button" class="js-survey-filter-btn js-survey-filter-btn-primary" data-role="apply">検索</button>' +
        '</div>' +
        '<p class="js-survey-filter-status" data-role="status"></p>' +
      '</div>';
    root.querySelector('[data-role="add"]').addEventListener('click', function () {
      addRow(root, 'phone');
    });
    root.querySelector('[data-role="clear"]').addEventListener('click', function () {
      resetRows(root);
      applyListQuery('');
    });
    root.querySelector('[data-role="apply"]').addEventListener('click', function () {
      var condition = buildCondition(root);
      if (condition == null) return;
      applyListQuery(condition);
    });
    root.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.isComposing) return;
      if (!e.target.classList || !e.target.classList.contains('js-survey-filter-input')) return;
      e.preventDefault();
      root.querySelector('[data-role="apply"]').click();
    });
    resetRows(root);
  }

  function placeFilter() {
    var space = kintone.app.getHeaderMenuSpaceElement && kintone.app.getHeaderMenuSpaceElement();
    if (!space) return;
    var root = document.getElementById(DIALOG_ID);
    if (!root) {
      root = document.createElement('div');
      root.id = DIALOG_ID;
      root.className = 'js-survey-filter-inline';
      space.appendChild(root);
    }
    space.style.overflow = 'visible';
    space.style.height = 'auto';
    var toolbar = space.closest('.gaia-argoui-app-toolbar');
    if (toolbar) {
      toolbar.style.height = 'auto';
      toolbar.style.minHeight = '80px';
      toolbar.style.overflow = 'visible';
    }
    mountFilter(root);
  }

  kintone.events.on('app.record.index.show', function (event) {
    placeFilter();
    setTimeout(placeFilter, 0);
    return event;
  });
})();
