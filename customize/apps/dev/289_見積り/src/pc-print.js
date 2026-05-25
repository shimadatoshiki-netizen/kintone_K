(function () {
    'use strict';
   /*
    統合元:
    - kintone 見積提示_印刷時文字列以降非表示.js
    - kintone 見積提示_印刷時文字列以降非表示_2.js
    - kintone 見積提示_押印切替ボタン.js
    - kintone 見積提示_印鑑位置_R.js
  */
    console.log('pc-print.js loaded');
  
    // =========================
    // 元: kintone 見積提示_印刷時文字列以降非表示.js
    // =========================
  
    (function () {
        'use strict';
      
        const SPLIT_FIELD = 'print_separator';
      
        /*** 1) 編集・新規・詳細で split フィールド自体を非表示 ***/
        kintone.events.on([
          'app.record.create.show',
          'app.record.edit.show',
          'app.record.detail.show'
        ], function (event) {
          try { kintone.app.record.setFieldShown(SPLIT_FIELD, false); } catch (e) {}
          return event;
        });
      
        /*** 2) 印刷プレビューでは split 以降を全て非表示（区切り自身も含む） ***/
        function flattenLayout(layout, out = []) {
          for (const block of layout) {
            switch (block.type) {
              case 'ROW':
                for (const col of block.fields) {
                  if (col.type === 'SUBTABLE') {
                    out.push(col.code);
                    for (const sub of col.fields) out.push(sub.code);
                  } else if (col.type === 'GROUP') {
                    if (col.layout) flattenLayout(col.layout, out);
                  } else if (col.code) {
                    out.push(col.code);
                  }
                }
                break;
              case 'GROUP':
                if (block.layout) flattenLayout(block.layout, out);
                break;
              case 'SUBTABLE':
                out.push(block.code);
                for (const sub of block.fields) out.push(sub.code);
                break;
              default:
                break;
            }
          }
          return out;
        }
      
        function hideFields(codes) {
          for (const code of codes) {
            try { kintone.app.record.setFieldShown(code, false); } catch (e) {}
          }
        }
      
        kintone.events.on('app.record.print.show', async function (event) {
          const app = kintone.app.getId();
          if (!app) return event;
      
          // 念のため区切り自身もまず非表示
          try { kintone.app.record.setFieldShown(SPLIT_FIELD, false); } catch (e) {}
      
          try {
            const res = await kintone.api(kintone.api.url('/k/v1/app/form/layout', true), 'GET', { app });
            const ordered = flattenLayout(res.layout || []);
            const splitIdx = ordered.indexOf(SPLIT_FIELD);
      
            if (splitIdx >= 0) {
              hideFields(ordered.slice(splitIdx)); // 区切り以降すべて（区切り自身含む）
            } else {
              // 保険：event.recordの順で
              const recordCodes = Object.keys(event.record || {});
              const idx = recordCodes.indexOf(SPLIT_FIELD);
              if (idx >= 0) hideFields(recordCodes.slice(idx));
            }
      
            // さらに保険：Split=59 指定があるなら 59番目以降も消す（0始まりで58以降）
            if (ordered.length >= 59) hideFields(ordered.slice(58));
          } catch (e) {
            // レイアウト取得失敗時の保険
            const recordCodes = Object.keys(event.record || {});
            const idx = recordCodes.indexOf(SPLIT_FIELD);
            if (idx >= 0) hideFields(recordCodes.slice(idx));
          }
      
          return event;
        });
      })();
        
  
    // =========================
    // 元: kintone 見積提示_印刷時文字列以降非表示_2.js
    // =========================
  
    (function () {
        'use strict';
      
        const EXACT_LABELS = new Set([
          '※以降は印刷画面で非表示',
          '●販売価格算出',
          '●諸雑費等 算出',
          '●粗利益/粗利益率 算出',
          '（コミッション無）',
          '（コミッション有）',
          '算出根拠：税抜きの売上－（人件費+紹介料+薬剤費+保険代+車代+ベイトシステム代+交通費+付属コミッション）×4％or10％or15％＝粗利',
          '粗利（円） ＝C−E',
          '粗利（円） ＝C−F',
          '粗利率（%） ＝（C−E） ÷ C × 100'
        ]);
        const ALLOWED_TAGS = new Set(['DIV','FONT','B','P','LABEL','TD','TH']);
        const norm = s => (s||'').replace(/\s+/g,' ').replace(/\u00A0/g,' ').replace(/\u3000/g,' ').trim();
      
        function allDocs() {
          const arr = [document];
          document.querySelectorAll('iframe').forEach(ifr=>{ try{ if(ifr.contentDocument) arr.push(ifr.contentDocument); }catch(e){} });
          return arr;
        }
      
        kintone.events.on('app.record.print.show', function (event) {
          let hidden = 0;
          allDocs().forEach(doc=>{
            doc.querySelectorAll('div, font, b, p, label, td, th').forEach(el=>{
              if (el.closest('[data-field-code]')) return;
              if (el.querySelector('[data-field-code]')) return;
              if (!ALLOWED_TAGS.has(el.tagName)) return;
      
              const text = norm(el.textContent);
              if (!text || !EXACT_LABELS.has(text)) return;
      
              // 要素単体のみ非表示（親を消さない）
              el.style.setProperty('display','none','important');
              hidden++;
            });
          });
          console.log('[K205 DEBUG] hidden labels (persist exact)=', hidden);
          return event;
        });
      })();
        
  
    // =========================
    // 元: kintone 見積提示_押印切替ボタン.js
    // =========================
  
    (function () {
        'use strict';
      
        const TARGET_LABEL_TEXT = '代表取締役　國方 浩二';
        const SEAL_ID = 'k205-seal-img';
        const SPACE_CODE = 'seal_button';
        const STATE_KEY = 'k205_seal_state'; // '1'=ON, '0'=OFF
      
        function normalize(s) {
          return (s || '')
            .replace(/\s+/g, ' ')
            .replace(/　/g, ' ')
            .trim();
        }
      
        function findElementByText(root, targetText) {
          const target = normalize(targetText);
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
          let node;
          while ((node = walker.nextNode())) {
            const t = normalize(node.textContent);
            if (t === target) return node;
          }
          return null;
        }
      
        function readState() {
          const v = sessionStorage.getItem(STATE_KEY);
          return (v === null) ? true : (v === '1');
        }
      
        function writeState(isOn) {
          sessionStorage.setItem(STATE_KEY, isOn ? '1' : '0');
        }
      
        function getSealEl() {
          return document.getElementById(SEAL_ID);
        }
      
        function applyPrintState(isOn) {
          const seal = getSealEl();
          if (!seal) return;
          seal.style.setProperty('display', isOn ? 'block' : 'none', 'important');
        }
      
        function clearPrintState() {
          const seal = getSealEl();
          if (!seal) return;
          seal.style.setProperty('display', 'none', 'important');
        }
      
        function attachSeal() {
          if (document.getElementById(SEAL_ID)) return true;
      
          const el = findElementByText(document.body, TARGET_LABEL_TEXT);
          if (!el) return false;
      
          el.classList.add('k205-seal-anchor');
      
          const seal = document.createElement('div');
          seal.id = SEAL_ID;
          seal.className = 'k205-seal-img';
      
          el.appendChild(seal);
          return true;
        }
      
        function setButtonStyle(btn, isOn) {
          btn.textContent = isOn ? '🟢 電子印：ON' : '⚪ 電子印：OFF';
          btn.style.padding = '6px 12px';
          btn.style.borderRadius = '6px';
          btn.style.cursor = 'pointer';
          btn.style.border = '1px solid #999';
          btn.style.background = isOn ? '#4CAF50' : '#ddd';
          btn.style.color = isOn ? '#fff' : '#000';
        }
      
        function mountPrintButton() {
          const space = kintone.app.record.getSpaceElement(SPACE_CODE);
          if (!space) return;
      
          space.innerHTML = '';
      
          let isOn = readState();
      
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'k205-seal-toggle-btn';
          setButtonStyle(btn, isOn);
      
          btn.addEventListener('click', function () {
            isOn = !isOn;
            writeState(isOn);
            applyPrintState(isOn);
            setButtonStyle(btn, isOn);
          });
      
          space.appendChild(btn);
        }
      
        function retryInit(maxTry, intervalMs) {
          let count = 0;
          const timer = setInterval(function () {
            count += 1;
      
            const attached = attachSeal();
            const spaceReady = !!kintone.app.record.getSpaceElement(SPACE_CODE);
      
            if (attached && spaceReady) {
              clearInterval(timer);
      
              const isOn = readState();
              mountPrintButton();
              applyPrintState(isOn);
            }
      
            if (count >= maxTry) {
              clearInterval(timer);
            }
          }, intervalMs);
        }
      
        kintone.events.on([
          'app.record.detail.show',
          'app.record.create.show',
          'app.record.edit.show'
        ], function (event) {
          const oldSeal = document.getElementById(SEAL_ID);
          if (oldSeal) oldSeal.remove();
      
          const space = kintone.app.record.getSpaceElement(SPACE_CODE);
          if (space) space.innerHTML = '';
      
          return event;
        });
      
        kintone.events.on('app.record.print.show', function (event) {
          retryInit(30, 300);
          return event;
        });
      
      })();
     // =========================
    // 元: kintone 見積提示_印鑑位置_R.js
    // =========================
    (function () {
        'use strict';
      
        const TARGET_LABEL_TEXT = '代表取締役　國方 浩二';
        const SEAL_ID = 'k205-seal-img';
      
        function normalize(s) {
          return (s || '')
            .replace(/\s+/g, ' ')
            .replace(/　/g, ' ')
            .trim();
        }
      
        function findElementByText(root, targetText) {
          const target = normalize(targetText);
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
          let node;
          while ((node = walker.nextNode())) {
            const t = normalize(node.textContent);
            if (t === target) return node;
          }
          return null;
        }
      
        function attachSeal() {
          if (document.getElementById(SEAL_ID)) return true;
      
          const el = findElementByText(document.body, TARGET_LABEL_TEXT);
          if (!el) return false;
      
          const anchor = el;
          anchor.classList.add('k205-seal-anchor');
      
          const seal = document.createElement('div');
          seal.id = SEAL_ID;
          seal.className = 'k205-seal-img';
      
          anchor.appendChild(seal);
          return true;
        }
      
        function retryAttach(maxTry, intervalMs) {
          let count = 0;
          const timer = setInterval(function () {
            count += 1;
            if (attachSeal() || count >= maxTry) {
              clearInterval(timer);
            }
          }, intervalMs);
        }
      
        // 印刷画面でだけ印鑑を生成
        kintone.events.on('app.record.print.show', function (event) {
          retryAttach(30, 300);
          return event;
        });
      
      })();

  })();

  (function () {
    'use strict';
  
    function normalize(s) {
      return (s || '')
        .replace(/\s+/g, ' ')
        .replace(/\u00A0/g, ' ')
        .replace(/\u3000/g, ' ')
        .trim();
    }
  
    const STATUS_TEXTS = [
      'ステータスの履歴',
      'ステータスの変更はありません。'
    ];
  
    function isStatusOnlyText(text) {
      const normalized = normalize(text);
      if (!normalized) return false;
  
      const removed = normalize(
        STATUS_TEXTS.reduce((acc, t) => acc.split(t).join(''), normalized)
      );
  
      return removed === '';
    }
  
    function hideStatusSection() {
      // 1) チェックボックス行を消す
      document.querySelectorAll('label').forEach((label) => {
        const text = normalize(label.textContent);
        if (text.includes('ステータスの履歴を印刷する')) {
          label.style.setProperty('display', 'none', 'important');
  
          const wrap =
            label.closest('div') ||
            label.parentElement;
  
          if (wrap && !wrap.querySelector('[data-field-code]')) {
            wrap.style.setProperty('display', 'none', 'important');
            wrap.style.setProperty('border', 'none', 'important');
            wrap.style.setProperty('border-top', 'none', 'important');
            wrap.style.setProperty('border-bottom', 'none', 'important');
          }
        }
      });
  
      // 2) ステータス履歴テキストを含む要素を探す
      document.querySelectorAll('div, span, p, b, h1, h2, h3, h4, h5, h6, td, th').forEach((el) => {
        const text = normalize(el.textContent);
  
        if (!STATUS_TEXTS.includes(text)) return;
        if (el.closest('[data-field-code]')) return;
  
        // テキスト自体を消す
        el.style.setProperty('display', 'none', 'important');
  
        // 3) 親の中で「ステータス文言しか持っていないブロック」を上にたどって消す
        let node = el.parentElement;
        let lastSafe = null;
  
        while (node && node !== document.body) {
          if (node.querySelector('[data-field-code]')) break;
  
          const nodeText = normalize(node.textContent);
          if (!nodeText) {
            lastSafe = node;
            node = node.parentElement;
            continue;
          }
  
          if (isStatusOnlyText(nodeText)) {
            lastSafe = node;
            node = node.parentElement;
            continue;
          }
  
          break;
        }
  
        if (lastSafe) {
          lastSafe.style.setProperty('display', 'none', 'important');
          lastSafe.style.setProperty('border', 'none', 'important');
          lastSafe.style.setProperty('border-top', 'none', 'important');
          lastSafe.style.setProperty('border-bottom', 'none', 'important');
          lastSafe.style.setProperty('margin', '0', 'important');
          lastSafe.style.setProperty('padding', '0', 'important');
          lastSafe.style.setProperty('height', '0', 'important');
          lastSafe.style.setProperty('min-height', '0', 'important');
        }
      });

      // 4) ステータス履歴テーブル自体を消す
document.querySelectorAll('table').forEach((table) => {
  const text = normalize(table.textContent);

  if (
    text.includes('日時') &&
    text.includes('作業した人') &&
    text.includes('ステータス')
  ) {
    table.style.setProperty('display', 'none', 'important');

    // 周囲の枠も消す
    let parent = table.parentElement;
    while (parent && parent !== document.body) {
      if (parent.querySelector('[data-field-code]')) break;

      parent.style.setProperty('border', 'none', 'important');
      parent.style.setProperty('margin', '0', 'important');
      parent.style.setProperty('padding', '0', 'important');

      parent = parent.parentElement;
    }
  }
});
    }
  
    kintone.events.on('app.record.print.show', function (event) {
      let count = 0;
      const timer = setInterval(() => {
        hideStatusSection();
        count += 1;
        if (count >= 30) {
          clearInterval(timer);
        }
      }, 200);
  
      return event;
    });
  })();
 
