(function() {
    'use strict';
  
    /**
     * 共通設定
     */
  
    // ★ 見積提示アプリのアプリID
    const EST_APP_ID = 141; // ←実際のIDに変更
  
    // ★ プロセス管理のステータス名
    const TARGET_STATUS = '現地調査済み';
  
    // ★ ステータスフィールドコード
    const STATUS_FIELD_CODE = 'ステータス';
  
    // ★ sessionStorage に使うキー（BtoB/BtoC共通でOK）
    const STORAGE_KEY = 'estimateFromKoji';
  
    /**
     * アクション別の設定
     *  - label: ボタンに表示される文字
     *  - fieldMap: 工事管理 → 見積提示 の転記マッピング
     *      key: 見積側フィールドコード
     *      val: 工事管理側フィールドコード
     *    ※ここを BtoB / BtoC で変えればOK
     */
    const ACTION_CONFIGS = [
      {
        // アクション名：見積書を作成する(BtoB)
        label: '見積書を作成する(BtoB)',
        fieldMap: {
          // 例：BtoB のときにコピーしたい内容
          '工事ID':     '工事ID',
          '顧客名_様':  '担当者名',
          '顧客名':     '顧客名',
          '現場名':     '顧客名',
          '顧客名_御中':     '工務店名_店舗名',
        '現場場所':      '現場場所',
        '営業担当者': '営業担当者',
          // '取引区分': '取引区分'  など、必要に応じて追加
        }
      },
      {
        // アクション名：見積書を作成する(BtoC)
        label: '見積書を作成する(BtoC)',
        fieldMap: {
          // 例：BtoC ではコピー内容を変える
          '工事ID':     '工事ID',
          '顧客名_様':  '顧客名',     // ここを変えたり
          '顧客名':     '顧客名',
         '現場場所':      '現場場所',
       '営業担当者': '営業担当者',
          // 'BtoB_BtoC区分': 'BtoC固定用フィールド' などもここで調整
        }
      }
    ];
  
    /**
     * ユーティリティ
     */
  
    function normalizeText(str) {
      return (str || '').replace(/\s+/g, ''); // 改行・スペース削除
    }
  
    // 工事管理レコード → 見積アプリへ渡すデータ作成
    function buildTransferData(srcRecord, fieldMap) {
      const data = {};
      Object.keys(fieldMap).forEach(function(destCode) {
        const srcCode = fieldMap[destCode];
        const srcField = srcRecord[srcCode];
        if (!srcField) return;
        data[destCode] = srcField.value;
      });
      return data;
    }
  
    // クリックされたテキストから、どのアクション設定か判定
    function findActionConfigByText(rawText) {
      const text = normalizeText(rawText);
      return ACTION_CONFIGS.find(function(conf) {
        return text.indexOf(normalizeText(conf.label)) !== -1;
      });
    }
  
    /**
     * グローバルイベントハンドラ
     *  - BtoB / BtoC どちらのボタンかを見て fieldMap を切り替える
     */
    function globalHandler(e) {
      if (!window.__estimateOverrideActive) return;
  
      const btn = e.target.closest('button, a, span, div, li');
      if (!btn) return;
  
      const rawText = (btn.innerText || btn.textContent || '');
      const conf = findActionConfigByText(rawText);
      if (!conf) return; // 対象アクションでなければスルー
  
      console.log('[工事管理] 見積ボタン検知:', rawText, '→', conf.label);
  
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  
      if (window.__estimateOverrideNavigating) return;
      window.__estimateOverrideNavigating = true;
  
      const srcRecord = window.__estimateSourceRecord;
      if (!srcRecord) {
        console.warn('[工事管理] 転記元レコードが取得できていません');
        window.__estimateOverrideNavigating = false;
        return;
      }
  
      // アクションごとの fieldMap で転記データ作成
      const data = buildTransferData(srcRecord, conf.fieldMap);
  
      // どのアクションで来たか分かるように type も入れておく（必要なら見積側で参照）
      const payload = {
        type: conf.label,  // '見積書を作成する(BtoB)' など
        fields: data
      };
  
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        console.log('[工事管理] 見積転記データ保存:', payload);
      } catch (err) {
        console.error('[工事管理] sessionStorage 保存エラー', err);
        window.__estimateOverrideNavigating = false;
        return;
      }
  
      // 見積アプリの「＋新規」画面へ
      const url = location.origin + '/k/' + EST_APP_ID + '/edit?app=' + EST_APP_ID;
      console.log('[工事管理] 見積新規画面へ遷移:', url);
      location.href = url;
    }
  
    // グローバルハンドラ登録
    if (!window.__estimateOverrideHandlerInstalled) {
      window.__estimateOverrideHandlerInstalled = true;
      ['click', 'mousedown', 'mouseup', 'keydown'].forEach(function(type) {
        document.addEventListener(type, globalHandler, true);
      });
      console.log('[工事管理] 見積ボタン乗っ取り＋sessionStorage(BtoB/BtoC) 用ハンドラを登録');
    }
  
    /**
     * レコード詳細で有効/無効切り替え
     */
    kintone.events.on('app.record.detail.show', function(event) {
      const record = event.record;
      const statusField = record[STATUS_FIELD_CODE];
  
      if (!statusField) {
        console.warn('[工事管理] ステータスフィールドが見つかりません:', STATUS_FIELD_CODE);
        window.__estimateOverrideActive = false;
        window.__estimateSourceRecord = null;
        return event;
      }
  
      const currentStatus = statusField.value;
  
      if (currentStatus === TARGET_STATUS) {
        window.__estimateOverrideActive = true;
        window.__estimateOverrideNavigating = false;
        window.__estimateSourceRecord = record;
        console.log('[工事管理] 見積アクション乗っ取り有効（ステータス＝' + currentStatus + '）');
      } else {
        window.__estimateOverrideActive = false;
        window.__estimateOverrideNavigating = false;
        window.__estimateSourceRecord = null;
        console.log('[工事管理] 見積アクション乗っ取り無効（ステータス＝' + currentStatus + '）');
      }
  
      return event;
    });
  
  })();
  
  
  /*
 * アプリ97の詳細画面で、アプリ91の「テーブル_0」を
 * 97のレコード番号($id)と、91側の「レコード番号」（数値フィールド）で突き合わせて表示
 * 画像は ①直リンク <img src="/k/v1/file?fileKey=..."> を試し、
 * 失敗したものだけ ②XHR→Blob の順で再試行。最終的に必ずリンクは生かす。
 */
