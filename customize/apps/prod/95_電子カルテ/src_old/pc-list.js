//
// カルテ検索

(function () {
    'use strict';
  
    let searchInputs = [];
    const STORAGE_KEY_VALUES = 'customSearchValues_app_' + kintone.app.getId();
    const STORAGE_KEY_HISTORY = 'customSearchHistory_app_' + kintone.app.getId();
    const HISTORY_LIMIT = 10;
  
    kintone.events.on('app.record.index.show', function (event) {
      if (document.getElementById('custom-search-root')) {
        restoreSavedValues();
        return event;
      }
  
      const header = kintone.app.getHeaderMenuSpaceElement();
      if (!header) return event;
  
      const root = document.createElement('div');
      root.id = 'custom-search-root';
      root.style.display = 'flex';
      root.style.flexWrap = 'wrap';
      root.style.gap = '8px';
      root.style.alignItems = 'center';
      root.style.margin = '8px 0';
  
      const textFields = [
        { label: 'カルテ番号', code: 'カルテ番号' },
        { label: '工事ID', code: '工事ID' },
        { label: '顧客ID', code: '顧客ID' },
        { label: '電話番号', code: '電話番号' },
        { label: '備考欄', code: '備考欄' },
        { label: '工事名', code: '工事名' },
        { label: '請求先（電話番号）', code: '請求先（電話番号）' },
        { label: '請求先（氏名）', code: '請求先（氏名）' },
        { label: '請求先（住所）', code: '請求先（住所）' },
        { label: '工事先（顧客名）', code: '工事先（顧客名）' },
        { label: '工事先（顧客名カナ）', code: '工事先（顧客名カナ）' },
        { label: '工事先（電話番号）', code: '工事先（電話番号）' },
        { label: '工事先（現場住所）', code: '工事先（現場住所）' },
        { label: '支払い条件（締日）', code: '支払い条件（締日）' },
        { label: '支払い条件（着日）', code: '支払い条件（着日）' },
        { label: '支払い条件（支払日）', code: '支払い条件（支払日）' }
      ];
  
      const userFields = [
        { label: '更新者', code: '更新者' },
        { label: '作成者', code: '作成者' }
      ];
  
      const statusFields = [
        { label: 'コミッション未払い（入金済み）', code: 'コミッション未払い（入金済み）' },
        { label: 'コミッション支払い済', code: 'コミッション支払い済' },
        { label: '紹介料未払い（入金済み）', code: '紹介料未払い（入金済み）' },
        { label: '紹介料支払い済み', code: '紹介料支払い済み' },
        { label: '未入金', code: '未入金' }
      ];
  
      const dateFields = [
        { label: '受注情報（工事完了日）', code: '受注情報（工事完了日）' }
      ];
  
      root.appendChild(createBlock('文字列検索', textFields, 'text'));
      root.appendChild(createBlock('ユーザー検索', userFields, 'user'));
      root.appendChild(createBlock('状態検索', statusFields, 'status'));
      root.appendChild(createBlock('日付検索', dateFields, 'date'));
  
      const searchBtn = document.createElement('button');
      searchBtn.textContent = '検索';
      searchBtn.style.height = '30px';
      searchBtn.style.padding = '0 12px';
      searchBtn.onclick = function () {
        executeSearch();
      };
  
      const clearBtn = document.createElement('button');
      clearBtn.textContent = 'クリア';
      clearBtn.style.height = '30px';
      clearBtn.style.padding = '0 12px';
      clearBtn.onclick = function () {
        clearAll();
      };
  
      root.appendChild(searchBtn);
      root.appendChild(clearBtn);
  
      header.appendChild(root);
  
      restoreSavedValues();
  
      return event;
    });
  
    function createBlock(title, fields, type) {
      const wrap = document.createElement('div');
      wrap.style.display = 'flex';
      wrap.style.alignItems = 'center';
      wrap.style.gap = '5px';
  
      const label = document.createElement('span');
      label.textContent = title;
      label.style.fontWeight = 'bold';
      label.style.fontSize = '13px';
      label.style.whiteSpace = 'nowrap';
  
      const select = document.createElement('select');
      select.style.height = '28px';
  
      fields.forEach(function (field) {
        const option = document.createElement('option');
        option.value = field.code;
        option.textContent = field.label;
        select.appendChild(option);
      });
  
      const input = document.createElement('input');
      input.type = (type === 'date') ? 'date' : 'text';
      input.style.height = '26px';
      input.style.width = '140px';
  
      if (type !== 'date') {
        const listId = 'custom-search-history-' + title;
        input.setAttribute('list', listId);
  
        const datalist = document.createElement('datalist');
        datalist.id = listId;
        wrap.appendChild(datalist);
  
        input.addEventListener('focus', function () {
          updateDatalist(select.value, datalist);
        });
  
        input.addEventListener('input', function () {
          updateDatalist(select.value, datalist);
          saveCurrentValues();
        });
  
        select.addEventListener('change', function () {
          updateDatalist(select.value, datalist);
          saveCurrentValues();
        });
      } else {
        input.addEventListener('change', saveCurrentValues);
        select.addEventListener('change', saveCurrentValues);
      }
  
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          executeSearch();
        }
      });
  
      wrap.appendChild(label);
      wrap.appendChild(select);
      wrap.appendChild(input);
  
      searchInputs.push({
        title: title,
        select: select,
        input: input,
        type: type
      });
  
      return wrap;
    }
  
    function executeSearch() {
      const conditions = [];
  
      searchInputs.forEach(function (item) {
        const field = item.select.value;
        const value = item.input.value.trim();
  
        if (!value) return;
  
        if (item.type === 'text') {
          conditions.push(field + ' like "' + escapeQuery(value) + '"');
        } else if (item.type === 'user') {
          conditions.push(field + ' in ("' + escapeQuery(value) + '")');
        } else if (item.type === 'status') {
          conditions.push(field + ' in ("' + escapeQuery(value) + '")');
        } else if (item.type === 'date') {
          conditions.push(field + ' = "' + escapeQuery(value) + '"');
        }
  
        addHistory(field, value);
      });
  
      saveCurrentValues();
  
      const query = conditions.join(' and ');
      moveToQuery(query);
    }
  
    function clearAll() {
      searchInputs.forEach(function (item) {
        item.input.value = '';
      });
  
      localStorage.removeItem(STORAGE_KEY_VALUES);
      moveToQuery('');
    }
  
    function moveToQuery(query) {
      const appId = kintone.app.getId();
      const viewId = kintone.app.getViewId();
      let url = '/k/' + appId + '/?view=' + viewId;
  
      if (query) {
        url += '&q=' + encodeURIComponent(query);
      }
  
      location.href = url;
    }
  
    function saveCurrentValues() {
      const values = searchInputs.map(function (item) {
        return {
          title: item.title,
          type: item.type,
          field: item.select.value,
          value: item.input.value
        };
      });
      localStorage.setItem(STORAGE_KEY_VALUES, JSON.stringify(values));
    }
  
    function restoreSavedValues() {
      const raw = localStorage.getItem(STORAGE_KEY_VALUES);
      if (!raw) return;
  
      let values;
      try {
        values = JSON.parse(raw);
      } catch (e) {
        return;
      }
  
      searchInputs.forEach(function (item) {
        const saved = values.find(function (v) {
          return v.title === item.title && v.type === item.type;
        });
  
        if (!saved) return;
  
        item.select.value = saved.field;
        item.input.value = saved.value;
  
        const listId = item.input.getAttribute('list');
        if (listId) {
          const datalist = document.getElementById(listId);
          if (datalist) {
            updateDatalist(item.select.value, datalist);
          }
        }
      });
    }
  
    function addHistory(fieldCode, value) {
      if (!value) return;
  
      const history = getHistory();
      if (!history[fieldCode]) {
        history[fieldCode] = [];
      }
  
      history[fieldCode] = history[fieldCode].filter(function (v) {
        return v !== value;
      });
  
      history[fieldCode].unshift(value);
      history[fieldCode] = history[fieldCode].slice(0, HISTORY_LIMIT);
  
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(history));
    }
  
    function getHistory() {
      const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
      if (!raw) return {};
  
      try {
        return JSON.parse(raw) || {};
      } catch (e) {
        return {};
      }
    }
  
    function updateDatalist(fieldCode, datalist) {
      const history = getHistory();
      const list = history[fieldCode] || [];
  
      datalist.innerHTML = '';
      list.forEach(function (value) {
        const option = document.createElement('option');
        option.value = value;
        datalist.appendChild(option);
      });
    }
  
    function escapeQuery(value) {
      return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    }
  })();