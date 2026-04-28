(function() {
  'use strict';

  const STORAGE_KEY = 'workreport_advanced_search_v1';
  const UI_ID = 'workreport-advanced-search';
  const STYLE_ID = 'workreport-advanced-search-style';

  const APP_ID = kintone.app.getId();

  const FIELDS = {
    id: '工事ID',
    customerName: '顧客名',
    furigana: 'フリガナ',
    customerAddress: '顧客住所',
    siteAddress: '現場場所',
    billingAddress: '文字列__複数行__0',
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

  function chunkArray(arr, size) {
    const result = [];
    for (let i = 0; i < arr.length; i += size) {
      result.push(arr.slice(i, i + size));
    }
    return result;
  }

  function buildInQuery(fieldCode, values, numberLike) {
    if (!values.length) return '__NO_MATCH__';
    const chunks = chunkArray(values, 100);
    return chunks.map(function(chunk) {
      const body = chunk.map(function(v) {
        return numberLike ? String(Number(v)) : '"' + escapeQueryValue(v) + '"';
      }).join(', ');
      return fieldCode + ' in (' + body + ')';
    }).join(' or ');
  }

  async function fetchAllRecords(app, query, fields) {
    const all = [];
    let offset = 0;

    while (true) {
      const params = {
        app: app,
        query: (query ? query + ' ' : '') + 'limit 500 offset ' + offset
      };
      if (fields && fields.length) params.fields = fields;

      try {
        const resp = await kintone.api(
          kintone.api.url('/k/v1/records.json', true),
          'GET',
          params
        );

        all.push.apply(all, resp.records || []);

        if (!resp.records || resp.records.length < 500) break;
        offset += 500;
      } catch (e) {
        if (String(e && e.code) !== 'GAIA_IQ10') {
          console.error('[workreport-search] GET /k/v1/records.json failed', {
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

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function getViewId() {
    const params = new URLSearchParams(location.search);
    return params.get('view') || '';
  }

  function getTodayYmd() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  async function buildMatchedIds(state) {
    const parts = [];

    const nameOrKana = normalizeText(state.nameOrKana || '');
    const address = normalizeText(state.address || '');
    const billingAddress = normalizeText(state.billingAddress || '');
    const siteAddress = normalizeText(state.siteAddress || '');
    const workDateFrom = state.workDateFrom || '';
    const workDateTo = state.workDateTo || '';
    const warrantyDateFrom = state.warrantyDateFrom || '';
    const warrantyDateTo = state.warrantyDateTo || '';
    const workType = normalizeText(state.workType || '');
    const builderName = normalizeText(state.builderName || '');
    const introducer = normalizeText(state.introducer || '');
    const continuation = normalizeText(state.continuation || '');
    const expiredOnly = !!state.warrantyExpiredOnly;

    if (nameOrKana) {
      const safe = escapeQueryValue(nameOrKana);
      parts.push(
        '(' +
          FIELDS.customerName + ' like "' + safe + '"' +
          ' or ' +
          FIELDS.furigana + ' like "' + safe + '"' +
        ')'
      );
    }

    if (address) {
      const safe = escapeQueryValue(address);
      parts.push(
        '(' +
          FIELDS.customerAddress + ' like "' + safe + '"' +
          ' or ' +
          FIELDS.siteAddress + ' like "' + safe + '"' +
        ')'
      );
    }

    if (billingAddress) {
      parts.push(FIELDS.billingAddress + ' like "' + escapeQueryValue(billingAddress) + '"');
    }

    if (siteAddress) {
      parts.push(FIELDS.siteAddress + ' like "' + escapeQueryValue(siteAddress) + '"');
    }

    if (workDateFrom) {
      parts.push(FIELDS.workDate + ' >= "' + escapeQueryValue(workDateFrom) + '"');
    }
    if (workDateTo) {
      parts.push(FIELDS.workDate + ' <= "' + escapeQueryValue(workDateTo) + '"');
    }

    if (warrantyDateFrom) {
      parts.push(FIELDS.warrantyDate + ' >= "' + escapeQueryValue(warrantyDateFrom) + '"');
    }
    if (warrantyDateTo) {
      parts.push(FIELDS.warrantyDate + ' <= "' + escapeQueryValue(warrantyDateTo) + '"');
    }

    if (expiredOnly) {
      parts.push(
        '(' +
          FIELDS.warrantyDate + ' < "' + getTodayYmd() + '"' +
          ' or ' + FIELDS.warrantyDate + ' = ""' +
        ')'
      );
    }

    /* 工事種別は DROP_DOWN だが単一選択でも in が安全（一覧外や GAIA_IQ03 を避ける） */
    if (workType) {
      parts.push(FIELDS.workType + ' in ("' + escapeQueryValue(workType) + '")');
    }

    if (builderName) {
      parts.push(FIELDS.builderName + ' like "' + escapeQueryValue(builderName) + '"');
    }

    if (introducer) {
      parts.push(FIELDS.introducer + ' like "' + escapeQueryValue(introducer) + '"');
    }

    if (continuation) {
      parts.push(FIELDS.continuation + ' like "' + escapeQueryValue(continuation) + '"');
    }

    if (!parts.length) return null;

    const query = parts.join(' and ');
    let records;
    try {
      records = await fetchAllRecords(APP_ID, query, [FIELDS.id]);
    } catch (e) {
      if (String(e && e.code) === 'GAIA_IQ10') {
        console.warn('[workreport-search] query rejected (GAIA_IQ10) → show zero hits', {
          app: APP_ID,
          query: query
        });
        return [];
      }
      throw e;
    }

    return unique(records.map(function(r) {
      return r[FIELDS.id] && r[FIELDS.id].value !== undefined && r[FIELDS.id].value !== null
        ? String(r[FIELDS.id].value)
        : '';
    }));
  }

  function moveToListWithIds(ids) {
    const baseUrl = location.origin + location.pathname;
    const params = new URLSearchParams();
    const viewId = getViewId();

    if (viewId) params.set('view', viewId);

    if (ids && ids.length) {
      const inQuery = buildInQuery(FIELDS.id, ids, true);
      params.set('query', '(' + inQuery + ') order by ' + FIELDS.id + ' desc');
    } else if (ids && ids.length === 0) {
      params.set('query', '(' + FIELDS.id + ' in (-1)) order by ' + FIELDS.id + ' desc');
    }

    location.href = baseUrl + (params.toString() ? '?' + params.toString() : '');
  }

  function clearSearch() {
    saveState({});
    moveToListWithIds(null);
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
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
      #${UI_ID} .k-date{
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
      #${UI_ID} .k-date:focus{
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

  function createUI() {
    const state = loadState();
    const wrap = document.createElement('div');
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
          <input type="date" id="k-workDateFrom" class="k-date" value="${escapeHtml(state.workDateFrom || '')}">
        </div>

        <div class="k-field">
          <input type="date" id="k-workDateTo" class="k-date" value="${escapeHtml(state.workDateTo || '')}">
        </div>

        <div class="k-field">
          <input type="date" id="k-warrantyDateFrom" class="k-date" value="${escapeHtml(state.warrantyDateFrom || '')}">
        </div>

        <div class="k-field">
          <input type="date" id="k-warrantyDateTo" class="k-date" value="${escapeHtml(state.warrantyDateTo || '')}">
        </div>

        <div class="k-field">
          <input type="text" id="k-workType" class="k-input" value="${escapeHtml(state.workType || '')}" placeholder="施工内容（部分一致）">
        </div>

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
    const panel = document.getElementById('k-detail-panel');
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
    const state = getFormState();
    state.detailOpen = false;

    const panelEl = document.getElementById('k-detail-panel');
    if (panelEl) panelEl.classList.remove('is-open');

    saveState(state);

    try {
      const ids = await buildMatchedIds(state);
      moveToListWithIds(ids);
    } catch (e) {
      console.error('[workreport-search] submitSearch failed', {
        app: APP_ID,
        error: e && (e.message || String(e)),
        code: e && e.code,
        errors: e && e.errors
      });
      alert('検索中にエラーが発生しました。コンソールを確認してください。');
    }
  }

  function bindEvents() {
    const inputIds = [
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
      const el = document.getElementById(id);
      if (!el) return;

      el.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitSearch();
        }
      });

      const eventName = (el.type === 'date') ? 'change' : 'input';
      el.addEventListener(eventName, function() {
        saveState(getFormState());
      });
    });

    const expiredEl = document.getElementById('k-warrantyExpiredOnly');
    expiredEl.addEventListener('change', function() {
      saveState(getFormState());
    });

    const toggleEl = document.getElementById('k-toggle-detail');
    const panelEl = document.getElementById('k-detail-panel');
    toggleEl.addEventListener('click', function() {
      panelEl.classList.toggle('is-open');
      const state = getFormState();
      state.detailOpen = panelEl.classList.contains('is-open');
      saveState(state);
    });

    document.getElementById('k-submit').addEventListener('click', submitSearch);
    document.getElementById('k-clear').addEventListener('click', clearSearch);
  }

  function createSearchUI() {
    const headerSpace = kintone.app.getHeaderMenuSpaceElement();
    if (!headerSpace || document.getElementById(UI_ID)) return;

    ensureStyle();

    const ui = createUI();
    headerSpace.appendChild(ui);

    headerSpace.style.position = 'relative';
    headerSpace.style.zIndex = '9999';
    headerSpace.style.overflow = 'visible';
    headerSpace.style.padding = '0';
    headerSpace.style.margin = '0';
    headerSpace.style.minHeight = 'auto';

    bindEvents();
  }

  kintone.events.on('app.record.index.show', function(event) {
    createSearchUI();
    return event;
  });
})();