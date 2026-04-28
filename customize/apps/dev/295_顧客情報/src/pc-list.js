(function() {
  'use strict';

  const STORAGE_KEY = 'customer_advanced_search_v2';
  const UI_ID = 'customer-advanced-search';
  const STYLE_ID = 'customer-advanced-search-style';

  const MAIN_APP_ID = kintone.app.getId();

  /** dev:顧客295⇔工事報告294／prod:顧客96⇔工事報告97 */
  var REPORT_APP_ID_BY_CUSTOMER_APP = {
    '295': 294,
    '96': 97
  };
  var REPORT_APP_ID = REPORT_APP_ID_BY_CUSTOMER_APP[String(kintone.app.getId())];
  if (REPORT_APP_ID === undefined) {
    console.warn('[customer-search] 顧客アプリID未登録 → 工事報告294を既定にします', { mainAppId: kintone.app.getId() });
    REPORT_APP_ID = 294;
  }

  var MAIN_FIELDS = {
    id: '顧客ID',
    name: '顧客名',
    kana: 'ﾌﾘｶﾞﾅ',
    address: '文字列__複数行__2',
    billingAddress: '請求先住所'
  };

  var REPORT_FIELDS = {
    customerId: '顧客ID',
    siteAddress: '現場場所',
    workDate: '工事日',
    warrantyDate: '保証期限_顧客大臣',
    workType: '工事種別',
    builderName: '工務店名_店舗名',
    introducer: 'ルックアップ_29',
    continuation: '継続契約_顧客大臣'
  };

  function escapeQueryValue(value) {
    return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function normalizeText(value) {
    return String(value || '').replace(/\u3000/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function saveState(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state || {}));
  }

  function loadState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch (e) {
      return {};
    }
  }

  function unique(values) {
    return Array.from(new Set((values || []).filter(function(v) {
      return v !== '' && v !== null && v !== undefined;
    })));
  }

  function intersectArrays(a, b) {
    var bSet = new Set(b);
    return a.filter(function(v) {
      return bSet.has(v);
    });
  }

  function chunkArray(arr, size) {
    var result = [];
    for (var i = 0; i < arr.length; i += size) {
      result.push(arr.slice(i, i + size));
    }
    return result;
  }

  function buildInQuery(fieldCode, values, numberLike) {
    if (!values.length) return '__NO_MATCH__';
    var chunks = chunkArray(values, 100);
    return chunks.map(function(chunk) {
      var body = chunk.map(function(v) {
        return numberLike ? String(Number(v)) : '"' + escapeQueryValue(v) + '"';
      }).join(', ');
      return fieldCode + ' in (' + body + ')';
    }).join(' or ');
  }

  async function fetchAllRecords(app, query, fields) {
    var all = [];
    var offset = 0;

    while (true) {
      var params = {
        app: app,
        query: (query ? query + ' ' : '') + 'limit 500 offset ' + offset
      };
      if (fields && fields.length) params.fields = fields;

      try {
        var resp = await kintone.api(
          kintone.api.url('/k/v1/records.json', true),
          'GET',
          params
        );

        all.push.apply(all, resp.records || []);

        if (!resp.records || resp.records.length < 500) break;
        offset += 500;
      } catch (e) {
        if (String(e && e.code) !== 'GAIA_IQ10') {
          console.error('[customer-search] GET /k/v1/records.json failed', {
            app: app,
            query: params.query,
            fields: fields,
            error: e && (e.message || String(e)),
            code: e && e.code,
            errors: e && e.errors
          });
        }
        throw e;
      }
    }

    return all;
  }

  async function fetchRecordsCatchIQ10(app, query, fields) {
    try {
      return await fetchAllRecords(app, query, fields);
    } catch (e) {
      if (String(e && e.code) === 'GAIA_IQ10') {
        console.warn('[customer-search] query rejected (GAIA_IQ10) → zero hits', {
          app: app,
          query: query
        });
        return [];
      }
      throw e;
    }
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function getViewId() {
    var params = new URLSearchParams(location.search);
    return params.get('view') || '';
  }

  function getTodayYmd() {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, '0');
    var d = String(now.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  /**
   * 工事報告アプリのフォーム定義から DROP_DOWN の選択肢を取得（apps/dev の fields.json と常に整合）
   * ※一覧にいるユーザーは当該アプリのフォーム閲覧権限が必要
   */
  async function loadReportDropDownChoices(fieldCode) {
    try {
      var resp = await kintone.api(
        kintone.api.url('/k/v1/app/form/fields.json', true),
        'GET',
        { app: REPORT_APP_ID }
      );
      var prop = resp.properties && resp.properties[fieldCode];
      if (!prop || prop.type !== 'DROP_DOWN') {
        console.warn('[customer-search] DROP_DOWN でないまたは未取得:', fieldCode, prop && prop.type);
        return [];
      }
      var opts = prop.options || {};
      var rows = Object.keys(opts).map(function(k) {
        return { label: k, index: Number(opts[k].index) };
      });
      rows.sort(function(a, b) {
        if (a.index !== b.index) return a.index - b.index;
        return String(a.label).localeCompare(String(b.label), 'ja');
      });
      return rows.map(function(r) { return r.label; });
    } catch (e) {
      console.warn('[customer-search] 工事報告のフォーム取得に失敗（工事種別は手入力フォールバック）', e);
      return [];
    }
  }

  /** 見積一覧検索（289 pc-list.js）と同様: 未選択時はクエリに含めない */
  function customerSearchSelectHtml(selectId, choices, unsetLabel, savedRaw) {
    var normalized = normalizeText(savedRaw || '');
    var resolved = '';
    var i = 0;
    if (normalized) {
      for (i = 0; i < choices.length; i += 1) {
        if (choices[i] === normalized) {
          resolved = normalized;
          break;
        }
      }
    }
    var lines = [];
    lines.push('<select id="' + selectId + '" class="k-select">');
    lines.push(
      '<option value=""' + (resolved ? '' : ' selected') + '>' +
        escapeHtml(unsetLabel) +
      '</option>'
    );
    for (i = 0; i < choices.length; i += 1) {
      var opt = choices[i];
      var sel = resolved === opt ? ' selected' : '';
      lines.push(
        '<option value="' + escapeHtml(opt) + '"' + sel + '>' +
          escapeHtml(opt) +
        '</option>'
      );
    }
    lines.push('</select>');
    return lines.join('');
  }

  /** 値なし時は text+placeholder → フォーカスで date（289 と同じ） */
  function customerDetailDateInputMarkup(id, value, placeholder) {
    var v = String(value || '').trim();
    if (v) {
      return '<input type="date" id="' + id + '" class="k-date" value="' + escapeHtml(v) + '">';
    }
    return (
      '<input type="text" id="' + id + '" class="k-date k-date-toggle"' +
      ' autocomplete="off"' +
      ' placeholder="' + escapeHtml(placeholder) + '"' +
      ' value="">'
    );
  }

  function wireCustomerDateToggleInputs() {
    var defs = [
      { id: 'k-workDateFrom', ph: '工事日（開始）≥' },
      { id: 'k-workDateTo', ph: '工事日（終了）≤' },
      { id: 'k-warrantyDateFrom', ph: '保証期限（開始）≥' },
      { id: 'k-warrantyDateTo', ph: '保証期限（終了）≤' }
    ];
    defs.forEach(function(def) {
      var el = document.getElementById(def.id);
      if (!el) return;

      el.addEventListener('focus', function() {
        if (el.type === 'text') {
          el.type = 'date';
        }
      });

      el.addEventListener('blur', function() {
        if (el.type === 'date' && !String(el.value || '').trim()) {
          el.type = 'text';
          el.placeholder = def.ph;
        }
      });
    });
  }

  function buildWorkTypeFieldHtml(state, choices) {
    if (choices && choices.length) {
      return (
        '<div class="k-field">' +
          customerSearchSelectHtml('k-workType', choices, '工事種別（指定なし）', state.workType || '') +
        '</div>'
      );
    }
    return (
      '<div class="k-field">' +
        '<input type="text" id="k-workType" class="k-input" value="' +
        escapeHtml(state.workType || '') +
        '" placeholder="工事種別（手入力・一覧と一致させてください）">' +
      '</div>'
    );
  }

  async function searchMainIdsByBasic(mainState) {
    var nameOrKana = normalizeText(mainState.nameOrKana || '');
    var address = normalizeText(mainState.address || '');

    if (!nameOrKana && !address) return null;

    var andParts = [];

    if (nameOrKana) {
      var safe = escapeQueryValue(nameOrKana);
      andParts.push(
        '(' +
          MAIN_FIELDS.name + ' like "' + safe + '"' +
          ' or ' +
          MAIN_FIELDS.kana + ' like "' + safe + '"' +
        ')'
      );
    }

    if (address) {
      var safeAddr = escapeQueryValue(address);
      andParts.push(MAIN_FIELDS.address + ' like "' + safeAddr + '"');
    }

    var query = andParts.join(' and ');
    var records = await fetchRecordsCatchIQ10(MAIN_APP_ID, query, [MAIN_FIELDS.id]);

    return unique(records.map(function(r) {
      return r[MAIN_FIELDS.id] && r[MAIN_FIELDS.id].value !== undefined && r[MAIN_FIELDS.id].value !== null
        ? String(r[MAIN_FIELDS.id].value)
        : '';
    }));
  }

  async function searchMainIdsByBillingAddress(value) {
    var text = normalizeText(value || '');
    if (!text) return null;

    var query = MAIN_FIELDS.billingAddress + ' like "' + escapeQueryValue(text) + '"';
    var records = await fetchRecordsCatchIQ10(MAIN_APP_ID, query, [MAIN_FIELDS.id]);

    return unique(records.map(function(r) {
      return r[MAIN_FIELDS.id] && r[MAIN_FIELDS.id].value !== undefined && r[MAIN_FIELDS.id].value !== null
        ? String(r[MAIN_FIELDS.id].value)
        : '';
    }));
  }

  async function searchReportCustomerIds(detailState) {
    var parts = [];

    var siteAddress = normalizeText(detailState.siteAddress || '');
    var workDateFrom = detailState.workDateFrom || '';
    var workDateTo = detailState.workDateTo || '';
    var warrantyDateFrom = detailState.warrantyDateFrom || '';
    var warrantyDateTo = detailState.warrantyDateTo || '';
    var expiredOnly = !!detailState.warrantyExpiredOnly;
    var workType = normalizeText(detailState.workType || '');
    var builderName = normalizeText(detailState.builderName || '');
    var introducer = normalizeText(detailState.introducer || '');
    var continuation = normalizeText(detailState.continuation || '');

    if (siteAddress) {
      parts.push(REPORT_FIELDS.siteAddress + ' like "' + escapeQueryValue(siteAddress) + '"');
    }

    if (workDateFrom) {
      parts.push(REPORT_FIELDS.workDate + ' >= "' + escapeQueryValue(workDateFrom) + '"');
    }
    if (workDateTo) {
      parts.push(REPORT_FIELDS.workDate + ' <= "' + escapeQueryValue(workDateTo) + '"');
    }

    if (warrantyDateFrom) {
      parts.push(REPORT_FIELDS.warrantyDate + ' >= "' + escapeQueryValue(warrantyDateFrom) + '"');
    }
    if (warrantyDateTo) {
      parts.push(REPORT_FIELDS.warrantyDate + ' <= "' + escapeQueryValue(warrantyDateTo) + '"');
    }

    if (expiredOnly) {
      parts.push(
        '(' +
          REPORT_FIELDS.warrantyDate + ' < "' + getTodayYmd() + '"' +
          ' or ' + REPORT_FIELDS.warrantyDate + ' = ""' +
        ')'
      );
    }

    if (workType) {
      parts.push(REPORT_FIELDS.workType + ' in ("' + escapeQueryValue(workType) + '")');
    }

    if (builderName) {
      parts.push(REPORT_FIELDS.builderName + ' like "' + escapeQueryValue(builderName) + '"');
    }

    if (introducer) {
      parts.push(REPORT_FIELDS.introducer + ' like "' + escapeQueryValue(introducer) + '"');
    }

    if (continuation) {
      parts.push(REPORT_FIELDS.continuation + ' like "' + escapeQueryValue(continuation) + '"');
    }

    if (!parts.length) return null;

    var query = parts.join(' and ');
    var records = await fetchRecordsCatchIQ10(REPORT_APP_ID, query, [REPORT_FIELDS.customerId]);

    return unique(records.map(function(r) {
      return r[REPORT_FIELDS.customerId] && r[REPORT_FIELDS.customerId].value !== undefined && r[REPORT_FIELDS.customerId].value !== null
        ? String(r[REPORT_FIELDS.customerId].value)
        : '';
    }));
  }

  async function buildFinalCustomerIds(state) {
    var finalIds = null;

    var basicIds = await searchMainIdsByBasic(state);
    if (basicIds !== null) finalIds = basicIds;

    var billingIds = await searchMainIdsByBillingAddress(state.billingAddress);
    if (billingIds !== null) {
      finalIds = finalIds === null ? billingIds : intersectArrays(finalIds, billingIds);
    }

    var reportIds = await searchReportCustomerIds(state);
    if (reportIds !== null) {
      finalIds = finalIds === null ? reportIds : intersectArrays(finalIds, reportIds);
    }

    return finalIds;
  }

  function moveToListWithIds(ids) {
    var baseUrl = location.origin + location.pathname;
    var params = new URLSearchParams();
    var viewId = getViewId();

    if (viewId) params.set('view', viewId);

    if (ids && ids.length) {
      var inQuery = buildInQuery(MAIN_FIELDS.id, ids, true);
      params.set('query', '(' + inQuery + ') order by ' + MAIN_FIELDS.id + ' desc');
    } else if (ids && ids.length === 0) {
      params.set('query', '(' + MAIN_FIELDS.id + ' in (-1)) order by ' + MAIN_FIELDS.id + ' desc');
    }

    location.href = baseUrl + (params.toString() ? '?' + params.toString() : '');
  }

  function clearSearch() {
    saveState({});
    moveToListWithIds(null);
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;

    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
    #${UI_ID}{
      display:flex;
      flex-direction:column;
      gap:6px;
      margin:0 0 6px 0;
      padding:0;
      background:transparent;
      border:none;
      box-sizing:border-box;
      position:relative;
      z-index:9999;
      width:100%;
    }

    #${UI_ID} *{
      box-sizing:border-box;
    }

    #${UI_ID} .k-row{
      display:flex;
      align-items:center;
      gap:8px;
      flex-wrap:nowrap;
    }

    #${UI_ID} .k-row-main{
      margin:0;
      padding:0;
    }

    #${UI_ID} .k-field{
      display:flex;
      flex-direction:column;
      gap:0;
      min-width:0;
    }

    #${UI_ID} .k-main-name{
      flex:0 0 260px;
      width:260px;
      min-width:220px;
    }

    #${UI_ID} .k-main-address{
      flex:1 1 auto;
      min-width:260px;
      max-width:460px;
    }

    #${UI_ID} .k-input,
    #${UI_ID} .k-date,
    #${UI_ID} .k-select{
      width:100%;
      height:32px;
      padding:0 10px;
      border:1px solid #d0d7de;
      border-radius:4px;
      background:#fff;
      font-size:12px;
      outline:none;
    }

    #${UI_ID} .k-input:focus,
    #${UI_ID} .k-date:focus,
    #${UI_ID} .k-select:focus{
      border-color:#3498db;
      box-shadow:0 0 0 1px rgba(52,152,219,.18);
    }

    #${UI_ID} .k-actions{
      display:flex;
      align-items:center;
      gap:6px;
      flex:0 0 auto;
      margin-left:0;
    }

    #${UI_ID} .k-btn{
      height:32px;
      padding:0 12px;
      border:1px solid #d0d7de;
      border-radius:4px;
      background:#fff;
      cursor:pointer;
      font-size:12px;
      white-space:nowrap;
    }

    #${UI_ID} .k-btn-primary{
      background:#2f7cf6;
      border-color:#2f7cf6;
      color:#fff;
    }

    #${UI_ID} .k-detail-panel{
      display:none;
      grid-template-columns:repeat(4, minmax(160px, 1fr));
      gap:8px;
      margin-top:6px;
      padding:10px;
      background:#fff;
      border:1px solid #d0d7de;
      border-radius:6px;
      box-shadow:0 2px 6px rgba(0,0,0,.06);
      width:100%;
      position:relative;
      z-index:10000;
    }

    #${UI_ID} .k-detail-panel.is-open{
      display:grid;
    }

    #${UI_ID} .k-field-checkbox{
      display:flex;
      align-items:center;
      justify-content:flex-start;
      min-height:32px;
      padding:0 4px;
    }

    #${UI_ID} .k-checkbox-inline{
      display:flex;
      align-items:center;
      gap:6px;
      font-size:12px;
      color:#333;
      white-space:nowrap;
    }

    #${UI_ID} .k-checkbox-inline input{
      margin:0;
    }

    @media (max-width:1200px){
      #${UI_ID} .k-detail-panel{
        grid-template-columns:repeat(2, minmax(160px, 1fr));
      }
    }

    @media (max-width:800px){
      #${UI_ID} .k-row{
        flex-wrap:wrap;
      }

      #${UI_ID} .k-main-name,
      #${UI_ID} .k-main-address{
        flex:1 1 100%;
        width:100%;
        max-width:none;
      }

      #${UI_ID} .k-detail-panel{
        grid-template-columns:1fr;
      }
    }
  `;
    document.head.appendChild(style);
  }

  function createUI(state, workTypeChoices) {
    var wrap = document.createElement('div');
    wrap.id = UI_ID;

    wrap.innerHTML = `
      <div class="k-row k-row-main">
        <div class="k-main-name">
          <input
            type="text"
            id="k-nameOrKana"
            class="k-input"
            placeholder="顧客名またはフリガナ"
            value="${escapeHtml(state.nameOrKana || '')}"
          >
        </div>

        <div class="k-main-address">
          <input
            type="text"
            id="k-address"
            class="k-input"
            placeholder="住所"
            value="${escapeHtml(state.address || '')}"
          >
        </div>

        <div class="k-actions">
          <button type="button" id="k-toggle-detail" class="k-btn">条件</button>
          <button type="button" id="k-submit" class="k-btn k-btn-primary">検索</button>
          <button type="button" id="k-clear" class="k-btn">クリア</button>
        </div>
      </div>

      <div id="k-detail-panel" class="k-detail-panel ${state.detailOpen ? 'is-open' : ''}">
        <div class="k-field">
          <input type="text" id="k-billingAddress" class="k-input" value="${escapeHtml(state.billingAddress || '')}" placeholder="請求先住所（部分一致）">
        </div>

        <div class="k-field">
          <input type="text" id="k-siteAddress" class="k-input" value="${escapeHtml(state.siteAddress || '')}" placeholder="工事先住所（部分一致）">
        </div>

        <div class="k-field">
          ${customerDetailDateInputMarkup('k-workDateFrom', state.workDateFrom, '工事日（開始）≥')}
        </div>

        <div class="k-field">
          ${customerDetailDateInputMarkup('k-workDateTo', state.workDateTo, '工事日（終了）≤')}
        </div>

        <div class="k-field">
          ${customerDetailDateInputMarkup('k-warrantyDateFrom', state.warrantyDateFrom, '保証期限（開始）≥')}
        </div>

        <div class="k-field">
          ${customerDetailDateInputMarkup('k-warrantyDateTo', state.warrantyDateTo, '保証期限（終了）≤')}
        </div>

        ${buildWorkTypeFieldHtml(state, workTypeChoices)}

        <div class="k-field">
          <input type="text" id="k-builderName" class="k-input" value="${escapeHtml(state.builderName || '')}" placeholder="工務店名（部分一致）">
        </div>

        <div class="k-field">
          <input type="text" id="k-introducer" class="k-input" value="${escapeHtml(state.introducer || '')}" placeholder="紹介者（部分一致）">
        </div>

        <div class="k-field">
          <input type="text" id="k-continuation" class="k-input" value="${escapeHtml(state.continuation || '')}" placeholder="継続の有無">
        </div>

        <div class="k-field k-field-checkbox">
          <label class="k-checkbox-inline">
            <input type="checkbox" id="k-warrantyExpiredOnly" ${state.warrantyExpiredOnly ? 'checked' : ''}>
            <span>保証切れのみ</span>
          </label>
        </div>
      </div>
    `;

    return wrap;
  }

  function getFormState() {
    var panel = document.getElementById('k-detail-panel');
    return {
      detailOpen: panel.classList.contains('is-open'),
      nameOrKana: document.getElementById('k-nameOrKana').value,
      address: document.getElementById('k-address').value,
      billingAddress: document.getElementById('k-billingAddress').value,
      siteAddress: document.getElementById('k-siteAddress').value,
      workDateFrom: document.getElementById('k-workDateFrom').value,
      workDateTo: document.getElementById('k-workDateTo').value,
      warrantyDateFrom: document.getElementById('k-warrantyDateFrom').value,
      warrantyDateTo: document.getElementById('k-warrantyDateTo').value,
      workType: document.getElementById('k-workType').value,
      builderName: document.getElementById('k-builderName').value,
      introducer: document.getElementById('k-introducer').value,
      continuation: document.getElementById('k-continuation').value,
      warrantyExpiredOnly: document.getElementById('k-warrantyExpiredOnly').checked
    };
  }

  async function submitSearch() {
    var state = getFormState();
    state.detailOpen = false;

    var panelEl = document.getElementById('k-detail-panel');
    if (panelEl) panelEl.classList.remove('is-open');

    saveState(state);

    try {
      var ids = await buildFinalCustomerIds(state);
      moveToListWithIds(ids);
    } catch (e) {
      console.error('[customer-search] submitSearch failed', {
        app: MAIN_APP_ID,
        error: e && (e.message || String(e)),
        code: e && e.code,
        errors: e && e.errors
      });
      alert('検索中にエラーが発生しました。コンソールを確認してください。');
    }
  }

  function bindEvents() {
    var inputIds = [
      'k-nameOrKana',
      'k-address',
      'k-billingAddress',
      'k-siteAddress',
      'k-workDateFrom',
      'k-workDateTo',
      'k-warrantyDateFrom',
      'k-warrantyDateTo',
      'k-workType',
      'k-builderName',
      'k-introducer',
      'k-continuation'
    ];

    inputIds.forEach(function(id) {
      var el = document.getElementById(id);
      if (!el) return;

      el.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitSearch();
        }
      });

      ['input', 'change'].forEach(function(evName) {
        el.addEventListener(evName, function() {
          saveState(getFormState());
        });
      });
    });

    wireCustomerDateToggleInputs();

    var expiredEl = document.getElementById('k-warrantyExpiredOnly');
    expiredEl.addEventListener('change', function() {
      saveState(getFormState());
    });

    var toggleEl = document.getElementById('k-toggle-detail');
    var panelEl = document.getElementById('k-detail-panel');
    toggleEl.addEventListener('click', function() {
      panelEl.classList.toggle('is-open');
      var state = getFormState();
      state.detailOpen = panelEl.classList.contains('is-open');
      saveState(state);
    });

    document.getElementById('k-submit').addEventListener('click', submitSearch);
    document.getElementById('k-clear').addEventListener('click', clearSearch);
  }

  function createSearchUI() {
    var headerSpace = kintone.app.getHeaderMenuSpaceElement();
    if (!headerSpace || document.getElementById(UI_ID)) return;

    ensureStyle();

    loadReportDropDownChoices(REPORT_FIELDS.workType).then(function(choices) {
      if (document.getElementById(UI_ID)) return;

      var state = loadState();
      var ui = createUI(state, choices);
      headerSpace.appendChild(ui);

      headerSpace.style.position = 'relative';
      headerSpace.style.zIndex = '9999';
      headerSpace.style.overflow = 'visible';
      headerSpace.style.padding = '0';
      headerSpace.style.margin = '0';
      headerSpace.style.minHeight = 'auto';

      bindEvents();
    }).catch(function(e) {
      console.error('[customer-search] init failed', e);
    });
  }

  kintone.events.on('app.record.index.show', function(event) {
    createSearchUI();
    return event;
  });
})();