(function () {
    'use strict';
  
    /** ====== 設定欄（必要ならここだけ編集） ====== */
    const APP_SOURCE = 91;                      // 参照元：アプリコード（アプリ91）
    const TABLE_CODE = 'テーブル_0';             // アプリ91のテーブルコード
    const KEY_FIELD_IN_91 = 'レコード番号';      // アプリ91の照合用（数値）
    const SPACE_FIELD_CODE_97 = 'HTML';         // アプリ97のスペースコード
  
    const COLUMNS = [
      { code: '数値_0',           label: 'No.' },
      { code: '文字列__1行_',     label: '施工箇所・カテゴリ（表示用）' },
      { code: '添付ファイル_0',   label: '添付ファイル' }
    ];
  
    const FETCH_LIMIT = 500;
  
    /** ====== 共通ユーティリティ ====== */
    const esc = (s) => String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  
    const getSpaceEl = () => kintone.app.record.getSpaceElement(SPACE_FIELD_CODE_97);
  
    // /k/v1/file の完全URL（ゲスト/サブドメインでもOK）
    const fileEndpoint = () => kintone.api.url('/k/v1/file', true);
  
    function renderLoading() {
      const el = getSpaceEl();
      if (el) el.innerHTML = '<div style="color:#666;">読み込み中...</div>';
    }
    function renderError(err) {
      const el = getSpaceEl();
      console.error(err);
      const msg = (err && err.message) ? err.message : '不明なエラー';
      if (el) el.innerHTML = `<div style="color:#c00;">読み込みに失敗しました：${esc(msg)}</div>`;
    }
  
    /** ====== データ取得 ====== */
    async function fetchAllByKey(keyValue) {
      let offset = 0;
      const all = [];
      while (true) {
        const params = {
          app: APP_SOURCE,
          query: `${KEY_FIELD_IN_91} = ${Number(keyValue)} order by ${KEY_FIELD_IN_91} asc limit ${FETCH_LIMIT} offset ${offset}`,
          fields: [TABLE_CODE]
        };
        const resp = await kintone.api(kintone.api.url('/k/v1/records', true), 'GET', params);
        all.push(...resp.records);
        if (resp.records.length < FETCH_LIMIT) break;
        offset += FETCH_LIMIT;
      }
      return all;
    }
  
    /** ====== HTML生成 ====== */
    function buildTableHtml(records) {
      const rows = [];
      records.forEach(r => {
        const tableRows = (r[TABLE_CODE] && r[TABLE_CODE].value) || [];
        tableRows.forEach(tr => rows.push(tr.value));
      });
  
      if (rows.length === 0) {
        return '<div style="padding:.5rem 0;color:#666;">該当する明細（テーブル行）はありません。</div>';
      }
  
      let html = '<div style="overflow:auto;border:1px solid #ddd;border-radius:8px;">';
      html += '<table style="border-collapse:collapse;width:100%;min-width:700px;font-size:13px;">';
      html += '<thead><tr>';
      COLUMNS.forEach(col => {
        html += `<th style="text-align:left;border-bottom:1px solid #ddd;padding:8px;background:#fafafa;white-space:nowrap;">${esc(col.label)}</th>`;
      });
      html += '</tr></thead><tbody>';
  
      rows.forEach(row => {
        html += '<tr>';
        COLUMNS.forEach(col => {
          const cellObj = row[col.code]; // { value, ... }
          let cellHtml = '';
  
          if (col.code === '添付ファイル_0') {
            const files = (cellObj && cellObj.value) || [];
            if (!files.length) {
              cellHtml = '';
            } else {
              // まず直リンクで <img src> を試す。リンクは必ず href 設定しておく
              const parts = files.map(f => {
                const safeName = esc(f.name);
                const url = fileEndpoint() + '?fileKey=' + encodeURIComponent(f.fileKey);
                const isImg = f.contentType && f.contentType.indexOf('image/') === 0;
  
                if (isImg) {
                  return `
                    <a href="${url}" target="_blank" rel="noopener" data-filekey-link="${esc(f.fileKey)}" style="display:inline-block;">
                      <img src="${url}" alt="${safeName}"
                           data-filekey="${esc(f.fileKey)}"
                           style="max-height:80px;max-width:120px;object-fit:cover;
                                  margin-right:6px;border:1px solid #ddd;border-radius:6px;display:block;" />
                    </a>`;
                } else {
                  return `<a href="${url}" target="_blank" rel="noopener">${safeName}</a>`;
                }
              });
              cellHtml = `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start;">${parts.join('')}</div>`;
            }
          } else {
            const v = (cellObj && (cellObj.value != null)) ? cellObj.value : '';
            cellHtml = esc(v);
          }
  
          html += `<td style="border-bottom:1px solid #eee;padding:8px;vertical-align:top;">${cellHtml}</td>`;
        });
        html += '</tr>';
      });
  
      html += '</tbody></table></div>';
      return html;
    }
  
    /** ====== 直リンクで失敗した画像だけ XHR→Blob 再試行 ====== */
    async function hydrateImages(containerEl) {
      const imgs = Array.from(containerEl.querySelectorAll('img[data-filekey]'));
      if (!imgs.length) return;
  
      await Promise.all(imgs.map(async (imgEl) => {
        // 直表示できていれば何もしない
        const loaded = await new Promise(resolve => {
          if (imgEl.complete && imgEl.naturalWidth > 0) return resolve(true);
          const onLoad = () => { cleanup(); resolve(true); };
          const onError = () => { cleanup(); resolve(false); };
          const cleanup = () => {
            imgEl.removeEventListener('load', onLoad);
            imgEl.removeEventListener('error', onError);
          };
          imgEl.addEventListener('load', onLoad, { once: true });
          imgEl.addEventListener('error', onError, { once: true });
          if (imgEl.complete && imgEl.naturalWidth === 0) resolve(false);
        });
        if (loaded) return;
  
        // 失敗したものだけ再試行（XHR→Blob）
        const fileKey = imgEl.getAttribute('data-filekey');
        const url = fileEndpoint() + '?fileKey=' + encodeURIComponent(fileKey);
        try {
          const blob = await new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('GET', url, true);
            xhr.responseType = 'blob';
            xhr.withCredentials = true;
            xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
            xhr.onload = () => (xhr.status >= 200 && xhr.status < 300) ? resolve(xhr.response) : reject(new Error('HTTP ' + xhr.status));
            xhr.onerror = () => reject(new Error('network error'));
            xhr.send();
          });
  
          const objUrl = URL.createObjectURL(blob);
          imgEl.src = objUrl;
          // <a> の href は最初から設定済みなのでそのままでOK
        } catch (e) {
          console.error('画像ロード再試行も失敗:', e);
          // 最終フォールバック：画像を外し、テキストリンクは必ず効くようにしておく
          const a = imgEl.closest('a[data-filekey-link]');
          if (a) {
            const name = imgEl.getAttribute('alt') || 'ファイルを表示';
            a.textContent = name;
            a.href = url; // 念のため再設定
          }
          imgEl.remove();
        }
      }));
    }
  
    /** ====== メイン ====== */
    kintone.events.on('app.record.detail.show', async (event) => {
      try {
        const el = getSpaceEl();
        if (!el) return event;
  
        renderLoading();
  
        // アプリ97のレコード番号($id)をキーに使用
        const key = event.record.$id.value;
        const records = await fetchAllByKey(key);
  
        el.innerHTML = buildTableHtml(records);
        await hydrateImages(el); // ← 直リンクで失敗した画像を再試行
      } catch (e) {
        renderError(e);
      }
      return event;
    });
  
  })();

