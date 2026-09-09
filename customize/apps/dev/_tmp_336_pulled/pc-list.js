(function() {
  'use strict';

  const STORAGE_KEY = 'karte_keyword_condition_search_v4';
  const UI_ID = 'karte-keyword-condition-search';
  const STYLE_ID = 'karte-keyword-condition-search-style';

  const MAIN_APP_ID = kintone.app.getId();
  const RELATED_APP_ID = 294;

  const CONDITION_OPTIONS = [
    { label: 'カルテ番号', key: 'カルテ番号', source: 'main', code: '$id', valueType: 'number', match: 'eq', enabled: true },
    { label: '更新者', key: '更新者', source: 'main', code: '更新者表示名', valueType: 'text', match: 'like', enabled: true },
    { label: '作成者', key: '作成者', source: 'main', code: '作成者表示名', valueType: 'text', match: 'like', enabled: true },
    { label: '工事ID', key: '工事ID', source: 'main', code: '工事ID', valueType: 'number', match: 'eq', enabled: true },
    { label: '顧客ID', key: '顧客ID', source: 'main', code: '顧客ID', valueType: 'number', match: 'eq', enabled: true },
    { label: '電話番号', key: '電話番号', source: 'main', code: '電話番号', valueType: 'text', match: 'like', enabled: true },
    { label: '備考欄', key: '備考欄', source: 'main', code: '備考欄', valueType: 'text', match: 'like', enabled: true },

    { label: '工事名', key: '工事名', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: '工事名', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'text', match: 'like', enabled: true },
    { label: '請求先（電話番号）', key: '請求先（電話番号）', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: '電話番号', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'text', match: 'like', enabled: true },
    { label: '請求先（氏名）', key: '請求先（氏名）', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: '請求先ご氏名', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'text', match: 'like', enabled: true },
    { label: '請求先（住所）', key: '請求先（住所）', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: '文字列__複数行__0', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'text', match: 'like', enabled: true },
    { label: '工事先（顧客名）', key: '工事先（顧客名）', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: '顧客名', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'text', match: 'like', enabled: true },
    { label: '工事先（顧客名カナ）', key: '工事先（顧客名カナ）', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: 'フリガナ', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'text', match: 'like', enabled: true },
    { label: '工事先（電話番号）', key: '工事先（電話番号）', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: '電話番号', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'text', match: 'like', enabled: true },
    { label: '工事先（現場住所）', key: '工事先（現場住所）', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: '現場場所', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'text', match: 'like', enabled: true },
    { label: '受注情報（工事完了日）', key: '受注情報（工事完了日）', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: '工事終了日_js', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'date', enabled: true },
    { label: '支払い条件（締日）', key: '支払い条件（締日）', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: '請求締日', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'dropDown', enabled: true },
    { label: '支払い条件（着日）', key: '支払い条件（着日）', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: '着日', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'dateSingle', enabled: true },
    { label: '支払い条件（支払日）', key: '支払い条件（支払日）', source: 'related', relatedApp: RELATED_APP_ID, relatedCode: '支払日', joinMainCode: '工事ID', joinRelatedCode: '工事ID', valueType: 'dropDown', enabled: true },

    { label: 'コミッション未払い（入金済み）', key: 'コミッション未払い（入金済み）', source: 'rule', enabled: false },
    { label: 'コミッション支払い済', key: 'コミッション支払い済', source: 'rule', enabled: false },
    { label: '紹介料未払い（入金済み）', key: '紹介料未払い（入金済み）', source: 'rule', enabled: false },
    { label: '紹介料支払い済み', key: '紹介料支払い済み', source: 'rule', enabled: false },
    { label: '未入金', key: '未入金', source: 'rule', enabled: false }
  ];

  const FREEWORD_MAIN_FIELDS = [
    '$id',
    'カルテ番号',
    '更新者表示名',
    '作成者表示名',
    '工事ID',
    '顧客ID',
    '顧客名',
    'フリガナ',
    '郵便番号',
    '住所',
    '電話番号',
    '備考欄'
  ];

  const FREEWORD_MAIN_NUMBER_FIELDS = [
    '$id',
    'カルテ番号',
    '工事ID',
    '顧客ID'
  ];

  const FREEWORD_RELATED_FIELDS = [
    '工事名',
    '請求先ご氏名',
    '建設業者担当者',
    '受注者氏名',
    '顧客名',
    'フリガナ',
    '電話番号',
    '文字列__複数行__0',
    '現場場所',
    'その他の場合入力'
  ];

  function escapeQueryValue(value) {
    return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function normalizeText(value) {
    return String(value || '').replace(/\u3000/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function splitKeywords(text) {
    return normalizeText(text).split(' ').filter(Boolean);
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

  function getViewId() {
    const params = new URLSearchParams(location.search);
    return params.get('view') || '';
  }

  function getOptionByKey(key) {
    return CONDITION_OPTIONS.find(function(opt) {
      return opt.key === key;
    }) || null;
  }

  function getEnabledLabel(opt) {
    return opt.enabled ? opt.label : (opt.label + '（要定義）');
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function unique(values) {
    return Array.from(new Set((values || []).filter(function(v) {
      return v !== '' && v !== null && v !== undefined;
    })));
  }

  function intersectArrays(a, b) {
    const bSet = new Set(b);
    return a.filter(function(v) {
      return bSet.has(v);
    });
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
          console.error('[karte-search] GET /k/v1/records.json failed', {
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

  /** ユーザー入力由来のクエリで GAIA_IQ10（無効クエリ）のときは 0 件扱い */
  async function fetchRecordsCatchIQ10(app, query, fields) {
    try {
      return await fetchAllRecords(app, query, fields);
    } catch (e) {
      if (String(e && e.code) === 'GAIA_IQ10') {
        console.warn('[karte-search] query rejected (GAIA_IQ10) → zero hits', {
          app: app,
          query: query
        });
        return [];
      }
      throw e;
    }
  }

  function createConditionOptionsHtml(selectedKey) {
    return ['<option value="">選択してください</option>']
      .concat(CONDITION_OPTIONS.map(function(opt) {
        const selected = opt.key === selectedKey ? ' selected' : '';
        return '<option value="' + escapeHtml(opt.key) + '"' + selected + '>' +
          escapeHtml(getEnabledLabel(opt)) +
          '</option>';
      }))
      .join('');
  }

  async function searchMainIdsByWord(word) {
    const escaped = escapeQueryValue(word);
    const isNumber = /^\d+$/.test(word);

    const orParts = FREEWORD_MAIN_FIELDS.map(function(code) {
      if (FREEWORD_MAIN_NUMBER_FIELDS.includes(code)) {
        return isNumber ? (code + ' = ' + Number(word)) : null;
      }
      return code + ' like "' + escaped + '"';
    }).filter(Boolean);

    if (!orParts.length) return [];

    const records = await fetchRecordsCatchIQ10(
      MAIN_APP_ID,
      '(' + orParts.join(' or ') + ')',
      ['$id']
    );

    return unique(records.map(function(r) {
      return r.$id && r.$id.value ? String(r.$id.value) : '';
    }));
  }

  async function searchRelatedJoinValuesByWord(word) {
    const escaped = escapeQueryValue(word);
    const orParts = FREEWORD_RELATED_FIELDS.map(function(code) {
      return code + ' like "' + escaped + '"';
    });

    if (!orParts.length) return [];

    const records = await fetchRecordsCatchIQ10(
      RELATED_APP_ID,
      '(' + orParts.join(' or ') + ')',
      ['工事ID']
    );

    return unique(records.map(function(r) {
      return r['工事ID'] && r['工事ID'].value !== undefined && r['工事ID'].value !== null
        ? String(r['工事ID'].value)
        : '';
    }));
  }

  async function getMainIdsByJoinValues(joinValues, joinMainCode) {
    const ids = unique(joinValues);
    if (!ids.length) return [];

    const numberLike = ids.every(function(v) {
      return /^\d+$/.test(v);
    });

    const inQuery = buildInQuery(joinMainCode, ids, numberLike);
    if (inQuery === '__NO_MATCH__') return [];

    const records = await fetchRecordsCatchIQ10(
      MAIN_APP_ID,
      '(' + inQuery + ')',
      ['$id']
    );

    return unique(records.map(function(r) {
      return r.$id && r.$id.value ? String(r.$id.value) : '';
    }));
  }

  async function searchMainIdsByFreeword(text) {
    const words = splitKeywords(text);
    if (!words.length) return null;

    let currentIds = null;

    for (const word of words) {
      const [mainResult, relatedResult] = await Promise.allSettled([
        searchMainIdsByWord(word),
        searchRelatedJoinValuesByWord(word)
      ]);

      if (mainResult.status !== 'fulfilled') {
        throw mainResult.reason;
      }

      const mainIds = mainResult.value || [];
      let relatedMainIds = [];

      if (relatedResult.status === 'fulfilled') {
        try {
          relatedMainIds = await getMainIdsByJoinValues(relatedResult.value || [], '工事ID');
        } catch (e) {
          console.warn('[karte-search] related join lookup failed:', e);
        }
      } else {
        console.warn('[karte-search] related app search failed:', relatedResult.reason);
      }

      const merged = unique(mainIds.concat(relatedMainIds));

      if (!merged.length) {
        return [];
      }

      if (currentIds === null) {
        currentIds = merged;
      } else {
        currentIds = intersectArrays(currentIds, merged);
      }

      if (!currentIds.length) {
        return [];
      }
    }

    return currentIds || [];
  }

  async function buildRelatedMainIds(option, value, dateFrom, dateTo) {
    if (!option || option.source !== 'related') return [];

    let relatedQuery = '';

    if (option.valueType === 'date') {
      const parts = [];
      if (dateFrom) parts.push(option.relatedCode + ' >= "' + escapeQueryValue(dateFrom) + '"');
      if (dateTo) parts.push(option.relatedCode + ' <= "' + escapeQueryValue(dateTo) + '"');
      relatedQuery = parts.join(' and ');
    } else if (option.valueType === 'dropDown') {
      const v = normalizeText(value || '');
      if (!v) return [];
      relatedQuery = option.relatedCode + ' = "' + escapeQueryValue(v) + '"';
    } else if (option.valueType === 'dateSingle') {
      const v = normalizeText(value || '');
      if (!v) return [];
      relatedQuery = option.relatedCode + ' = "' + escapeQueryValue(v) + '"';
    } else if (option.match === 'eq') {
      const v = normalizeText(value || '');
      if (!v) return [];
      relatedQuery = option.relatedCode + ' = "' + escapeQueryValue(v) + '"';
    } else {
      const v = normalizeText(value || '');
      if (!v) return [];
      relatedQuery = option.relatedCode + ' like "' + escapeQueryValue(v) + '"';
    }

    if (!relatedQuery) return [];

    const relatedRecords = await fetchRecordsCatchIQ10(
      option.relatedApp,
      relatedQuery,
      [option.joinRelatedCode]
    );

    const joinValues = unique(relatedRecords.map(function(r) {
      const v = r[option.joinRelatedCode];
      return v && v.value !== undefined && v.value !== null && v.value !== '' ? String(v.value) : '';
    }));

    return getMainIdsByJoinValues(joinValues, option.joinMainCode);
  }

  async function buildMainIdsFromCondition(state) {
    if (!state.conditionKey) return null;

    const option = getOptionByKey(state.conditionKey);
    if (!option) return null;

    if (!option.enabled) {
      alert('この条件はまだ業務ルール定義待ちです。');
      return '__ERROR__';
    }

    if (option.source === 'main') {
      const value = normalizeText(state.conditionValue || '');
      let query = '';

      if (option.valueType === 'number') {
        if (!/^\d+$/.test(value || '')) {
          alert('数値項目には数字を入力してください。');
          return '__ERROR__';
        }
        if (option.code === '$id') {
          query = '$id = ' + Number(value);
        } else {
          query = option.code + ' = ' + Number(value);
        }
      } else if (option.match === 'eq') {
        query = option.code + ' = "' + escapeQueryValue(value) + '"';
      } else {
        query = option.code + ' like "' + escapeQueryValue(value) + '"';
      }

      if (!query) return null;

      const records = await fetchRecordsCatchIQ10(MAIN_APP_ID, query, ['$id']);
      return unique(records.map(function(r) {
        return r.$id && r.$id.value ? String(r.$id.value) : '';
      }));
    }

    if (option.source === 'related') {
      try {
        return await buildRelatedMainIds(
          option,
          normalizeText(state.conditionValue || ''),
          state.conditionDateFrom || '',
          state.conditionDateTo || ''
        );
      } catch (e) {
        console.warn('[karte-search] related condition search failed; treated as no match', {
          relatedApp: option.relatedApp,
          relatedCode: option.relatedCode,
          error: e && (e.message || String(e))
        });
        return [];
      }
    }

    return null;
  }

  async function buildFinalMainIds(state) {
    let freewordIds = null;
    if (normalizeText(state.keyword || '')) {
      freewordIds = await searchMainIdsByFreeword(state.keyword || '');
    }

    const conditionIds = await buildMainIdsFromCondition(state);
    if (conditionIds === '__ERROR__') return '__ERROR__';

    let finalIds = null;

    if (freewordIds !== null) finalIds = freewordIds;
    if (conditionIds !== null) {
      finalIds = finalIds === null ? conditionIds : intersectArrays(finalIds, conditionIds);
    }

    return finalIds;
  }

  function moveToListWithIds(ids) {
    const baseUrl = location.origin + location.pathname;
    const params = new URLSearchParams();
    const viewId = getViewId();

    if (viewId) params.set('view', viewId);

    if (ids && ids.length) {
      const inQuery = buildInQuery('$id', ids, true);
      params.set('query', '(' + inQuery + ') order by $id desc');
    } else if (ids && ids.length === 0) {
      params.set('query', '($id in (-1)) order by $id desc');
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
        gap:8px;
        margin:8px 0 8px 8px;
        padding:0;
        background:transparent;
        border:none;
        box-sizing:border-box;
        position:relative;
        z-index:9999;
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
      #${UI_ID} .k-keyword-wrap{
        flex:0 0 720px;
        width:720px;
        max-width:100%;
        min-width:260px;
      }
      #${UI_ID} .k-input,
      #${UI_ID} .k-select,
      #${UI_ID} .k-date{
        width:100%;
        height:36px;
        padding:0 12px;
        border:1px solid #d0d7de;
        border-radius:6px;
        background:#fff;
        font-size:13px;
        outline:none;
      }
      #${UI_ID} .k-input:focus,
      #${UI_ID} .k-select:focus,
      #${UI_ID} .k-date:focus{
        border-color:#3498db;
        box-shadow:0 0 0 2px rgba(52,152,219,.15);
      }
      #${UI_ID} .k-actions{
        display:flex;
        align-items:center;
        gap:8px;
        flex:0 0 auto;
      }
      #${UI_ID} .k-btn{
        height:36px;
        padding:0 14px;
        border:1px solid #d0d7de;
        border-radius:6px;
        background:#fff;
        cursor:pointer;
        font-size:13px;
        white-space:nowrap;
      }
      #${UI_ID} .k-btn-primary{
        background:#2f7cf6;
        border-color:#2f7cf6;
        color:#fff;
      }
      #${UI_ID} .k-condition-panel{
        display:none;
        grid-template-columns:220px 260px 160px 160px;
        gap:8px;
        padding:10px;
        background:#fff;
        border:1px solid #d0d7de;
        border-radius:8px;
        box-shadow:0 4px 12px rgba(0,0,0,.08);
        position:relative;
        z-index:10000;
      }
      #${UI_ID} .k-condition-panel.is-open{
        display:grid;
      }
      #${UI_ID} .k-field{
        display:flex;
        flex-direction:column;
        gap:4px;
      }
      #${UI_ID} .k-label{
        font-size:12px;
        color:#555;
      }
      #${UI_ID} .k-hidden{
        display:none !important;
      }
      @media (max-width:1100px){
        #${UI_ID} .k-condition-panel{
          grid-template-columns:1fr 1fr;
        }
      }
      @media (max-width:800px){
        #${UI_ID} .k-row{
          flex-wrap:wrap;
        }
        #${UI_ID} .k-condition-panel{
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
      <div class="k-row">
        <div class="k-keyword-wrap">
          <input
            type="text"
            id="k-keyword"
            class="k-input"
            placeholder="フリーワード検索（顧客名・フリガナ・住所・電話番号・工事ID・カルテ番号・備考欄・工事名など）"
            value="${escapeHtml(state.keyword || '')}"
          >
        </div>

        <div class="k-actions">
          <button type="button" id="k-toggle-condition" class="k-btn">条件</button>
          <button type="button" id="k-submit" class="k-btn k-btn-primary">検索</button>
          <button type="button" id="k-clear" class="k-btn">クリア</button>
        </div>
      </div>

      <div id="k-condition-panel" class="k-condition-panel ${state.conditionOpen ? 'is-open' : ''}">
        <div class="k-field">
          <label class="k-label">検索項目</label>
          <select id="k-condition-key" class="k-select">
            ${createConditionOptionsHtml(state.conditionKey || '')}
          </select>
        </div>

        <div id="k-condition-value-wrap" class="k-field">
          <label class="k-label">検索値</label>
          <input
            type="text"
            id="k-condition-value"
            class="k-input"
            value="${escapeHtml(state.conditionValue || '')}"
            placeholder="検索値を入力"
          >
        </div>

        <div id="k-condition-date-from-wrap" class="k-field k-hidden">
          <label class="k-label">開始日</label>
          <input
            type="date"
            id="k-condition-date-from"
            class="k-date"
            value="${escapeHtml(state.conditionDateFrom || '')}"
          >
        </div>

        <div id="k-condition-date-to-wrap" class="k-field k-hidden">
          <label class="k-label">終了日</label>
          <input
            type="date"
            id="k-condition-date-to"
            class="k-date"
            value="${escapeHtml(state.conditionDateTo || '')}"
          >
        </div>
      </div>
    `;

    return wrap;
  }

  function updateConditionInputMode() {
    const key = document.getElementById('k-condition-key').value;
    const option = getOptionByKey(key);

    const valueWrap = document.getElementById('k-condition-value-wrap');
    const dateFromWrap = document.getElementById('k-condition-date-from-wrap');
    const dateToWrap = document.getElementById('k-condition-date-to-wrap');
    const valueInput = document.getElementById('k-condition-value');

    if (!option) {
      valueWrap.classList.remove('k-hidden');
      dateFromWrap.classList.add('k-hidden');
      dateToWrap.classList.add('k-hidden');
      valueInput.placeholder = '検索値を入力';
      return;
    }

    if (option.valueType === 'date') {
      valueWrap.classList.add('k-hidden');
      dateFromWrap.classList.remove('k-hidden');
      dateToWrap.classList.remove('k-hidden');
      return;
    }

    valueWrap.classList.remove('k-hidden');
    dateFromWrap.classList.add('k-hidden');
    dateToWrap.classList.add('k-hidden');

    if (!option.enabled) {
      valueInput.placeholder = 'この項目はまだ要定義です';
    } else if (option.valueType === 'number') {
      valueInput.placeholder = '数字を入力';
    } else if (option.valueType === 'dropDown') {
      valueInput.placeholder = 'ドロップダウンの選択肢と完全一致';
    } else if (option.valueType === 'dateSingle') {
      valueInput.placeholder = '日付（YYYY-MM-DD）';
    } else {
      valueInput.placeholder = '検索値を入力';
    }
  }

  function getFormState() {
    const panel = document.getElementById('k-condition-panel');
    return {
      keyword: document.getElementById('k-keyword').value,
      conditionOpen: panel.classList.contains('is-open'),
      conditionKey: document.getElementById('k-condition-key').value,
      conditionValue: document.getElementById('k-condition-value').value,
      conditionDateFrom: document.getElementById('k-condition-date-from').value,
      conditionDateTo: document.getElementById('k-condition-date-to').value
    };
  }

  async function submitSearch() {
    const state = getFormState();
    state.conditionOpen = false;

    const panelEl = document.getElementById('k-condition-panel');
    if (panelEl) panelEl.classList.remove('is-open');

    saveState(state);

    try {
      const ids = await buildFinalMainIds(state);
      if (ids === '__ERROR__') return;

      moveToListWithIds(ids);
    } catch (e) {
      console.error('[karte-search] submitSearch failed', {
        app: MAIN_APP_ID,
        relatedAppUsed: RELATED_APP_ID,
        error: e && (e.message || String(e)),
        code: e && e.code,
        errors: e && e.errors
      });
      alert('検索中にエラーが発生しました。コンソールを確認してください。');
    }
  }

  function bindEvents() {
    const keywordEl = document.getElementById('k-keyword');
    const toggleEl = document.getElementById('k-toggle-condition');
    const panelEl = document.getElementById('k-condition-panel');
    const submitEl = document.getElementById('k-submit');
    const clearEl = document.getElementById('k-clear');
    const keyEl = document.getElementById('k-condition-key');
    const valueEl = document.getElementById('k-condition-value');
    const dateFromEl = document.getElementById('k-condition-date-from');
    const dateToEl = document.getElementById('k-condition-date-to');

    [keywordEl, valueEl, dateFromEl, dateToEl].forEach(function(el) {
      el.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitSearch();
        }
      });
    });

    toggleEl.addEventListener('click', function() {
      panelEl.classList.toggle('is-open');
      const state = getFormState();
      state.conditionOpen = panelEl.classList.contains('is-open');
      saveState(state);
    });

    keyEl.addEventListener('change', function() {
      updateConditionInputMode();
      saveState(getFormState());
    });

    keywordEl.addEventListener('input', function() {
      saveState(getFormState());
    });
    valueEl.addEventListener('input', function() {
      saveState(getFormState());
    });
    dateFromEl.addEventListener('change', function() {
      saveState(getFormState());
    });
    dateToEl.addEventListener('change', function() {
      saveState(getFormState());
    });

    submitEl.addEventListener('click', submitSearch);
    clearEl.addEventListener('click', clearSearch);

    updateConditionInputMode();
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

    bindEvents();
  }

  kintone.events.on('app.record.index.show', function(event) {
    createSearchUI();
    return event;
  });
})();