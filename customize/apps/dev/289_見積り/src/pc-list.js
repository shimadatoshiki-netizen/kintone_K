(function() {
    'use strict';
  
    const STORAGE_KEY = 'estimate_advanced_search_v1';
    const UI_ID = 'estimate-advanced-search';
    const STYLE_ID = 'estimate-advanced-search-style';
  
    const APP_ID = kintone.app.getId();
  
    const FIELDS = {
      recordNo: 'レコード番号',
      estimateNo: '見積番号',
      customerName: '顧客名',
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

    /**
     * DROP_DOWN と同じ選択肢（apps/dev/289_見積り/fields.json と合わせる。アプリ側で項目を変えたらここも更新）
     */
    var DROPDOWN_CHOICES = {
      estimateStatus: ['見積中', '受注', '失注'],
      office: [
        '徳島支店',
        '松山支店',
        '岡山支店',
        '高松本社',
        '小豆島営業所',
        '新居浜営業所',
        '香川西営業所'
      ],
      taxMode: ['（税抜）', '（税込み）'],
      b2bB2c: ['NET', '直接']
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
          // GAIA_IQ10 は buildMatchedIds 側で「0件」扱いする（コンソールは warn のみ）
          if (String(e && e.code) !== 'GAIA_IQ10') {
            console.error('[estimate-search] GET /k/v1/records.json failed', {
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

    /** ドロップダウン検索: 一覧の選択肢で絞り込み（未選択はクエリに含めない） */
    function estimateSearchSelectHtml(selectId, choices, unsetLabel, savedRaw) {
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

    /** 値が無いときは text+placeholder → フォーカスで date に切替え（ブラウザの日付入力） */
    function estimateDetailDateInputMarkup(id, value, placeholder) {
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

    function wireEstimateDateToggleInputs() {
      var defs = [
        { id: 'k-estimateDateFrom', ph: '見積日（開始）≥' },
        { id: 'k-estimateDateTo', ph: '見積日（終了）≤' },
        { id: 'k-orderDateFrom', ph: '受注日（開始）≥' },
        { id: 'k-orderDateTo', ph: '受注日（終了）≤' },
        { id: 'k-period', ph: '工期（1日＝）' }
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
        parts.push(FIELDS.customerName + ' like "' + escapeQueryValue(customerName) + '"');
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
  
      /* ドロップダウン系は = も可だが、組織選択・グループ選択等は = 不可（GAIA_IQ03）のため単一値でも in を使う */
      if (estimateStatus) {
        parts.push(FIELDS.estimateStatus + ' in ("' + escapeQueryValue(estimateStatus) + '")');
      }
  
      if (office) {
        parts.push(FIELDS.office + ' in ("' + escapeQueryValue(office) + '")');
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
        parts.push(FIELDS.taxMode + ' in ("' + escapeQueryValue(taxMode) + '")');
      }
  
      if (b2bB2c) {
        parts.push(FIELDS.b2bB2c + ' in ("' + escapeQueryValue(b2bB2c) + '")');
      }
  
      if (!parts.length) return null;
  
      const query = parts.join(' and ');
  
      /** GAIA_IQ10: DROP_DOWN 等で「一覧に無い選択肢」を = した場合など、kintone はクエリ全体を無効として返す。0件ヒットとして扱う */
      let records;
      try {
        records = await fetchAllRecords(APP_ID, query, [FIELDS.recordNo]);
      } catch (e) {
        var errCode = e && e.code;
        if (String(errCode) === 'GAIA_IQ10') {
          console.warn('[estimate-search] query rejected (GAIA_IQ10) → show zero hits', {
            app: APP_ID,
            query: query
          });
          return [];
        }
        throw e;
      }
  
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
              placeholder="顧客名"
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
            ${estimateDetailDateInputMarkup('k-estimateDateFrom', state.estimateDateFrom, '見積日（開始）≥')}
          </div>
  
          <div class="k-field">
            ${estimateDetailDateInputMarkup('k-estimateDateTo', state.estimateDateTo, '見積日（終了）≤')}
          </div>
  
          <div class="k-field">
            ${estimateDetailDateInputMarkup('k-orderDateFrom', state.orderDateFrom, '受注日（開始）≥')}
          </div>
  
          <div class="k-field">
            ${estimateDetailDateInputMarkup('k-orderDateTo', state.orderDateTo, '受注日（終了）≤')}
          </div>
  
          <div class="k-field">
            ${estimateSearchSelectHtml('k-estimateStatus', DROPDOWN_CHOICES.estimateStatus, '見積ステータス（指定なし）', state.estimateStatus)}
          </div>
  
          <div class="k-field">
            ${estimateSearchSelectHtml('k-office', DROPDOWN_CHOICES.office, '営業所（指定なし）', state.office)}
          </div>
  
          <div class="k-field">
            <input type="text" id="k-person" class="k-input" value="${escapeHtml(state.person || '')}" placeholder="担当者">
          </div>
  
          <div class="k-field">
            <input type="text" id="k-salesUser" class="k-input" value="${escapeHtml(state.salesUser || '')}" placeholder="営業担当者ログイン名">
          </div>
  
          <div class="k-field">
            ${estimateDetailDateInputMarkup('k-period', state.period, '工期（1日＝）')}
          </div>
  
          <div class="k-field">
            ${estimateSearchSelectHtml('k-taxMode', DROPDOWN_CHOICES.taxMode, '税込み／税抜（指定なし）', state.taxMode)}
          </div>
  
          <div class="k-field">
            ${estimateSearchSelectHtml('k-b2bB2c', DROPDOWN_CHOICES.b2bB2c, 'NET／直接（指定なし）', state.b2bB2c)}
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
        console.error('[estimate-search] submitSearch failed', {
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
  
        ['input', 'change'].forEach(function(evName) {
          el.addEventListener(evName, function() {
            saveState(getFormState());
          });
        });
      });
  
      wireEstimateDateToggleInputs();
  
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