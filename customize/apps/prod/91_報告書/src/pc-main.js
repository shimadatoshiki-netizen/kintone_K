/*kintone 工事報告書提示_施工内容文字列同期

 * 工事報告書2：<select>型トグル → 文字列__1行__5 同期（初期表示に強い版）
 */
(function () {
    'use strict';
  
    const SPACE_CODE   = 'UI';
    const TARGET_FIELD = '文字列__1行__5';
    const CANDIDATE_LABELS = ['シロアリ', '断熱'];
    const LOG = true; // 必要なら false に
  
    const log  = (...a) => LOG && console.log('[K205 select-sync/init]', ...a);
    const warn = (...a) => LOG && console.warn('[K205 select-sync/init]', ...a);
  
    function getSpaceEl() {
      return kintone.app.record.getSpaceElement(SPACE_CODE);
    }
  
    function setTarget(value) {
      const app = kintone.app.record.get();
      if (!app?.record?.[TARGET_FIELD]) { warn('TARGET_FIELD not found:', TARGET_FIELD); return; }
      const before = app.record[TARGET_FIELD].value;
      app.record[TARGET_FIELD].value = value || '';
      kintone.app.record.set(app);
      log('setTarget ->', { before, after: app.record[TARGET_FIELD].value });
    }
  
    function getSelectValue(sel) {
      if (!sel) return '';
      const opt = sel.options[sel.selectedIndex];
      const v1 = (sel.value ?? '').trim();
      const v2 = (opt?.textContent ?? '').trim();
      return v1 !== '' ? v1 : v2;
    }
  
    function includesAnyLabel(sel, labels) {
      const arr = Array.from(sel?.options || []).map(o => (o.textContent || '').trim());
      return labels.some(lb => arr.includes(lb));
    }
  
    function findSekouSelect(space) {
      const selects = Array.from(space.querySelectorAll('select'));
      if (selects.length === 0) return null;
      const byLabel = selects.find(s => includesAnyLabel(s, CANDIDATE_LABELS));
      if (byLabel) return byLabel;
      const byStyle = selects.find(s => (s.style.minWidth || '').includes('240px'));
      return byStyle || selects[0];
    }
  
    let boundSelect = null;
    let cleanupListener = null;
    let mo = null;
  
    function bindToSelect(sel) {
      if (!sel) { warn('No <select> to bind'); return; }
      if (boundSelect === sel) return;
  
      cleanupListener?.();
  
      // 初期同期（いま入っている値を即反映）
      setTarget(getSelectValue(sel));
  
      const onChange = () => setTarget(getSelectValue(sel));
      sel.addEventListener('change', onChange, { passive: true });
      cleanupListener = () => sel.removeEventListener('change', onChange);
      boundSelect = sel;
      log('bound to <select>');
    }
  
    // 条件が整うまで待つ（select出現＆option準備）
    function waitForSelectReady(space, { timeoutMs = 5000, intervalMs = 100 } = {}) {
      return new Promise((resolve) => {
        const start = Date.now();
        const tick = () => {
          const sel = findSekouSelect(space);
          const ready = sel && sel.options && sel.options.length > 0;
          if (ready) return resolve(sel);
          if (Date.now() - start >= timeoutMs) return resolve(sel || null);
          setTimeout(tick, intervalMs);
        };
        tick();
      });
    }
  
    async function setup(space) {
      // 1) 初回：待ってからバインド
      const sel = await waitForSelectReady(space);
      if (sel) bindToSelect(sel);
  
      // 2) 遅延再試行（初期描画後にoptionが追加される実装対策）
      setTimeout(async () => {
        const s2 = await waitForSelectReady(space, { timeoutMs: 1500, intervalMs: 100 });
        if (s2 && s2 !== boundSelect) bindToSelect(s2);
      }, 300);
  
      setTimeout(async () => {
        const s3 = await waitForSelectReady(space, { timeoutMs: 1500, intervalMs: 100 });
        if (s3 && s3 !== boundSelect) bindToSelect(s3);
      }, 1000);
  
      // 3) DOM差し替え監視（別JSがselectを作り直すケース）
      mo?.disconnect();
      mo = new MutationObserver(() => {
        const cur = findSekouSelect(space);
        if (cur && cur !== boundSelect) bindToSelect(cur);
      });
      mo.observe(space, { childList: true, subtree: true });
    }
  
    // —— kintone events ——
    const showEvents = ['app.record.create.show', 'app.record.edit.show'];
    kintone.events.on(showEvents, (ev) => {
      const space = getSpaceEl();
      if (space) setup(space);
      return ev;
    });
  
    const submitEvents = ['app.record.create.submit', 'app.record.edit.submit'];
    kintone.events.on(submitEvents, (ev) => {
      try {
        const v = boundSelect ? getSelectValue(boundSelect) : (function(){
          const space = getSpaceEl(); const s = space && findSekouSelect(space);
          return getSelectValue(s);
        })();
        if (ev.record[TARGET_FIELD]) ev.record[TARGET_FIELD].value = v || '';
        log('submit sync ->', v);
      } catch (e) { warn('submit sync error', e); }
      return ev;
    });
  })();
  
  
  //kintone 工事報告書提示_写真添付
  /***** ================== 設 定 ================== *****/
  // マスタ（App 122）
  const MASTER_APP_ID = 122;
  const MF = {
    SCOPE:  '文字列__1行__0',   // 施工内容（文字列1行）
    DETAIL: '文字列__1行__1',   // 工事内容（文字列1行）
    TABLE:  'テーブル',          // 必須カテゴリ（サブテーブル）
    CAT_NAME:'ドロップダウン_1',
    CAT_MIN: '数値_4'
  };
  
  // 報告書（App 205）
  const F = {
    SPACE_UI: 'UI',            // スペース
    TABLE: 'テーブル_0',       // サブテーブル
    SEQ: '数値_0',             // No.
    CAT_TEXT: '文字列__1行_',  // 施工箇所・カテゴリ（表示用/文字列1行）
    FILE: '添付ファイル_0',    // 添付（サブテーブル内）
    MULTI: '複数選択'          // 複数選択（ミラー専用）
  };
  
  // min枚数ぶん複製展開したい時 true（通常false）
  const EXPAND_BY_MIN = false;
  
  /***** ============== 状 態 ============== *****/
  let state = {
    scope: '',
    details: [],
    catCountsByDetail: Object.create(null),
    addedOutstanding:  Object.create(null),
    sessionTomb:       Object.create(null),
    isProgrammaticChange: false,
    prevRowsSnapshot: [],
    lastKnownFileCount: 0,
    rowFileCounts: Object.create(null)
  };
  window.state = state;
  
  /***** ============== ユーティリティ ============== *****/
  const unique = a => Array.from(new Set(a));
  function rows(record){ return (record[F.TABLE] && Array.isArray(record[F.TABLE].value)) ? record[F.TABLE].value : []; }
  function rowCat(row){ return (row.value?.[F.CAT_TEXT]?.value || '').trim(); }
  function hasPhoto(row){ const v=row?.value?.[F.FILE]?.value; return Array.isArray(v)&&v.length>0; }
  function kApi(path, method, params){ return new Promise((ok, ng)=> kintone.api(kintone.api.url(path,true), method, params, ok, ng)); }
  function programmatic(fn){ state.isProgrammaticChange = true; try{ fn(); } finally{ state.isProgrammaticChange=false; } }
  function recIdOf(record){ try{ return (record.$id && record.$id.value) ? String(record.$id.value) : '__new__'; }catch(e){ return '__new__';} }
  function lsKey(record, key){ return `k205_${key}_${recIdOf(record)}`; }
  function lsGet(record, key, def=''){ return localStorage.getItem(lsKey(record,key)) || def; }
  function lsSet(record, key, val){ localStorage.setItem(lsKey(record,key), val); }
  function addCount(map, k, d){ map[k]=(map[k]||0)+d; if(map[k]<0) map[k]=0; }
  function ensureNest(obj, k){ obj[k]=obj[k]||{}; return obj[k]; }
  
  /***** ============== マスタ取得 ============== *****/
  async function fetchCatsForDetail(scopeVal, detailVal){
    if (!scopeVal || !detailVal) return [];
    const esc = s => String(s).replace(/"/g,'\\"');
    const query = `${MF.SCOPE} in ("${esc(scopeVal)}") and ${MF.DETAIL} in ("${esc(detailVal)}") limit 1`;
    const res = await kApi('/k/v1/records','GET',{ app:MASTER_APP_ID, query, fields:[MF.TABLE] });
    const rec = res.records?.[0]; if (!rec) return [];
    let cats = (rec[MF.TABLE]?.value || []).map(r=>({
      name: r.value[MF.CAT_NAME]?.value || '',
      min: Number(r.value[MF.CAT_MIN ]?.value || 0)
    })).filter(x=>x.name);
    if (EXPAND_BY_MIN){ cats = cats.flatMap(c => Array(Math.max(1,c.min||0)).fill({name:c.name, min:c.min})); }
    return cats;
  }
  function fetchAllScopes(){
    return kApi('/k/v1/records','GET',{ app:MASTER_APP_ID, query:'order by レコード番号 asc', fields:[MF.SCOPE] })
      .then(r=> unique(r.records.map(x=>x[MF.SCOPE]?.value).filter(Boolean)));
  }
  function fetchDetailsForScope(scopeVal){
    if (!scopeVal) return Promise.resolve([]);
    const esc = s => String(s).replace(/"/g,'\\"');
    return kApi('/k/v1/records','GET',{
      app:MASTER_APP_ID, query:`${MF.SCOPE} in ("${esc(scopeVal)}") order by レコード番号 asc`, fields:[MF.DETAIL]
    }).then(r=> unique(r.records.map(x=>x[MF.DETAIL]?.value).filter(Boolean)));
  }
  
  /***** ============== サブテーブル整形 ============== *****/
  function ensureRowShape(record){
    const t = record[F.TABLE]; if (!t || !Array.isArray(t.value)) return record;
    t.value.forEach((row, idx)=>{
      row.value = row.value || {};
      if (!row.value[F.SEQ]) row.value[F.SEQ] = { type:'NUMBER', value:String(idx+1) };
      else { row.value[F.SEQ].type='NUMBER'; row.value[F.SEQ].value= String(row.value[F.SEQ].value || idx+1); }
      if (!row.value[F.CAT_TEXT]) row.value[F.CAT_TEXT] = { type:'SINGLE_LINE_TEXT', value:'' };
      else { row.value[F.CAT_TEXT].type='SINGLE_LINE_TEXT'; row.value[F.CAT_TEXT].value= String(row.value[F.CAT_TEXT].value || ''); }
      if (row.value[F.FILE] === undefined) row.value[F.FILE] = { type:'FILE', value: [] };
    });
    return record;
  }
  function ensureSeq(record){ ensureRowShape(record); rows(record).forEach((r,i)=> r.value[F.SEQ].value = String(i+1)); }
  function newEmptyRow(catName){
    const v = {};
    v[F.SEQ]      = { type:'NUMBER',           value: '' };
    v[F.CAT_TEXT] = { type:'SINGLE_LINE_TEXT', value: catName || '' };
    v[F.FILE]     = { type:'FILE',             value: [] };
    return { value: v };
  }
  
  /***** ============== スナップショット ============== *****/
  function snapshotRows(record){ state.prevRowsSnapshot = rows(record).slice(); }
  
  /***** ============== ON/OFF（トグル） ============== *****/
  async function loadCatCountsForDetail(detail){
    const cats = await fetchCatsForDetail(state.scope, detail);
    const m = {}; cats.forEach(c => { m[c.name]=(m[c.name]||0)+1; });
    state.catCountsByDetail[detail]=m;
  }
  async function addRowsForDetail(_ignoredRecord, detail){
    if (!state.catCountsByDetail[detail]) await loadCatCountsForDetail(detail);
    const want = state.catCountsByDetail[detail] || {};
    const ses  = state.sessionTomb[detail] || {};
    const toAdd = {};
    Object.keys(want).forEach(cat=>{
      const n = Math.max(0, (want[cat]||0) - (ses[cat]||0));
      if (n>0) toAdd[cat]=n;
    });
    if (Object.keys(toAdd).length===0) return;
  
    const live = kintone.app.record.get();
    const rec  = live.record;
    const t    = rec[F.TABLE];
  
    const blanks = rows(rec).filter(r=> !rowCat(r) && !hasPhoto(r) && !r.__manual && !r.__auto );
  
    programmatic(()=>{
      // 空行へ
      Object.entries(toAdd).forEach(([cat, need])=>{
        let remain = need;
        while (remain>0 && blanks.length>0){
          const r = blanks.shift();
          r.value[F.CAT_TEXT].type  = 'SINGLE_LINE_TEXT';
          r.value[F.CAT_TEXT].value = cat;
          r.__auto = true;
          r.__autoDetail = detail;
          ensureNest(state.addedOutstanding, detail);
          addCount(state.addedOutstanding[detail], cat, 1);
          remain--; toAdd[cat] = remain;
        }
      });
      // 新規行
      Object.entries(toAdd).forEach(([cat, remain])=>{
        for(let i=0;i<remain;i++){
          const row = newEmptyRow(cat);
          row.__auto = true; row.__autoDetail = detail;
          t.value.push(row);
          ensureNest(state.addedOutstanding, detail);
          addCount(state.addedOutstanding[detail], cat, 1);
        }
      });
  
      ensureSeq(rec);
      kintone.app.record.set({record: rec}); // 部分更新
    });
    snapshotRows(rec);
  }
  
  /* ▼▼▼ 解除時：その工事に紐づくカテゴリ行を「写真付きでも」全削除（__autoフラグ不問） */
  async function removeRowsForDetail(_ignoredRecord, detail){
    // detail に対応するカテゴリ名をマスタから取得して、該当カテゴリ行を一括削除
    const cats = await fetchCatsForDetail(state.scope, detail);
    const targetSet = new Set(cats.map(c => c.name)); // このカテゴリ名に一致する行を全部消す
  
    const live = kintone.app.record.get();
    const rec  = live.record;
    const t    = rec[F.TABLE];
  
    programmatic(()=>{
      const keep = [];
      rows(rec).forEach(r=>{
        const cat = rowCat(r);
        const hit = cat && targetSet.has(cat);
        if (!hit){ keep.push(r); }
        // hit なら削除（写真が付いていても削除）
      });
      t.value = keep;
      ensureSeq(rec);
      kintone.app.record.set({record: rec});
  
      // 内部カウンタ類はリセット（次回ON時に再計算）
      if (state.addedOutstanding[detail]) state.addedOutstanding[detail] = {};
      if (state.sessionTomb[detail])      state.sessionTomb[detail]      = {};
    });
  
    snapshotRows(rec);
  }
  
  /***** ============== 手動 +/− 検知（差分で判定） ============== *****/
  function flagManualAddedRows(ev){
    const prev = new Set(state.prevRowsSnapshot);
    rows(ev.record).forEach(r=>{
      if (!prev.has(r)){
        r.__manual = true; delete r.__auto; delete r.__autoDetail;
      }
    });
  }
  function consumeCountsForManualDeletion(ev){
    const cur = new Set(rows(ev.record));
    state.prevRowsSnapshot.forEach(r=>{
      if (!cur.has(r)){
        const cat = rowCat(r) || '';
        const detail = r.__autoDetail || null;
        const isAuto = r.__auto===true && !!detail;
        if (isAuto){
          ensureNest(state.sessionTomb, detail);
          addCount(state.sessionTomb[detail], cat, 1);
          ensureNest(state.addedOutstanding, detail);
          addCount(state.addedOutstanding[detail], cat, -1);
        }
        if (r.id && state.rowFileCounts[r.id] != null){ delete state.rowFileCounts[r.id]; }
      }
    });
  }
  function onTableChange(ev){
    if (state.isProgrammaticChange){ snapshotRows(ev.record); return ev; }
    flagManualAddedRows(ev);
    consumeCountsForManualDeletion(ev);
    state.lastKnownFileCount = (ev.record[F.TABLE]?.value || []).reduce((s,row)=>{
      const a = row.value?.[F.FILE]?.value; return s + (Array.isArray(a)?a.length:0);
    },0);
    snapshotRows(ev.record);
    return ev;
  }
  
  /***** ============== ヘッダー UI（施工 select / 工事チップ） ============== *****/
  function mountHeaderUI(record){
    const mount = kintone.app.record.getSpaceElement(F.SPACE_UI);
    if (!mount) return; mount.innerHTML='';
  
    const wrap = document.createElement('div');
    wrap.style.display='grid'; wrap.style.gridTemplateColumns='1fr'; wrap.style.gap='10px';
  
    // 施工
    const scopeRow = document.createElement('div');
    scopeRow.innerHTML = '<div style="font-weight:bold;">施工内容</div>';
    const scopeSel = document.createElement('select'); scopeSel.style.minWidth='240px';
    scopeRow.appendChild(scopeSel);
  
    // 工事（チップ）
    const detailRow = document.createElement('div');
    detailRow.innerHTML = '<div style="font-weight:bold;">工事内容（クリックで選択/解除）</div>';
    const chipWrap = document.createElement('div');
    chipWrap.style.display='flex'; chipWrap.style.flexWrap='wrap'; chipWrap.style.gap='8px';
    detailRow.appendChild(chipWrap);
  
    wrap.appendChild(scopeRow); wrap.appendChild(detailRow); mount.appendChild(wrap);
  
    function forceSyncMultiToRecord(){
      const rec = kintone.app.record.get().record;
      rec[F.MULTI].value = state.details.slice();
      kintone.app.record.set({ record: rec });
      const el = kintone.app.record.getFieldElement(F.MULTI);
      if (el){ el.style.pointerEvents='none'; el.style.opacity='0.6'; }
    }
  
    function renderChips(list, selected){
      chipWrap.innerHTML='';
      const selSet = new Set(selected||[]);
      list.forEach(name=>{
        const chip = document.createElement('button'); chip.type='button'; chip.textContent=name;
        const style=(on)=>{ chip.style.padding='6px 10px'; chip.style.borderRadius='16px';
          chip.style.border='1px solid #999'; chip.style.cursor='pointer';
          chip.style.background= on?'#0b57d0':'#fff'; chip.style.color= on?'#fff':'#333';
          chip.style.boxShadow= on?'0 0 0 2px rgba(11,87,208,0.2)':'none'; };
        style(selSet.has(name));
        chip.addEventListener('click', async ()=>{
          if (selSet.has(name)){
            selSet.delete(name); state.details = Array.from(selSet);
            await removeRowsForDetail(null, name); // ★ 解除は await（非同期でマスタ参照するため）
            style(false);
          }else{
            selSet.add(name); state.details = Array.from(selSet);
            await addRowsForDetail(null, name);
            style(true);
          }
          forceSyncMultiToRecord(); // ミラー
        });
        chipWrap.appendChild(chip);
      });
    }
  
    const fillSingle=(sel,arr,selected)=>{
      sel.innerHTML='<option value=""></option>'+arr.map(v=>`<option>${v}</option>`).join('');
      sel.value=(selected && arr.includes(selected))? selected : '';
    };
  
    // 初期ロード
    fetchAllScopes().then(scopes=>{
      const lsScope  = lsGet(record,'scope');
      state.scope = lsScope || '';
      fillSingle(scopeSel, scopes, state.scope);
      return fetchDetailsForScope(state.scope);
    }).then(details=>{
      const rec = kintone.app.record.get().record;
      const allowed = new Set(details);
      const currentMulti = (rec[F.MULTI]?.value || []).filter(v => allowed.has(v));
      state.details = currentMulti.slice();
      state.catCountsByDetail = Object.create(null);
      state.addedOutstanding  = Object.create(null);
      state.sessionTomb       = Object.create(null);
      renderChips(details, state.details);
      forceSyncMultiToRecord();
    });
  
    // 施工変更
    scopeSel.addEventListener('change', async ()=>{
      state.scope = scopeSel.value || '';
      lsSet(record,'scope', state.scope);
  
      for (const d of state.details.slice()){ await removeRowsForDetail(null, d); }
      state.details = [];
      forceSyncMultiToRecord();
  
      state.catCountsByDetail = Object.create(null);
      state.addedOutstanding  = Object.create(null);
      state.sessionTomb       = Object.create(null);
  
      const list = await fetchDetailsForScope(state.scope);
      chipWrap.innerHTML='';
      renderChips(list, state.details);
    });
  }
  
  /***** ============== 複数選択の“直接操作”は即巻き戻し ============== *****/
  kintone.events.on(
    ['app.record.create.change.'+F.MULTI, 'app.record.edit.change.'+F.MULTI],
    (ev)=>{ ev.record[F.MULTI].value = state.details.slice(); return ev; }
  );
  
  /***** ============== 必要枚数の算出 ============== *****/
  async function computeRequiredTotal(scope, details){
    let allCats = [];
    for (const d of details){ allCats = allCats.concat(await fetchCatsForDetail(scope, d)); }
    const needs = allCats.filter(c => Number(c.min||0) > 0).map(c => ({ name:c.name, min:Number(c.min) }));
    const requiredTotal = needs.reduce((s,x)=> s+x.min, 0) || 1;
    return { requiredTotal, needs };
  }
  
  /***** ============== 添付カウント（fileKey 一意化） ============== *****/
  const COMMON_FILE_SELECTORS = [
    '[data-file-key]',
    '[data-attachment-file-key]',
    '.kintone-attachment-file-item',
    '.kintone-attachment-filelist-item',
    '.kintone-attachment-file-thumbnail',
    '.gaia-attachment-file-list-item',
    '.attachment-filelist-item-gaia',
    '.gaia-attachment-thumbnail-image',
    '.attachment-image-gaia',
    'a[download]',
    'a.gaia-attachment-file-name',
    '.kintone-attachment-file-list-item',
    '.kintone-attachment-file-image',
    '.plupload_file_name',
    'img.gaia-ui-slideshow-thumbnail',
    '[data-thumbnail-key]'
  ].join(',');
  
  function deepQueryAll(root, selectors) {
    const results = [];
    const stack = [root];
    while (stack.length) {
      const node = stack.pop();
      if (!node) continue;
      if (node.querySelectorAll) results.push(...node.querySelectorAll(selectors));
      const sr = node.shadowRoot || (node instanceof ShadowRoot ? node : null);
      if (sr) {
        results.push(...sr.querySelectorAll(selectors));
        sr.childNodes && sr.childNodes.forEach && sr.childNodes.forEach(c => stack.push(c));
      }
      if (node.childNodes && node.childNodes.forEach) {
        node.childNodes.forEach(c => {
          if (c && c.nodeType === 1) stack.push(c);
          if (c && c.shadowRoot) stack.push(c);
        });
      }
    }
    return results;
  }
  function extractFileKeyFromUrl(url){
    try{
      const u = new URL(url, location.href);
      const k = u.searchParams.get('fileKey') || u.searchParams.get('filekey');
      return k || null;
    }catch(_){ return null; }
  }
  function extractFileKey(node){
    try{
      if (!node) return null;
      const attr = node.getAttribute && (node.getAttribute('data-file-key') || node.getAttribute('data-attachment-file-key'));
      if (attr) return attr;
      const std = node.closest && (
        node.closest('[data-file-key]') || node.closest('[data-attachment-file-key]')
      );
      if (std){
        const k = std.getAttribute('data-file-key') || std.getAttribute('data-attachment-file-key');
        if (k) return k;
      }
      const href = node.getAttribute && (node.getAttribute('href') || node.getAttribute('src'));
      if (href){
        const k = extractFileKeyFromUrl(href);
        if (k) return k;
      }
      if (node.closest){
        const a = node.closest('a[href]') || node.closest('img[src]');
        if (a){
          const k = extractFileKeyFromUrl(a.getAttribute('href') || a.getAttribute('src') || '');
          if (k) return k;
        }
      }
      return null;
    }catch(_){ return null; }
  }
  function countUniqueFiles(rootEl){
    try{
      if (!rootEl) return 0;
      const all = deepQueryAll(rootEl, COMMON_FILE_SELECTORS);
      const keys = new Set();
      const fallbacks = new Set();
      all.forEach(n=>{
        const k = extractFileKey(n);
        if (k){ keys.add(k); }
        else {
          const repr = (n.closest && (n.closest('[data-thumbnail-key]') || n.closest('li'))) || n;
          fallbacks.add(repr);
        }
      });
      const total = keys.size + Math.max(0, fallbacks.size - keys.size);
      return total;
    }catch(e){ return 0; }
  }
  function domCountFilesInTable(){
    try{
      const tableEl = kintone.app.record.getFieldElement(F.TABLE);
      if (!tableEl) return 0;
      return countUniqueFiles(tableEl);
    }catch(e){ return 0; }
  }
  function domCountFilesAnywhere(){
    try{
      const root = document.body || document.documentElement || document;
      return countUniqueFiles(root);
    }catch(e){ return 0; }
  }
  function hasUploadingFiles(){
    try{
      const root = document.body || document.documentElement || document;
      const uploadingSelectors = [
        '.gaia-attachment-progress',
        '.attachment-progress-gaia',
        '.gaia-attachment-uploading',
        '[aria-label*="アップロード"]',
        '[aria-busy="true"]'
      ].join(',');
      return !!deepQueryAll(root, uploadingSelectors).length;
    }catch(e){ return false; }
  }
  
  /***** ============== 監視 ============== *****/
  let tableObserver = null;
  let pageObserver  = null;
  function startObserve(){
    stopObserve();
    try{
      const tableEl = kintone.app.record.getFieldElement(F.TABLE);
      if (tableEl){
        tableObserver = new MutationObserver(()=>{
          const c = domCountFilesInTable();
          state.lastKnownFileCount = Math.max(state.lastKnownFileCount || 0, c);
        });
        tableObserver.observe(tableEl, { childList:true, subtree:true });
      }
    }catch(e){ /* noop */ }
    try{
      const root = document.body || document.documentElement;
      if (root){
        pageObserver = new MutationObserver(()=>{
          const c = domCountFilesAnywhere();
          state.lastKnownFileCount = Math.max(state.lastKnownFileCount || 0, c);
        });
        pageObserver.observe(root, { childList:true, subtree:true });
      }
    }catch(e){ /* noop */ }
  }
  function stopObserve(){
    try{ if (tableObserver){ tableObserver.disconnect(); tableObserver=null; } }catch(e){}
    try{ if (pageObserver ){ pageObserver .disconnect(); pageObserver =null; } }catch(e){}
  }
  
  /***** ============== 保存前チェック ============== *****/
  async function preSubmitCheck(ev){
    try{
      const scope   = state.scope || '';
      const details = Array.isArray(state.details) ? state.details.slice() : [];
      const { requiredTotal, needs } = await computeRequiredTotal(scope, details);
  
      await new Promise(r => requestAnimationFrame(r));
      await new Promise(r => setTimeout(r, 0));
  
      const tableRows = (ev.record[F.TABLE]?.value || []);
      const totalByRecordWithOverride = tableRows.reduce((sum, row)=>{
        const id = row.id;
        const base = Array.isArray(row.value?.[F.FILE]?.value) ? row.value[F.FILE].value.length : 0;
        const override = (id && state.rowFileCounts[id] != null) ? state.rowFileCounts[id] : null;
        return sum + (override != null ? override : base);
      }, 0);
      const totalByDOMTable   = domCountFilesInTable();
      const totalByDOMGlobal  = domCountFilesAnywhere();
      const totalByChange     = Number(state.lastKnownFileCount || 0);
  
      let totalByInputs = 0;
      try{
        const tableEl = kintone.app.record.getFieldElement(F.TABLE);
        if (tableEl){
          const inputs = deepQueryAll(tableEl, 'input[type="file"]');
          inputs.forEach(inp => { if (inp && inp.files) totalByInputs += inp.files.length; });
        }
      }catch(_){}
  
      const total = Math.max(
        totalByRecordWithOverride,
        totalByDOMTable,
        totalByDOMGlobal,
        totalByChange,
        totalByInputs
      );
  
      if (hasUploadingFiles()){
        ev.error = 'ファイルをアップロード中です。完了してから保存してください。';
        return ev;
      }
  
      if (total < requiredTotal){
        const lines = (needs.length ? needs.map(b => `・${b.name}: 最低 ${b.min} 枚`).join('\n') : '・最低 1 枚');
        const ok = window.confirm(
          '写真が最低必要枚数に満たない可能性があります。\n\n' +
          `最低必要枚数（合計）：${requiredTotal} 枚\n` +
          `現在：${total} 枚\n` +
          `内訳：\n${lines}\n\n` +
          'このまま保存を続行しますか？\n' +
          '［OK＝はい（保存）／キャンセル＝いいえ（編集に留まる）］'
        );
        if (!ok){
          ev.error = '保存をキャンセルしました（写真の不足）。';
          return ev;
        }
      }
      return ev;
    }catch(e){
      console.error('[preSubmitCheck] error', e);
      return ev;
    }
  }
  
  /***** ============== LSキー移行（新規作成→実ID） ============== *****/
  function migrateLocalStorageKeysOnCreateSuccess(newId){
    try{
      const oldPrefix = 'k205_';
      const oldIdKey  = '__new__';
      const keys = ['scope'];
      keys.forEach(k=>{
        const from = `${oldPrefix}${k}_${oldIdKey}`;
        const to   = `${oldPrefix}${k}_${String(newId)}`;
        const v = localStorage.getItem(from);
        if (v !== null) { localStorage.setItem(to, v); localStorage.removeItem(from); }
      });
    }catch(e){ /* noop */ }
  }
  
  /***** ============== イベント登録 ============== *****/
  kintone.events.on(['app.record.create.show','app.record.edit.show'], (ev)=>{
    ensureRowShape(ev.record);
    mountHeaderUI(ev.record);
    snapshotRows(ev.record);
  
    state.rowFileCounts = Object.create(null);
    state.lastKnownFileCount = (ev.record[F.TABLE]?.value || []).reduce((s,row)=>{
      const a = row.value?.[F.FILE]?.value; return s + (Array.isArray(a)?a.length:0);
    },0);
  
    startObserve();
    return ev;
  });
  kintone.events.on(['app.record.create.change.'+F.TABLE,'app.record.edit.change.'+F.TABLE], onTableChange);
  kintone.events.on(['app.record.create.change.'+F.FILE,'app.record.edit.change.'+F.FILE], (ev)=>{
    try{
      const ch = ev.changes;
      if (ch && ch.row && ch.row.id){
        const arr = ch.row.value?.[F.FILE]?.value;
        const cnt = Array.isArray(arr) ? arr.length : 0;
        state.rowFileCounts[ch.row.id] = cnt;
      }
      const byTable  = domCountFilesInTable();
      const byGlobal = domCountFilesAnywhere();
      const tableRows = (ev.record[F.TABLE]?.value || []);
      const sumOverride = tableRows.reduce((sum, row)=>{
        const id = row.id;
        const base = Array.isArray(row.value?.[F.FILE]?.value) ? row.value[F.FILE].value.length : 0;
        const ov = (id && state.rowFileCounts[id] != null) ? state.rowFileCounts[id] : null;
        return sum + (ov != null ? ov : base);
      }, 0);
      state.lastKnownFileCount = Math.max(sumOverride, byTable, byGlobal, state.lastKnownFileCount || 0);
  
      console.log('[K205 DEBUG] file change -> perRowOverride=', JSON.parse(JSON.stringify(state.rowFileCounts)),
        ' sum=', sumOverride, ' byTable=', byTable, ' byGlobal=', byGlobal, ' last=', state.lastKnownFileCount);
    }catch(e){ /* ignore */ }
    return ev;
  });
  kintone.events.on(['app.record.create.submit','app.record.edit.submit'], (ev)=>{
    try{ ev.record[F.MULTI].value = Array.isArray(state.details) ? state.details.slice() : []; }catch(_){}
    return ev;
  });
  kintone.events.on(['app.record.create.submit','app.record.edit.submit'], (ev)=> preSubmitCheck(ev));
  kintone.events.on(['app.record.create.submit.success','app.record.edit.submit.success','app.record.detail.show'], (ev)=>{
    stopObserve(); return ev;
  });
  kintone.events.on(['app.record.create.submit.success'], (ev)=>{
    try{ if (ev && ev.recordId){ migrateLocalStorageKeysOnCreateSuccess(ev.recordId); } }catch(_){}
    return ev;
  });
  kintone.events.on(['app.record.create.cancel','app.record.edit.cancel'], ()=>{ stopObserve(); });
  
  /***** ====== デバッグ ====== *****/
  window.k205Dump = function(){
    const tag='[K205 DEBUG]';
    try{
      const rec = kintone.app.record.get().record;
      const byRecord = (rec[F.TABLE]?.value || []).reduce((s,row)=>{
        const a = row.value?.[F.FILE]?.value; return s + (Array.isArray(a)?a.length:0);
      },0);
      const byDOMTable  = domCountFilesInTable();
      const byDOMGlobal = domCountFilesAnywhere();
      const byChange = Number(state?.lastKnownFileCount || 0);
      console.log(tag, { scope: state.scope, details: state.details,
        byRecord, byDOMTable, byDOMGlobal, byChange,
        rowFileCounts: JSON.parse(JSON.stringify(state.rowFileCounts)) });
    }catch(e){
      console.warn(tag, 'handler中につき live record 未取得。stateのみ:', {
        details: state.details, lastKnownFileCount: state.lastKnownFileCount,
        rowFileCounts: JSON.parse(JSON.stringify(state.rowFileCounts))
      });
    }
  };
  