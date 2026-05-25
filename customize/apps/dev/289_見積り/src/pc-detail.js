(function () {
    'use strict';
  
    // 詳細画面表示イベント（ログ用）
    kintone.events.on('app.record.detail.show', function (event) {
      console.log('pc-detail.js loaded');

      return event;
    });

   // =========================
    // 元:kintone 見積提示_文字サイズ・位置変更_R.js
    // ※詳細のみにネストしないこと。ネストしていたと印刷プレビューで print.show が未登録のままになる。
    // =========================
   
// app=213 追加用：計算_3の文字サイズ＆中央寄せ（画面/印刷 両対応）
(function () {
    'use strict';
  
    // 必要に応じて調整
    const FIELD_LABEL = '御見積金額_税込'; // 画面に出ているラベル名（わからなければこのままでOK）
    const FIELD_CODE  = '御見積金額_税込'; // フィールドコード（不明なら null にしても動作可）
    const FONT_SIZE   = '20px';   // 画面＆印刷の文字サイズ
    const TEXT_ALIGN  = 'center'; // 'left' | 'center' | 'right'
  
    // スタイル注入（!important で上書き）
    function ensureStyle() {
      if (document.getElementById('__calc3-style')) return;
      const style = document.createElement('style');
      style.id = '__calc3-style';
      style.textContent = `
  /* 値は環境により span.control-value-content-gaia に載る（御見積金額_税込） */
  .__calc3 .control-value-gaia,
  .__calc3 .control-value-content-gaia,
  .__calc3 .control-value-gaia span,
  .__calc3 .control-value-gaia input,
  .__calc3 .control-value-gaia textarea {
    text-align: ${TEXT_ALIGN} !important;
    display: block !important;
    font-size: ${FONT_SIZE} !important;
    line-height: 1.25 !important;
  }
  @media print {
    .__calc3 .control-value-gaia,
    .__calc3 .control-value-content-gaia,
    .__calc3 .control-value-gaia span,
    .__calc3 .control-value-gaia input,
    .__calc3 .control-value-gaia textarea {
      text-align: ${TEXT_ALIGN} !important;
      display: block !important;
      font-size: ${FONT_SIZE} !important;
      line-height: 1.25 !important;
    }
  }`;
      document.head.appendChild(style);
    }
  
    // ターゲットのフィールドルートを堅牢に探す（詳細/編集/印刷に対応）
    function findRoots() {
      const roots = new Set();
  
      // 1) API（使える画面なら最優先）
      try {
        if (FIELD_CODE && kintone.app?.record?.getFieldElement) {
          const el = kintone.app.record.getFieldElement(FIELD_CODE);
          if (el) roots.add(el.closest('.control-gaia') || el);
        }
      } catch(_) {}
  
      // 2) data属性
      if (FIELD_CODE) {
        document.querySelectorAll(`[data-field-code="${CSS.escape(FIELD_CODE)}"]`)
          .forEach(el => roots.add(el.closest('.control-gaia') || el));
        document.querySelectorAll(`[data-testid="field-${CSS.escape(FIELD_CODE)}"]`)
          .forEach(el => roots.add(el.closest('.control-gaia') || el));
      }
  
      // 3) ラベル名（印刷DOMでも拾える）
      document.querySelectorAll('.control-gaia').forEach(ctrl => {
        const label = (ctrl.querySelector('.control-label-gaia') || {}).innerText || '';
        if (label.trim() === FIELD_LABEL) roots.add(ctrl);
      });
  
      return Array.from(roots);
    }
  
    function applyOnce() {
      ensureStyle();
      const roots = findRoots();
      if (!roots.length) return;
  
      roots.forEach(root => {
        root.classList.add('__calc3');
  
        // 念のため値ノードへも直接インライン指定（他CSSに負けないように）
        const val = root.querySelector('.control-value-gaia') || root;
        const nodes = [...new Set([
          val,
          ...val.querySelectorAll('.control-value-content-gaia, span, input, textarea')
        ])];
        nodes.forEach(node => {
          if (!node || !node.style) return;
          node.style.setProperty('text-align', TEXT_ALIGN, 'important');
          node.style.setProperty('display', 'block', 'important');
          node.style.setProperty('font-size', FONT_SIZE, 'important');
          node.style.setProperty('line-height', '1.25', 'important');
          if (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA') {
            node.style.setProperty('width', '100%', 'important'); // 中央寄せを効かせる
          }
        });
      });
    }
  
    function applyWithRetries() {
      [0, 60, 160, 360].forEach(ms => setTimeout(applyOnce, ms));
    }
  
    // 主要表示イベントで適用（印刷画面含む）
    kintone.events.on(
      ['app.record.detail.show','app.record.edit.show','app.record.print.show'],
      ev => { applyWithRetries(); return ev; }
    );
  
    // DOM変化にも追従（軽め）
    let busy=false;
    const mo = new MutationObserver(() => {
      if (busy) return;
      busy = true;
      setTimeout(() => { busy = false; applyOnce(); }, 120);
    });
    const observeRoot = document.body || document.documentElement;
    mo.observe(observeRoot, { childList: true, subtree: true });

    // 詳細カスタマイズ読み込み時点で DOM に既に載っている環境へ（印刷のみ先に描画など）
    applyOnce();
    applyWithRetries();

  })();


     // =========================
    // 元:kintone 見積提示_枠消し+下線_R.js
    // =========================
    (() => {
        'use strict';
      
        // ① 枠を消したいフィールド（ドロップダウンや数値など）
        const noFrameFields = [
          '見積日','様','御中','営業所','税込み_税抜_js',
          '営業所住所','添付ファイル','営業担当者','調整金_js','お値引き_その他_js'
        ];
      
        // ② 枠消し＋下線を入れたいフィールド
        const underlineFields = [
          '顧客名_様','顧客名_御中','現場場所','支払条件',
          '御見積金額_税込','合計','消費税','税込み金額','備考','有効期限','工期','現場名'
        ];
      
        function getTargetsByCode(code) {
          const set = new Set();
          const el = kintone.app.record.getFieldElement(code);
          if (el) set.add(el);
      
          // フォールバック（テーマ差異・サブテーブル対策）
          document.querySelectorAll(
            `[data-field-code="${code}"],
             [data-kintone-field-code="${code}"],
             .control-gaia[data-field-code="${code}"]`
          ).forEach(n => set.add(n));
      
          return Array.from(set);
        }
      
        function markCellAncestor(node) {
          const cell = node.closest('td, th, .gaia-argoui-app-show-field, .subtable-td-gaia, .ocean-ui-table-td');
          if (cell) cell.classList.add('no-frame-cell');
        }
      
        // 枠消しクラスを付与
        function applyNoFrame(codeOrNode) {
          const nodes = typeof codeOrNode === 'string' ? getTargetsByCode(codeOrNode) : [codeOrNode];
          nodes.forEach(node => {
            node.classList.add('no-frame');
            markCellAncestor(node);
          });
        }
      
        // 下線は「値ラッパー」に付ける。なければフィールド要素に。
        function applyUnderline(code) {
          const nodes = getTargetsByCode(code);
          nodes.forEach(node => {
            // 枠も消したいので no-frame も同時に付与
            applyNoFrame(node);
      
            const valueNode =
              node.querySelector('.control-value-gaia, .value-gaia, .ocean-ui-field-value, .gaia-argoui-app-show-value') || node;
      
            valueNode.classList.add('underline-style');
            // 親セルにも no-frame（見た目の枠がセル側の場合の保険）
            markCellAncestor(valueNode);
          });
        }
      
        kintone.events.on(['app.record.detail.show','app.record.print.show'], (event) => {
          noFrameFields.forEach(applyNoFrame);
          underlineFields.forEach(applyUnderline);
          return event;
        });
      })();

        // =========================
    // 元:kintone 見積提示_お値引き非表示_R.js
    // =========================
// 「お値引き」フィールドを空または0のときは非表示にする
// 編集画面のみで動作
(function(){
    'use strict';
  
    const TOTAL_DISCOUNT_CODE = 'お値引き_その他_js';
    const LABEL_TEXT = 'お値引き'; // ラベル名で検索
  
    // お値引きフィールドの行全体を非表示にする
    function hideDiscountRow() {
      // すべての row-gaia を探す
      const rows = document.querySelectorAll('.row-gaia');
      console.log('row-gaia の数:', rows.length);
  
      for (const row of rows) {
        // この行内のすべてのテキストをチェック
        const allText = row.textContent || row.innerText || '';
        console.log('行のテキスト:', allText.substring(0, 50));
  
        // 「お値引き」を含むか（空白を無視）
        const normalized = allText.replace(/\s+/g, '');
        if (normalized.includes('お値引き')) {
          row.style.setProperty('display', 'none', 'important');
          console.log('お値引き行を非表示にしました:', row);
          return true;
        }
      }
  
      console.warn('お値引き行が見つかりませんでした');
      return false;
    }
  
    // お値引きフィールドの行全体を表示する
    function showDiscountRow() {
      const rows = document.querySelectorAll('.row-gaia');
  
      for (const row of rows) {
        const allText = row.textContent || row.innerText || '';
        const normalized = allText.replace(/\s+/g, '');
  
        if (normalized.includes('お値引き')) {
          row.style.setProperty('display', '', 'important');
          console.log('お値引き行を表示しました:', row);
          return true;
        }
      }
  
      return false;
    }
  
    // 値をチェックして表示/非表示を切り替え（詳細/印刷のみ）
    function toggleFieldVisibility(record) {
      const fieldValue = record[TOTAL_DISCOUNT_CODE]?.value;
      console.log('お値引きの値:', fieldValue);
  
      const num = parseFloat(fieldValue);
  
      // 空または0の場合は非表示
      if (!fieldValue || fieldValue === '' || num === 0 || isNaN(num)) {
        console.log('→ 非表示');
        hideDiscountRow();
      } else {
        console.log('→ 表示');
        showDiscountRow();
      }
    }
  
    // 編集画面では常に表示
    kintone.events.on(['app.record.create.show', 'app.record.edit.show'], function(ev) {
      setTimeout(() => showDiscountRow(), 200);
      return ev;
    });
  
    // 詳細/印刷画面でのみ、値に応じて非表示
    kintone.events.on(['app.record.detail.show', 'app.record.print.show'], function(ev) {
      setTimeout(() => toggleFieldVisibility(ev.record), 200);
      return ev;
    });
  
  })();
  

    
        // =========================
    // 元:kintone 見積提示_お値引き赤色（）_R.js
    // =========================
    (() => {
        'use strict';
      
        const FIELD_CODE = 'お値引き_その他_js';
      
        function getFieldContainers(code) {
          const set = new Set();
      
          const el = kintone.app.record.getFieldElement(code);
          if (el) set.add(el);
      
          document.querySelectorAll(
            `[data-field-code="${code}"],
             [data-kintone-field-code="${code}"],
             .control-gaia[data-field-code="${code}"]`
          ).forEach(elm => set.add(elm));
      
          return Array.from(set);
        }
      
        function findTargetNodes(code) {
          const results = [];
      
          getFieldContainers(code).forEach(container => {
            const row =
              container.closest('tr') ||
              container.closest('.row-gaia') ||
              container.closest('.control-gaia') ||
              container.parentElement;
      
            if (!row) return;
      
            const labelNode =
              row.querySelector('font') ||
              row.querySelector('.control-label-gaia') ||
              row.querySelector('.gaia-argoui-app-show-label') ||
              row.querySelector('label');
      
            const valueNode =
              row.querySelector('.control-value-content-gaia') ||
              row.querySelector('.control-value-gaia') ||
              row.querySelector('.value-gaia') ||
              row.querySelector('.ocean-ui-field-value') ||
              row.querySelector('.gaia-argoui-app-show-value');
      
            results.push({ labelNode, valueNode });
          });
      
          return results;
        }
      
        function cleanText(text) {
          return (text || '').replace(/[()（）]/g, '').trim();
        }
      
        function applyStyles(isPrint) {
          findTargetNodes(FIELD_CODE).forEach(({ labelNode, valueNode }) => {
            if (valueNode) {
              valueNode.textContent = cleanText(valueNode.textContent);
              valueNode.style.setProperty(
                'color',
                isPrint ? '#000000' : '#ff0000',
                'important'
              );
            }
      
            if (labelNode) {
              if (isPrint) {
                labelNode.style.setProperty('color', '#000000', 'important');
                if (labelNode.tagName && labelNode.tagName.toLowerCase() === 'font') {
                  labelNode.setAttribute('color', '#000000');
                }
              } else {
                labelNode.style.setProperty('color', '#ff0000', 'important');
                if (labelNode.tagName && labelNode.tagName.toLowerCase() === 'font') {
                  labelNode.setAttribute('color', '#ff0000');
                }
              }
            }
          });
        }
      
        kintone.events.on('app.record.detail.show', (event) => {
          setTimeout(() => applyStyles(false), 0);
          setTimeout(() => applyStyles(false), 300);
          return event;
        });
      
        kintone.events.on('app.record.print.show', (event) => {
          setTimeout(() => applyStyles(true), 0);
          setTimeout(() => applyStyles(true), 300);
          return event;
        });
      })();
  
  })();


  (function () {
    'use strict';
  
    // =========================
    // detail.js 本体
    // =========================
    kintone.events.on('app.record.detail.show', function (event) {
      console.log('pc-detail.js loaded');
  
      // ←ここはそのまま
      return event;
    });
  
  })();
  
  
  // =========================
  // ★ 調整金 非表示（ここは外に出す）
  // =========================
  (function () {
    'use strict';
  
    const LABEL_FIELD_CODE = '調整金';
    const VALUE_FIELD_CODE = '調整金_js';
  
    const EVENTS = [
      'app.record.detail.show',
      'app.record.print.show'
    ];
  
    function isEmptyOrZero(value) {
      if (!value) return true;
      const n = Number(String(value).replace(/,/g, ''));
      return !n;
    }
  
    function hideRow(keyword) {
      document.querySelectorAll('.row-gaia').forEach(row => {
        const text = row.textContent.replace(/\s+/g, '');
        if (text.includes(keyword)) {
          row.style.display = 'none';
        }
      });
    }
  
    function showRow(keyword) {
      document.querySelectorAll('.row-gaia').forEach(row => {
        const text = row.textContent.replace(/\s+/g, '');
        if (text.includes(keyword)) {
          row.style.display = '';
        }
      });
    }
  
    function toggle(record) {
      const val = record?.[VALUE_FIELD_CODE]?.value;
  
      if (isEmptyOrZero(val)) {
        hideRow('調整金');
      } else {
        showRow('調整金');
      }
    }
  
    kintone.events.on(EVENTS, function (event) {
      setTimeout(() => toggle(event.record), 100);
      setTimeout(() => toggle(event.record), 300);
      return event;
    });
  
  })();