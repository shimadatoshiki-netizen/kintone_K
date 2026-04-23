(function() {
    'use strict';
  
    const STORAGE_KEY = 'estimate_advanced_search_v2';
    const UI_ID = 'estimate-advanced-search';
    const STYLE_ID = 'estimate-advanced-search-style';
  
    const APP_ID = kintone.app.getId();
  
    const FIELDS = {
      recordNo: 'レコード番号',
      estimateNo: '見積番号',
      customerName: '顧客名',
      siteName: '現場名',
      siteAddress: '現場場所',
      billingName: '請求先ご氏名',
      billingDisplay: '顧客名_御中',
      workId: '工事ID',
      customerId: '顧客ID',
      estimateDate: '見積日_入力用',
      orderDate: '受注日',
      estimateStatus: '見積ステータス',
      office: '営業所',
      person: '担当者',
      salesUser: '営業担当者',
      period: '工期',
      taxMode: '税込み_税抜_js',
      b2bB2c: 'BtoB_BtoC'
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
  
        const resp = await kintone.api(
          kintone.api.url('/k/v1/records.json', true),
          'GET',
          params
        );
  
        all.push.apply(all, resp.records || []);
  
        if (!resp.records || resp.records.length < 500) break;
        offset += 500;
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
  
    async function buildMatchedIds(state) {
      const parts = [];
  
      const customerName = normalizeText(state.customerName || '');
      const siteAddress = normalizeText(state.siteAddress || '');
      const billingName = normalizeText(state.billingName || '');
      const estimateNo = normalizeText(state.estimateNo || '');
      const workId = normalizeText(state.workId || '');
      const customerId = normalizeText(state.customerId || '');
      const estimateDateFrom = state.estimateDateFrom || '';
      const estimateDateTo = state.estimateDateTo || '';
      const orderDateFrom = state.orderDateFrom || '';
      const orderDateTo = state.orderDateTo || '';
      const estimateStatus = normalizeText(state.estimateStatus || '');
      const office = normalizeText(state.office || '');
      const person = normalizeText(state.person || '');
      const salesUser = normalizeText(state.salesUser || '');
      const period = state.period || '';
      const taxMode = normalizeText(state.taxMode || '');
      const b2bB2c = normalizeText(state.b2bB2c || '');
  
      if (customerName) {
        const safe = escapeQueryValue(customerName);
        parts.push(
          '(' +
            FIELDS.customerName + ' like "' + safe + '"' +
            ' or ' +
            FIELDS.siteName + ' like "' + safe + '"' +
          ')'
        );
      }
  
      if (siteAddress) {
        parts.push(FIELDS.siteAddress + ' like "' + escapeQueryValue(siteAddress) + '"');
      }
  
      if (billingName) {
        parts.push(
          '(' +
            FIELDS.billingName + ' like "' + escapeQueryValue(billingName) + '"' +
            ' or ' +
            FIELDS.billingDisplay + ' like "' + escapeQueryValue(billingName) + '"' +
          ')'
        );
      }
  
      if (estimateNo) {
        if (/^\d+$/.test(estimateNo)) {
          parts.push(
            '(' +
              FIELDS.recordNo + ' = ' + Number(estimateNo) +
              ' or ' +
              FIELDS.estimateNo + ' = ' + Number(estimateNo) +
            ')'
          );
        } else {
          alert('見積り番号は数字で入力してください。');
          return '__ERROR__';
        }
      }
  
      if (workId) {
        if (/^\d+$/.test(workId)) {
          parts.push(FIELDS.workId + ' = ' + Number(workId));
        } else {
          alert('工事IDは数字で入力してください。');
          return '__ERROR__';
        }
      }
  
      if (customerId) {
        if (/^\d+$/.test(customerId)) {
          parts.push(FIELDS.customerId + ' = "' + escapeQueryValue(customerId) + '"');
        } else {
          alert('顧客IDは数字で入力してください。');
          return '__ERROR__';
        }
      }
  
      if (estimateDateFrom) {
        parts.push(FIELDS.estimateDate + ' >= "' + escapeQueryValue(estimateDateFrom) + '"');
      }
      if (estimateDateTo) {
        parts.push(FIELDS.estimateDate + ' <= "' + escapeQueryValue(estimateDateTo) + '"');
      }
  
      if (orderDateFrom) {
        parts.push(FIELDS.orderDate + ' >= "' + escapeQueryValue(orderDateFrom) + '"');
      }
      if (orderDateTo) {
        parts.push(FIELDS.orderDate + ' <= "' + escapeQueryValue(orderDateTo) + '"');
      }
  
      if (estimateStatus) {
        parts.push(FIELDS.estimateStatus + ' = "' + escapeQueryValue(estimateStatus) + '"');
      }
  
      if (office) {
        parts.push(FIELDS.office + ' = "' + escapeQueryValue(office) + '"');
      }
  
      if (person) {
        parts.push(FIELDS.person + ' like "' + escapeQueryValue(person) + '"');
      }
  
      if (salesUser) {
        parts.push(FIELDS.salesUser + ' in ("' + escapeQueryValue(salesUser) + '")');
      }
  
      if (period) {
        parts.push(FIELDS.period + ' = "' + escapeQueryValue(period) + '"');
      }
  
      if (taxMode) {
        parts.push(FIELDS.taxMode + ' = "' + escapeQueryValue(taxMode) + '"');
      }
  
      if (b2bB2c) {
        parts.push(FIELDS.b2bB2c + ' = "' + escapeQueryValue(b2bB2c) + '"');
      }
  
      if (!parts.length) return null;
  
      const query = parts.join(' and ');
      const records = await fetchAllRecords(APP_ID, query, [FIELDS.recordNo]);
  
      return unique(records.map(function(r) {
        return r[FIELDS.recordNo] && r[FIELDS.recordNo].value !== undefined && r[FIELDS.recordNo].value !== null
          ? String(r[FIELDS.recordNo].value)
          : '';
      }));
    }
  
    function moveToListWithIds(ids) {
      const baseUrl = location.origin + location.pathname;
      const params = new URLSearchParams();
      const viewId = getViewId();
  
      if (viewId) params.set('view', viewId);
  
      if (ids && ids.length) {
        const inQuery = buildInQuery(FIELDS.recordNo, ids, true);
        params.set('query', '(' + inQuery + ') order by ' + FIELDS.recordNo + ' desc');
      } else if (ids && ids.length === 0) {
        params.set('query', '(' + FIELDS.recordNo + ' in (-1)) order by ' + FIELDS.recordNo + ' desc');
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
  
        #${UI_ID} .k-main-customer{
          flex:0 0 260px;
          width:260px;
          min-width:220px;
        }
  
        #${UI_ID} .k-main-site{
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
  
        @media (max-width:1200px){
          #${UI_ID} .k-detail-panel{
            grid-template-columns:repeat(2, minmax(160px, 1fr));
          }
        }
  
        @media (max-width:800px){
          #${UI_ID} .k-row{
            flex-wrap:wrap;
          }
  
          #${UI_ID} .k-main-customer,
          #${UI_ID} .k-main-site{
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
          <div class="k-main-customer">
            <input
              type="text"
              id="k-customerName"
              class="k-input"
              placeholder="顧客名または現場名"
              value="${escapeHtml(state.customerName || '')}"
            >
          </div>
  
          <div class="k-main-site">
            <input
              type="text"
              id="k-siteAddress"
              class="k-input"
              placeholder="現場場所"
              value="${escapeHtml(state.siteAddress || '')}"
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
            <input type="text" id="k-billingName" class="k-input" value="${escapeHtml(state.billingName || '')}" placeholder="請求先ご氏名">
          </div>
  
          <div class="k-field">
            <input type="text" id="k-estimateNo" class="k-input" value="${escapeHtml(state.estimateNo || '')}" placeholder="見積り番号">
          </div>
  
          <div class="k-field">
            <input type="text" id="k-workId" class="k-input" value="${escapeHtml(state.workId || '')}" placeholder="工事ID">
          </div>
  
          <div class="k-field">
            <input type="text" id="k-customerId" class="k-input" value="${escapeHtml(state.customerId || '')}" placeholder="顧客ID">
          </div>
  
          <div class="k-field">
            <input type="date" id="k-estimateDateFrom" class="k-date" value="${escapeHtml(state.estimateDateFrom || '')}">
          </div>
  
          <div class="k-field">
            <input type="date" id="k-estimateDateTo" class="k-date" value="${escapeHtml(state.estimateDateTo || '')}">
          </div>
  
          <div class="k-field">
            <input type="date" id="k-orderDateFrom" class="k-date" value="${escapeHtml(state.orderDateFrom || '')}">
          </div>
  
          <div class="k-field">
            <input type="date" id="k-orderDateTo" class="k-date" value="${escapeHtml(state.orderDateTo || '')}">
          </div>
  
          <div class="k-field">
            <input type="text" id="k-estimateStatus" class="k-input" value="${escapeHtml(state.estimateStatus || '')}" placeholder="見積ステータス">
          </div>
  
          <div class="k-field">
            <input type="text" id="k-office" class="k-input" value="${escapeHtml(state.office || '')}" placeholder="営業所">
          </div>
  
          <div class="k-field">
            <input type="text" id="k-person" class="k-input" value="${escapeHtml(state.person || '')}" placeholder="担当者">
          </div>
  
          <div class="k-field">
            <input type="text" id="k-salesUser" class="k-input" value="${escapeHtml(state.salesUser || '')}" placeholder="営業担当者ログイン名">
          </div>
  
          <div class="k-field">
            <input type="date" id="k-period" class="k-date" value="${escapeHtml(state.period || '')}">
          </div>
  
          <div class="k-field">
            <input type="text" id="k-taxMode" class="k-input" value="${escapeHtml(state.taxMode || '')}" placeholder="税込み/税抜">
          </div>
  
          <div class="k-field">
            <input type="text" id="k-b2bB2c" class="k-input" value="${escapeHtml(state.b2bB2c || '')}" placeholder="NET/直接">
          </div>
        </div>
      `;
  
      return wrap;
    }
  
    function getFormState() {
      const panel = document.getElementById('k-detail-panel');
      return {
        detailOpen: panel.classList.contains('is-open'),
        customerName: document.getElementById('k-customerName').value,
        siteAddress: document.getElementById('k-siteAddress').value,
        billingName: document.getElementById('k-billingName').value,
        estimateNo: document.getElementById('k-estimateNo').value,
        workId: document.getElementById('k-workId').value,
        customerId: document.getElementById('k-customerId').value,
        estimateDateFrom: document.getElementById('k-estimateDateFrom').value,
        estimateDateTo: document.getElementById('k-estimateDateTo').value,
        orderDateFrom: document.getElementById('k-orderDateFrom').value,
        orderDateTo: document.getElementById('k-orderDateTo').value,
        estimateStatus: document.getElementById('k-estimateStatus').value,
        office: document.getElementById('k-office').value,
        person: document.getElementById('k-person').value,
        salesUser: document.getElementById('k-salesUser').value,
        period: document.getElementById('k-period').value,
        taxMode: document.getElementById('k-taxMode').value,
        b2bB2c: document.getElementById('k-b2bB2c').value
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
        if (ids === '__ERROR__') return;
        moveToListWithIds(ids);
      } catch (e) {
        console.error(e);
        alert('検索中にエラーが発生しました。コンソールを確認してください。');
      }
    }
  
    function bindEvents() {
      const inputIds = [
        'k-customerName',
        'k-siteAddress',
        'k-billingName',
        'k-estimateNo',
        'k-workId',
        'k-customerId',
        'k-estimateDateFrom',
        'k-estimateDateTo',
        'k-orderDateFrom',
        'k-orderDateTo',
        'k-estimateStatus',
        'k-office',
        'k-person',
        'k-salesUser',
        'k-period',
        'k-taxMode',
        'k-b2bB2c'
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