(function () {
  'use strict';

  /** 見積商品サブテーブル — フィールドコード（event.record と揃える） */
  var ESTIMATE_LINES_FIELD = '見積項目_T';

  /** この行数以上で「圧縮印刷」（html に .k289-print-layout--compact を付与） */
  var ESTIMATE_LINES_COMPACT_THRESHOLD = 6;

  /** 親 document と、印刷プレビュー等で載る可能性がある iframe をまとめる */
  function allPrintRoots() {
    var out = [document];
    document.querySelectorAll('iframe').forEach(function (ifr) {
      try {
        if (ifr.contentDocument) {
          out.push(ifr.contentDocument);
        }
      } catch (_e) {
        /* ignore */
      }
    });
    return out;
  }

  function getEstimateRowCount(event) {
    var sub = event && event.record && event.record[ESTIMATE_LINES_FIELD];
    var rows = sub && sub.value ? sub.value : [];
    return Array.isArray(rows) ? rows.length : 0;
  }

  /** イベントの行数だけを見て通常／圧縮を決定し、複数ドキュメントに同期（圧縮は CSS が html.k289-print-layout--compact 直下の table へ適用） */
  function syncEstimatePrintLayout(event) {
    var rowCount = getEstimateRowCount(event);
    var compact = rowCount >= ESTIMATE_LINES_COMPACT_THRESHOLD;

    allPrintRoots().forEach(function (doc) {
      try {
        doc.documentElement.classList.toggle('k289-print-layout--compact', compact);
      } catch (_e) {
        /* ignore */
      }
    });
  }

  kintone.events.on('app.record.print.show', function (event) {
    syncEstimatePrintLayout(event);

    /** 印刷用 iframe が後から増えるので、状態非表示処理と同程度にリトライ */
    var n = 0;
    var id = setInterval(function () {
      syncEstimatePrintLayout(event);
      n += 1;
      if (n >= 35) {
        clearInterval(id);
      }
    }, 220);

    return event;
  });
})();
(function () {
  'use strict';

  const HIDE_TEXTS = [
    '●粗利益/粗利益率 算出',
    '粗利（円） ＝C−E',
    '粗利（円） ＝C−F',
    '粗利率（%） ＝（C−E） ÷ C × 100'
  ];

  function normalize(s) {
    return (s || '')
      .replace(/\s+/g, ' ')
      .replace(/\u00A0/g, ' ')
      .replace(/\u3000/g, ' ')
      .trim();
  }

  function collapseProfitRows() {
    document.querySelectorAll('.row-gaia').forEach((row) => {
      const text = normalize(row.textContent);

      const matched = HIDE_TEXTS.some(t => text.includes(t));

      if (!matched) return;

      row.style.setProperty('display', 'none', 'important');
      row.style.setProperty('height', '0', 'important');
      row.style.setProperty('min-height', '0', 'important');
      row.style.setProperty('margin', '0', 'important');
      row.style.setProperty('padding', '0', 'important');
      row.style.setProperty('border', 'none', 'important');
      row.style.setProperty('overflow', 'hidden', 'important');
    });
  }

  kintone.events.on('app.record.print.show', function (event) {
    let count = 0;

    const timer = setInterval(() => {
      collapseProfitRows();

      count += 1;
      if (count >= 30) clearInterval(timer);
    }, 200);

    return event;
  });
})();

(function () {
  'use strict';

  const START_TEXTS = [
    '※以降は印刷画面で非表示',
    '●販売価格算出'
  ];

  function normalize(s) {
    return (s || '')
      .replace(/\s+/g, ' ')
      .replace(/\u00A0/g, ' ')
      .replace(/\u3000/g, ' ')
      .trim();
  }

  function removeRowsAfterPrintStopper() {
    const rows = [...document.querySelectorAll('.row-gaia')];

    const startIndex = rows.findIndex(row => {
      const text = normalize(row.textContent);
      return START_TEXTS.some(t => text.includes(t));
    });

    if (startIndex < 0) return;

    rows.slice(startIndex).forEach(row => {
      row.remove();
    });
  }

  kintone.events.on('app.record.print.show', function (event) {
    let count = 0;

    const timer = setInterval(() => {
      removeRowsAfterPrintStopper();

      count += 1;
      if (count >= 40) clearInterval(timer);
    }, 200);

    return event;
  });
})();