/**
 * カルテモーダルからの遷移時、karteTarget に応じて対象フィールドへスクロール
 * URL例: /k/97/show#record=2&karteTarget=billing
 */
(function () {
  'use strict';

  window.__karteJumpVersion = 'karte-jump-97-2026-07-17-v2';

  var KARTE_JUMP_STORAGE_KEY = 'karteJumpTarget';
  var jumpCompleted = false;
  var resolvedTarget = null;
  var targetResolved = false;

  var TARGET_FIELD_MAP = {
    billing: '請求先ご氏名',
    constructionSite: '現場場所',
    mailing: '文字列__複数行__1',
    commissionInfo: 'コミッション',
    commission: 'コミッション',
    introducer: '紹介元',
    introductionFee: '数値_28',
    orderAmount: '契約総額',
    grossProfit: '計算_32',
    salesReport: '営業担当者',
    constructionReport: 'HTML',
    constructionDetail: '_1_工事契約区分',
    worker: 'ルックアップ_17',
    floorPlan: '間取図',
    constructionHistory: '工事開始日_js',
    monitoring: '保証テーブル_js',
    siteMap: '現場地図',
    specialNotes: '文字列__複数行__0'
  };

  var RETRY_DELAYS_MS = [300, 600, 1000, 1500, 2200];

  function readKarteTargetFromUrl() {
    var params = new URLSearchParams(window.location.search);
    var target = params.get('karteTarget');
    if (target) return target;

    var hash = (window.location.hash || '').replace(/^#/, '');
    if (!hash) return null;

    var hashParams = new URLSearchParams(hash);
    return hashParams.get('karteTarget');
  }

  function readKarteTargetFromStorage() {
    try {
      return sessionStorage.getItem(KARTE_JUMP_STORAGE_KEY);
    } catch (error) {
      console.warn('[karte-jump] sessionStorage 読取失敗:', error);
      return null;
    }
  }

  function clearKarteTargetStorage() {
    try {
      sessionStorage.removeItem(KARTE_JUMP_STORAGE_KEY);
    } catch (error) {
      console.warn('[karte-jump] sessionStorage 削除失敗:', error);
    }
  }

  function getKarteTarget() {
    if (targetResolved) return resolvedTarget;

    resolvedTarget =
      readKarteTargetFromUrl() ||
      readKarteTargetFromStorage();

    targetResolved = true;
    return resolvedTarget;
  }

  function openAllCollapsedGroups() {
    document
      .querySelectorAll('.control-group-gaia-collapsed')
      .forEach(function (group) {
        var toggle =
          group.querySelector('.control-group-label-gaia') ||
          group.querySelector('.group-label-gaia');

        if (toggle) {
          toggle.click();
        } else {
          group.classList.remove('control-group-gaia-collapsed');
        }
      });
  }

  function openParentGroups(element) {
    if (!element) return;

    var group = element.closest('.control-group-gaia');
    while (group) {
      if (group.classList.contains('control-group-gaia-collapsed')) {
        var toggle =
          group.querySelector('.control-group-label-gaia') ||
          group.querySelector('.group-label-gaia');

        if (toggle) {
          toggle.click();
        } else {
          group.classList.remove('control-group-gaia-collapsed');
        }
      }

      group =
        group.parentElement &&
        group.parentElement.closest
          ? group.parentElement.closest('.control-group-gaia')
          : null;
    }
  }

  function findFieldElement(fieldCode) {
    if (!fieldCode) return null;

    try {
      if (
        kintone.app &&
        kintone.app.record &&
        typeof kintone.app.record.getFieldElement === 'function'
      ) {
        var apiElement = kintone.app.record.getFieldElement(fieldCode);
        if (apiElement) {
          return apiElement.closest('.control-gaia') || apiElement;
        }
      }
    } catch (error) {
      console.warn('[karte-jump] getFieldElement 失敗:', fieldCode, error);
    }

    var escapedCode =
      typeof CSS !== 'undefined' && CSS.escape
        ? CSS.escape(fieldCode)
        : fieldCode.replace(/["\\]/g, '\\$&');

    var selectors = [
      '[data-field-code="' + escapedCode + '"]',
      '[data-testid="field-' + escapedCode + '"]'
    ];

    var i;
    for (i = 0; i < selectors.length; i++) {
      var byAttr = document.querySelector(selectors[i]);
      if (byAttr) {
        return byAttr.closest('.control-gaia') || byAttr;
      }
    }

    var controls = document.querySelectorAll('.control-gaia');
    for (i = 0; i < controls.length; i++) {
      var ctrl = controls[i];
      var labelEl = ctrl.querySelector('.control-label-text-gaia');
      if (labelEl && labelEl.textContent.trim() === fieldCode) {
        return ctrl;
      }
    }

    return null;
  }

  function highlightElement(element) {
    if (!element) return;

    element.classList.add('karte-jump-highlight');
    setTimeout(function () {
      element.classList.remove('karte-jump-highlight');
    }, 2500);
  }

  function scrollToKarteTarget() {
    if (jumpCompleted) return;

    var target = getKarteTarget();
    if (!target) return;

    var fieldCode = TARGET_FIELD_MAP[target];
    if (!fieldCode) {
      console.warn('[karte-jump] 未対応の karteTarget:', target);
      clearKarteTargetStorage();
      return;
    }

    openAllCollapsedGroups();

    var element = findFieldElement(fieldCode);
    if (!element) {
      return;
    }

    openParentGroups(element);
    element = findFieldElement(fieldCode) || element;

    element.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });
    highlightElement(element);

    jumpCompleted = true;
    clearKarteTargetStorage();

    console.log('[karte-jump] スクロール完了:', target, fieldCode);
  }

  function warnIfJumpFailed() {
    if (jumpCompleted || !getKarteTarget()) return;

    var target = getKarteTarget();
    var fieldCode = TARGET_FIELD_MAP[target];
    console.warn(
      '[karte-jump] フィールド要素を取得できません:',
      target,
      fieldCode
    );
    clearKarteTargetStorage();
  }

  kintone.events.on('app.record.detail.show', function (event) {
    jumpCompleted = false;
    resolvedTarget = null;
    targetResolved = false;

    RETRY_DELAYS_MS.forEach(function (delayMs) {
      setTimeout(function () {
        try {
          scrollToKarteTarget();
        } catch (error) {
          console.warn('[karte-jump] スクロール処理で例外:', error);
        }
      }, delayMs);
    });

    setTimeout(warnIfJumpFailed, RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1] + 300);

    return event;
  });
})();
