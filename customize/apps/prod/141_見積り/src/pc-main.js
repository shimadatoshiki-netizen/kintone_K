(function () {
    'use strict';
  
    (function () {
      // kintone 見積提示_文字黒色_R.js

      (() => {
        'use strict';
      
        /** ▼設定：実フィールドコードに置き換えOK（例はあなたの指定） ▼ */
        const USER_FIELDS   = ['営業担当者'];        // ユーザー選択のフィールドコード
        const LOOKUP_FIELDS = [];                    // レコード直下にあるルックアップがあれば追加（例: 'ルックアップ'）
      
        // サブテーブル内の対象（tableCode と 内側のフィールドコード配列）
        const SUBTABLES = [
          { table: '　', fields: ['　'] } // 例：テーブル配下のルックアップ_0
        ];
        /** ▲ここまで設定 ▲ */
      
        // フィールドコードから要素候補を取得（テーマ差異フォールバック込み）
        function nodesByCode(code) {
          const set = new Set();
          const el = kintone.app.record.getFieldElement(code);
          if (el) set.add(el);
          document.querySelectorAll(
            `[data-field-code="${code}"],
             [data-kintone-field-code="${code}"],
             .control-gaia[data-field-code="${code}"]`
          ).forEach(n => set.add(n));
          return Array.from(set);
        }
      
        // 値ラッパー（実際に文字が見える要素）を取得
        function getValueNode(node) {
          return (
            node.querySelector('.control-value-gaia, .value-gaia, .gaia-argoui-app-show-value, .ocean-ui-field-value') ||
            node
          );
        }
      
        // 指定フィールド（レコード直下）に .print-black-only を付与
        function addPrintBlackToField(code) {
          nodesByCode(code).forEach(node => {
            node.classList.add('print-black-only');
            getValueNode(node).classList.add('print-black-only');
          });
        }
      
        // サブテーブル内の指定フィールドに .print-black-only を付与
        function addPrintBlackInSubtable(tableCode, innerFieldCode) {
          document.querySelectorAll(
            `[data-field-code="${tableCode}"], [data-kintone-field-code="${tableCode}"]`
          ).forEach(tbl => {
            tbl.querySelectorAll(
              `[data-field-code="${innerFieldCode}"], [data-kintone-field-code="${innerFieldCode}"]`
            ).forEach(cell => {
              cell.classList.add('print-black-only');
              getValueNode(cell).classList.add('print-black-only');
            });
          });
        }
      
        // 詳細表示＆印刷画面でクラス付与（印刷時のみ色が変わる／通常表示は変わらない）
        kintone.events.on(['app.record.detail.show', 'app.record.print.show'], (e) => {
          USER_FIELDS.forEach(addPrintBlackToField);
          LOOKUP_FIELDS.forEach(addPrintBlackToField);
          SUBTABLES.forEach(({table, fields}) => fields.forEach(f => addPrintBlackInSubtable(table, f)));
          return e;
        });
      })();
      
    })();
  
    (function () {
      // kintone 見積提示_入力値同期編集不可（見積作成）_R.js
      /*
 * K205 見積提示×見積作成 統合・同期（lookup表示→文字列コピー版）
 * - ★側（編集可） => 相方（自動同期/編集不可）
 * - サブテーブルの行挿入/並べ替え/削除も「同じ位置」でミラー
 * - 相方テーブルの最初の1行をテンプレートとして利用
 */

(function () {
    'use strict';
  
    /** ===== 設定 ===== */
    const FIELD_PAIRS_SINGLE = [
    { src: 'お値引き_その他_js', dst: 'お値引き_その他_C_js' },               // 数値同期（編集不可）
    { src: '調整金_js', dst: '調整金_C_js' },               // 数値同期（編集不可）
      // もし単票でも lookup表示→文字列 をやりたい場合は下記のように追加
      // { src: '（★側のルックアップ出力）', dst: '（相方の文字列1行）' },
    ];
  
    const TABLE_SRC = '見積項目_T';      // ★：見積作成テーブル
    const TABLE_DST = '販売価格算出_T';    // 相方：販売価格計算テーブル
  
    // サブテーブル内：lookup表示テキストを文字列へコピー、数量/単位もコピー
    const FIELD_PAIRS_IN_TABLE = [
    { src: '商品名_見積_inT_js', dst: '商品名_販売_inT_js' }, // ここをあなたの出力先コードに
      { src: '項目_販売_inT_js',          dst: '項目_販売_inT_js' },         // 数量
      { src: '数量_見積_inT_js',          dst: '数量_販売_inT_js' },         // 数量
      { src: '単価_見積_inT_js',          dst: '単価_販売_inT_js' },         // 数量
      { src: '値引き値_見積_inT_js',          dst: '値引き値_販売_inT' },         // 数量
      { src: '単位_見積_inT_js',   dst: '単位_販売_inT_js' }, // 単位
    ];
  
    /** ===== ユーティリティ ===== */
    const log = (...a) => console.log('[K205 SYNC]', ...a);
  
    // これに置換
  const disableField = (record, code) => {
    if (record[code]) record[code].disabled = true;  // 存在チェックのみでOK
  };
  
  
    const emptyValueFor = (f) => {
      if (!f) return '';
      if (Array.isArray(f.value)) return [];
      switch (f.type) { default: return ''; }
    };
  
    const cloneBlankRow = (templateRow) => {
      const newRow = { id: null, value: {} };
      const tv = templateRow.value || {};
      Object.keys(tv).forEach((code) => {
        const f = tv[code];
        newRow.value[code] = { ...f, value: emptyValueFor(f) };
      });
      return newRow;
    };
  
    const syncSingles = (record) => {
      FIELD_PAIRS_SINGLE.forEach(({ src, dst }) => {
        if (record[src] && record[dst]) record[dst].value = record[src].value;
      });
    };
  
    // ★表 => 相方表：並び・行数を完全ミラーで再構築
    const rebuildDstTable = (record) => {
      const srcTbl = record[TABLE_SRC];
      const dstTbl = record[TABLE_DST];
      if (!srcTbl || !dstTbl) return;
  
      const template = dstTbl.value[0];
      if (!template) {
        log('同期先テーブルにテンプレート行がありません。最初の1行を手で追加してください。');
        return;
      }
  
      const newRows = srcTbl.value.map(() => cloneBlankRow(template));
  
      // 指定ペアだけ値をコピー（lookup表示→文字列もここでOK）
      srcTbl.value.forEach((srcRow, i) => {
        const dstRow = newRows[i];
        FIELD_PAIRS_IN_TABLE.forEach(({ src, dst }) => {
          const sf = srcRow.value[src];
          const df = dstRow.value[dst];
          if (sf && df) df.value = sf.value;
        });
      });
  
      dstTbl.value = newRows;
    };
  
    const hardenDestinations = (record) => {
      FIELD_PAIRS_SINGLE.forEach(({ dst }) => disableField(record, dst));
      const dstTbl = record[TABLE_DST];
      if (dstTbl) {
        dstTbl.value.forEach((row) => {
          FIELD_PAIRS_IN_TABLE.forEach(({ dst }) => {
            if (row.value[dst]) row.value[dst].disabled = true;
          });
        });
      }
    };
  
    /** ===== イベント登録 ===== */
    const showHandlers = ['app.record.create.show', 'app.record.edit.show'];
    const submitHandlers = ['app.record.create.submit', 'app.record.edit.submit'];
    const changeHandlers = [
      ...FIELD_PAIRS_SINGLE.map(p => `app.record.create.change.${p.src}`),
      ...FIELD_PAIRS_SINGLE.map(p => `app.record.edit.change.${p.src}`),
      ...FIELD_PAIRS_IN_TABLE.map(p => `app.record.create.change.${p.src}`),
      ...FIELD_PAIRS_IN_TABLE.map(p => `app.record.edit.change.${p.src}`),
      `app.record.create.change.${TABLE_SRC}`,
      `app.record.edit.change.${TABLE_SRC}`,
    ];
  
    kintone.events.on(showHandlers, (event) => {
      const record = event.record;
      syncSingles(record);
      rebuildDstTable(record);
      hardenDestinations(record);
      log('show/init rebuilt & synced (lookup→text)');
      return event;
    });
  
    kintone.events.on(changeHandlers, (event) => {
      const record = event.record;
      syncSingles(record);
      rebuildDstTable(record);
      hardenDestinations(record);
      log('change rebuilt & synced (lookup→text)');
      return event;
    });
  
    kintone.events.on(submitHandlers, (event) => {
      const record = event.record;
      syncSingles(record);
      rebuildDstTable(record);
      hardenDestinations(record);
      log('submit rebuilt & synced (lookup→text)');
      return event;
    });
  })();
  
    })();
  
    (function () {
      // kintone 見積提示_見積作成_ドロップダウン数値化_R.js

      (function() {
        'use strict';
      
        // --- 設定ここから ---
      
        const CONFIG = {
          // 1. 値の元となる「ドロップダウン」フィールドのフィールドコード
          SOURCE_DROPDOWN_FIELD: 'ドロップダウン_11',
      
          // 2. 変換した数値を格納する、裏側の「数値」フィールドのフィールドコード
          DEST_NUMBER_FIELD: '数値_23'
        };
      
        // --- 設定ここまで ---
      
      
        /**
         * ドロップダウンの値を数値に変換し、フィールドを非表示にするメインの関数
         */
        function processFields() {
          const eventObj = kintone.app.record.get();
          const record = eventObj.record;
      
          const dropdownField = record[CONFIG.SOURCE_DROPDOWN_FIELD];
          const numberField = record[CONFIG.DEST_NUMBER_FIELD];
      
          if (!dropdownField || !numberField) {
            console.error('エラー: 設定されたフィールドコードが見つかりません。JavaScriptの設定と実際のフィールドコードが一致しているか確認してください。');
            return;
          }
      
          // --- 1. 値の変換処理 ---
          const dropdownValue = dropdownField.value;
          let numericValue = null;
      
          if (dropdownValue) {
            const sanitizedValue = String(dropdownValue).replace(/,/g, '');
            const parsedValue = parseFloat(sanitizedValue);
            if (!isNaN(parsedValue)) {
              numericValue = parsedValue;
            }
          }
      
          // 値が変更された場合のみ、レコードの値を更新
          if (String(numberField.value || '') !== String(numericValue || '')) {
            numberField.value = numericValue;
            kintone.app.record.set(eventObj);
          }
          
          // --- 2. フィールドの非表示処理 ---
          // kintoneの標準APIを使い、フィールド全体（項目名と入力欄）を非表示にします。
          kintone.app.record.setFieldShown(CONFIG.DEST_NUMBER_FIELD, false);
        }
      
      
        // --- イベントハンドラーの登録 ---
      
        // レコード作成・編集画面、およびドロップダウン変更時のイベント
        const createEditEvents = [
          'app.record.create.show',
          'app.record.edit.show',
          `app.record.create.change.${CONFIG.SOURCE_DROPDOWN_FIELD}`,
          `app.record.edit.change.${CONFIG.SOURCE_DROPDOWN_FIELD}`
        ];
      
        kintone.events.on(createEditEvents, function(event) {
          // 画面の描画処理が終わった後に実行するため、setTimeoutを使用します。
          setTimeout(processFields, 0);
          return event;
        });
      
        // ★★★ 新規追加 ★★★
        // レコード詳細画面の表示イベント
        const detailShowEvent = 'app.record.detail.show';
        kintone.events.on(detailShowEvent, function(event) {
          // 詳細画面では、フィールドを非表示にする処理だけを実行します。
          kintone.app.record.setFieldShown(CONFIG.DEST_NUMBER_FIELD, false);
          return event;
        });
      
      })();
      
    })();

    (function () {
        // kintone 見積提示_コミッション_ドロップダウン数値化.js

        (function() {
            'use strict';
          
            // --- 設定ここから ---
          
            const CONFIG = {
              // 1. 値の元となる「ドロップダウン」フィールドのフィールドコード
              SOURCE_DROPDOWN_FIELD: 'コミッション率_js',
          
              // 2. 変換した数値を格納する、裏側の「数値」フィールドのフィールドコード
              DEST_NUMBER_FIELD: 'コミッション率_計算用_js'
            };
          
            // --- 設定ここまで ---
          
          
            /**
             * ドロップダウンの値を数値に変換し、フィールドを非表示にするメインの関数
             */
            function processFields() {
              const eventObj = kintone.app.record.get();
              const record = eventObj.record;
          
              const dropdownField = record[CONFIG.SOURCE_DROPDOWN_FIELD];
              const numberField = record[CONFIG.DEST_NUMBER_FIELD];
          
              if (!dropdownField || !numberField) {
                console.error('エラー: 設定されたフィールドコードが見つかりません。JavaScriptの設定と実際のフィールドコードが一致しているか確認してください。');
                return;
              }
          
              // --- 1. 値の変換処理 ---
              const dropdownValue = dropdownField.value;
              let numericValue = null;
          
              if (dropdownValue) {
                const sanitizedValue = String(dropdownValue).replace(/,/g, '');
                const parsedValue = parseFloat(sanitizedValue);
                if (!isNaN(parsedValue)) {
                  numericValue = parsedValue;
                }
              }
          
              // 値が変更された場合のみ、レコードの値を更新
              if (String(numberField.value || '') !== String(numericValue || '')) {
                numberField.value = numericValue;
                kintone.app.record.set(eventObj);
              }
              
              // --- 2. フィールドの非表示処理 ---
              // kintoneの標準APIを使い、フィールド全体（項目名と入力欄）を非表示にします。
              kintone.app.record.setFieldShown(CONFIG.DEST_NUMBER_FIELD, false);
            }
          
          
            // --- イベントハンドラーの登録 ---
          
            // レコード作成・編集画面、およびドロップダウン変更時のイベント
            const createEditEvents = [
              'app.record.create.show',
              'app.record.edit.show',
              `app.record.create.change.${CONFIG.SOURCE_DROPDOWN_FIELD}`,
              `app.record.edit.change.${CONFIG.SOURCE_DROPDOWN_FIELD}`
            ];
          
            kintone.events.on(createEditEvents, function(event) {
              // 画面の描画処理が終わった後に実行するため、setTimeoutを使用します。
              setTimeout(processFields, 0);
              return event;
            });
          
            // ★★★ 新規追加 ★★★
            // レコード詳細画面の表示イベント
            const detailShowEvent = 'app.record.detail.show';
            kintone.events.on(detailShowEvent, function(event) {
              // 詳細画面では、フィールドを非表示にする処理だけを実行します。
              kintone.app.record.setFieldShown(CONFIG.DEST_NUMBER_FIELD, false);
              return event;
            });
          
          })();
          
      })();
    
      (function () {
        // kintone 見積提示_工事管理へテーブルコピー_R.js

        (function() {
            'use strict';
          
            // --- 設定 ---
            const CONFIG = {
              // コピー先アプリ（工事管理）
              DEST_APP_ID: 97,
          
              // 見積提示アプリ側の「工事ID」フィールドコード（数値）
              SOURCE_ID_FIELD: '工事ID',
          
              // 工事管理アプリ側の「工事ID」フィールドコード（レコード番号）
              DEST_ID_FIELD: '工事ID',
          
              // ▼テーブル外のコピー（不要なら {} のままでOK）
              //   key: 見積提示側フィールドコード, value: 工事管理側フィールドコード
              SINGLE_FIELDS_MAP: {
               'お値引き_その他_js': '数値_0',
                '紹介料': '数値_23',
                '交通費': '数値_24',
                'コミッション率_js': 'コミッション率_予_js',
                'コミッション_手入力': 'コミッション_手入力_予'
              },
          
              // ▼テーブルのマッピング（1つの元テーブル → 複数の先テーブル）
              STATIC_TABLE_MAPS: [
                {
                  // 見積提示アプリ側のテーブルフィールドコード
                  SOURCE: '見積項目_T', // ★見積の明細テーブルのフィールドコード
          
                  // コピー先（工事管理側）のテーブルと項目対応
                  DESTS: [
                    {
                      // 工事管理側：予定テーブル（スナップショット・編集不可）
                      DEST: '施工点検内訳_予定_T',
                      FIELDS_MAP: {
                        // key: 見積提示テーブル側フィールドコード
                        // value: 工事管理テーブル内フィールドコード（予定用）
                        '商品名_見積_inT_js': '商品名_予_inT',        // 商品名（予定：文字列）
                        '説明文_見積_inT_js': '説明文_予_inT',      // 説明文（予定）
                        '単価_見積_inT_js': '単価_予_inT',                   // 単価（予定）
                        '数量_見積_inT_js': '数量_予_inT',                   // 数量（予定）
                        '単位_見積_inT_js': '単位_予_inT',          // 単位（予定）
                        '値引き値_見積_inT_js': '値引き値_予_inT'                // 値引き（予定）
                      }
                    },
                    {
                      // 工事管理側：実績テーブル（編集可）
                      DEST: '施工点検内訳_実績_T',
                      FIELDS_MAP: {
                        // 実績テーブル側は「表示用フィールド」にコピーする
                        // （lookupフィールド 商品ID_LU_inT などにはJSからは触らない）
                        '商品名_見積_inT_js': '商品名_inT',           // 商品名（実績）
                        '説明文_見積_inT_js': '説明文_inT',         // 説明文（実績）
                        '単価_見積_inT_js': '単価_inT',                      // 単価（実績）
                        '数量_見積_inT_js': '数量_inT',                      // 数量（実績）
                        '単位_見積_inT_js': '単位_inT',             // 単位（実績）
                        '値引き値_見積_inT_js': '値引き値_inT'                   // 値引き（実績）
                      }
                    }
                  ]
                }
              ],

              // 原価計算テーブル：ラベル一致で 97 の _T と _T2 へコピー
              // 例: 材料費計算_T → 材料費計算_T / 材料費計算_T2
              COST_TABLE_BASES: [
                '材料費計算_T',
                '人件費計算_T',
                '保険代計算_T',
                '薬剤代計算_T',
                '車代計算_T',
                'ベイトシステム代計算_T',
                '付属手当計算_T'
              ]
            };

            const NON_COPYABLE_FIELD_TYPES = new Set([
              'CALC',
              'FILE',
              'REFERENCE_TABLE',
              'GROUP',
              'CATEGORY',
              'STATUS',
              'STATUS_ASSIGNEE',
              'RECORD_NUMBER',
              'CREATOR',
              'CREATED_TIME',
              'MODIFIER',
              'UPDATED_TIME',
              'LINK'
            ]);

            const formFieldsCacheByApp = {};

            function fetchFormFields(appId) {
              if (formFieldsCacheByApp[appId]) {
                return Promise.resolve(formFieldsCacheByApp[appId]);
              }
              return kintone.api(kintone.api.url('/k/v1/app/form/fields', true), 'GET', {
                app: appId
              }).then(function(resp) {
                formFieldsCacheByApp[appId] = resp.properties || {};
                return formFieldsCacheByApp[appId];
              });
            }

            function buildFieldsMapByLabel(srcTableDef, destTableDef) {
              if (!srcTableDef || !destTableDef) {
                return null;
              }

              const destByLabel = {};
              Object.keys(destTableDef.fields || {}).forEach(function(destCode) {
                const fieldDef = destTableDef.fields[destCode];
                // CALC等は除外。ルックアップはキー値を書けば参照解決されるため許可
                // （97の登録単価は原価マスタ / genka_lookup_name・重複禁止済み想定）
                if (!fieldDef || NON_COPYABLE_FIELD_TYPES.has(fieldDef.type)) {
                  return;
                }
                if (fieldDef.label) {
                  destByLabel[fieldDef.label] = destCode;
                }
              });

              const fieldsMap = {};
              Object.keys(srcTableDef.fields || {}).forEach(function(srcCode) {
                const fieldDef = srcTableDef.fields[srcCode];
                if (!fieldDef || NON_COPYABLE_FIELD_TYPES.has(fieldDef.type)) {
                  return;
                }
                const destCode = destByLabel[fieldDef.label];
                if (destCode) {
                  fieldsMap[srcCode] = destCode;
                }
              });

              return Object.keys(fieldsMap).length ? fieldsMap : null;
            }

            function buildCostTableMaps(sourceFormProps, destFormProps) {
              const maps = [];

              CONFIG.COST_TABLE_BASES.forEach(function(base) {
                const srcDef = sourceFormProps[base];
                if (!srcDef || srcDef.type !== 'SUBTABLE') {
                  return;
                }

                const dests = [];
                [base, base + '2'].forEach(function(destCode) {
                  const destDef = destFormProps[destCode];
                  const fieldsMap = buildFieldsMapByLabel(srcDef, destDef);
                  if (fieldsMap) {
                    dests.push({
                      DEST: destCode,
                      FIELDS_MAP: fieldsMap
                    });
                  }
                });

                if (dests.length) {
                  maps.push({
                    SOURCE: base,
                    DESTS: dests
                  });
                }
              });

              return maps;
            }

            function buildAllTableMaps(sourceFormProps, destFormProps) {
              return CONFIG.STATIC_TABLE_MAPS.concat(
                buildCostTableMaps(sourceFormProps, destFormProps)
              );
            }
          
            // --- 工事管理側のレコード取得（工事ID＝レコード番号で検索） ---
            function fetchDestRecordById(idValue) {
              const query = CONFIG.DEST_ID_FIELD + ' = ' + idValue;
              const params = {
                app: CONFIG.DEST_APP_ID,
                query: query
              };
              return kintone.api(kintone.api.url('/k/v1/records', true), 'GET', params)
                .then(function(resp) {
                  if (resp.records && resp.records.length > 0) {
                    return resp.records[0];
                  }
                  return null;
                });
            }
          
            // --- テーブル複製ロジック ---
            function buildTablesFromSource(sourceRecord, tableMaps) {
              const destTables = {};
          
              tableMaps.forEach(function(map) {
                const srcTableCode = map.SOURCE;
                const srcTable = sourceRecord[srcTableCode];
                if (!srcTable || !Array.isArray(srcTable.value)) {
                  return;
                }
          
                const srcRows = srcTable.value;
          
                map.DESTS.forEach(function(destConf) {
                  const destTableCode = destConf.DEST;
                  const fieldsMap = destConf.FIELDS_MAP;
                  const destRows = [];
          
                  srcRows.forEach(function(srcRow) {
                    const newRow = { value: {} };
          
                    Object.keys(fieldsMap).forEach(function(srcFieldCode) {
                      const destFieldCode = fieldsMap[srcFieldCode];
                      const srcField = srcRow.value[srcFieldCode];
                      if (!srcField) return;
          
                      newRow.value[destFieldCode] = {
                        value: srcField.value
                      };
                    });
          
                    destRows.push(newRow);
                  });
          
                  destTables[destTableCode] = destRows;
                });
              });
          
              return destTables;
            }
          
            // --- コピー用レコード組み立て（更新用のみ使用） ---
            function buildRecordForUpdate(destRecord, sourceRecord, tableMaps) {
              const record = {};
          
              // 工事ID（レコード番号）はシステム項目なので更新しない！
              // const idValue = sourceRecord[CONFIG.SOURCE_ID_FIELD].value;
              // record[CONFIG.DEST_ID_FIELD] = { value: idValue };
          
              // テーブル外の項目コピー
              Object.keys(CONFIG.SINGLE_FIELDS_MAP).forEach(function(srcCode) {
                const destCode = CONFIG.SINGLE_FIELDS_MAP[srcCode];
                const srcField = sourceRecord[srcCode];
                if (!srcField) return;
                record[destCode] = { value: srcField.value };
              });
          
              // テーブルのコピー（予定・実績とも上書き）
              const destTables = buildTablesFromSource(sourceRecord, tableMaps);
              Object.keys(destTables).forEach(function(tableCode) {
                record[tableCode] = {
                  value: destTables[tableCode]
                };
              });
          
              return record;
            }
          
            // --- 画面にボタン追加（見積提示アプリ 詳細画面） ---
            kintone.events.on('app.record.detail.show', function(event) {
              const record = event.record;
          
              // 既にボタンがあれば追加しない
              if (document.getElementById('copy_data_to_kouji_button')) return;
          
              const button = document.createElement('button');
              button.id = 'copy_data_to_kouji_button';
              button.innerText = '工事管理アプリへデータコピー';
              button.className = 'kintoneplugin-button-normal';
          
              button.onclick = function() {
                const current = kintone.app.record.get();
                const sourceRecord = current && current.record ? current.record : record;
                const sourceIdField = sourceRecord[CONFIG.SOURCE_ID_FIELD];
                if (!sourceIdField || !sourceIdField.value) {
                  alert('「' + CONFIG.SOURCE_ID_FIELD + '」が未入力です。');
                  return;
                }
          
                const idValue = sourceIdField.value; // 見積側の工事ID（数値）
                button.disabled = true;
          
                const sourceAppId = kintone.app.getId();
                Promise.all([
                  fetchDestRecordById(idValue),
                  fetchFormFields(sourceAppId),
                  fetchFormFields(CONFIG.DEST_APP_ID)
                ])
                  .then(function(results) {
                    const destRecord = results[0];
                    const sourceFormProps = results[1];
                    const destFormProps = results[2];
                    const tableMaps = buildAllTableMaps(sourceFormProps, destFormProps);

                    if (!destRecord) {
                      alert(
                        '工事管理アプリに、工事ID（レコード番号）「' +
                        idValue +
                        '」のレコードが存在しません。\n' +
                        '先に工事管理アプリ側で該当レコードを作成してください。'
                      );
                      button.disabled = false;
                      return null;
                    }
          
                    // 既存レコードを更新
                    const putBody = {
                      app: CONFIG.DEST_APP_ID,
                      id: destRecord.$id.value,
                      record: buildRecordForUpdate(destRecord, sourceRecord, tableMaps)
                    };
                    return kintone.api(kintone.api.url('/k/v1/record', true), 'PUT', putBody);
                  })
                  .then(function(resp) {
                    if (!resp) return; // 上でnull返却した場合
          
                    alert('工事管理アプリのデータを更新しました。');
                    button.disabled = false;
                  })
                  .catch(function(err) {
                    console.error(err);
                    alert('更新に失敗しました。コンソールを確認してください。');
                    button.disabled = false;
                  });
              };
          
              kintone.app.record.getHeaderMenuSpaceElement().appendChild(button);
              return event;
            });
          })();
          
      })();
    
      (function () {
        // kintone 見積提示_テーブル内_BtoBC区分_R.js

        (function() {
            'use strict';

            var FIELD = {
              tradeType: 'BtoB_BtoC',
              table: '見積項目_T',
              unitPriceB2B: '単価_BtoB_hid',
              unitPriceB2C: '単価_BtoC_hid',
              unitPriceDisplay: '単価_見積_inT_js'
            };

            var PRODUCT_LOOKUP = '商品名_見積_inT_js';
            /** @type {number|null} 商品名変更直後〜裏単価反映までの行（ルックアップ取得行の目印） */
            var pendingUnitPriceRowIndex = null;
            /**
             * 商品名（ルックアップ）を変えた行だけ、「既に単価表示に値がある」場合でも裏単価で差し替えてよい。
             * （クリア→別商品の再ルック時に、前回単価が残って上書きされない問題への対処）
             * 単価欄のみ手入力した行はフラグが立たないので従来どおり維持される。
             * @type {number|null}
             */
            var allowHiddenOverwriteRowIndex = null;

            /** 画面上の商品名状態（イベント間で比較し、変更行インデックス推定に使う） */
            var lastProductNamesSnapshot = null;

            function snapshotProductNames(record) {
              var tbl = record[FIELD.table] && record[FIELD.table].value;
              var a = [];

              if (!tbl) return a;

              for (var p = 0; p < tbl.length; p++) {
                var fv = tbl[p].value && tbl[p].value[PRODUCT_LOOKUP];
                var raw = fv ? fv.value : null;

                if (raw === null || raw === undefined) {
                  a.push('');
                } else {
                  a.push(String(raw).trim());
                }
              }

              return a;
            }

            function gatherChangedProductNameRowIndices(record, prevSnap) {
              var cur = snapshotProductNames(record);

              if (!prevSnap || prevSnap.length !== cur.length) {
                return [];
              }

              var diff = [];
              for (var i = 0; i < cur.length; i++) {
                if ((prevSnap[i] || '') !== (cur[i] || '')) {
                  diff.push(i);
                }
              }

              return diff;
            }

            function isProductNameEmpty(rowValue) {
              if (!rowValue) return true;
              var f = rowValue[PRODUCT_LOOKUP];
              if (!f) return true;
              var val = f.value;

              if (val === null || val === undefined) {
                return true;
              }

              return String(val).trim() === '';
            }

            /**
             * 商品名が空の行では表示単価を残さない（ルックアップクリア後に DOM が古い単価のまま残るのを除去）。
             * @returns {boolean} record を書き換えたら true（set 再反映用）
             */
            function repairDisplayUnitPricesWhereNoProduct(record) {
              var tbl = record[FIELD.table] && record[FIELD.table].value;
              if (!tbl || !Array.isArray(tbl)) {
                return false;
              }

              var mutated = false;
              var r = 0;

              while (r < tbl.length) {
                var v = tbl[r].value;

                if (v && isProductNameEmpty(v)) {
                  var ud = v[FIELD.unitPriceDisplay];

                  if (
                    ud &&
                    ud.value !== null &&
                    ud.value !== undefined &&
                    ud.value !== ''
                  ) {
                    ud.value = null;
                    ud.value = '';
                    mutated = true;
                  }
                }

                r += 1;
              }

              return mutated;
            }

            /**
             * ルックアップクリア／別商品に差し替え時に、前回単価が残らないよう表示単価を空にする。
             * ※裏単価は kintone がコピーするので、空にしたあと hidden change / 遅延同期で再反映する。
             */
            function clearDisplayUnitPrice(record, rowIndex) {
              var tbl = record[FIELD.table] && record[FIELD.table].value;
              if (!tbl || !tbl[rowIndex] || !tbl[rowIndex].value) {
                return;
              }

              var fld = tbl[rowIndex].value[FIELD.unitPriceDisplay];
              if (!fld) {
                return;
              }

              fld.value = null;
              fld.value = '';
            }

            /**
             * サブテーブル内フィールドの change では changes.rowIndex が無く、
             * changes.row に id / index だけ付くケースがある（裏単価の change で顕在化しやすい）。
             */
            function resolveChangedSubtableRowIndex(event) {
              var ch = event.changes;
              if (!ch) return null;

              if (ch.rowIndex !== null && ch.rowIndex !== undefined) {
                return ch.rowIndex;
              }

              var row = ch.row;
              if (row !== null && row !== undefined) {
                if (typeof row === 'number' && Number.isFinite(row)) {
                  return row;
                }
                if (typeof row.index === 'number') {
                  return row.index;
                }
                if (typeof row.rowIndex === 'number') {
                  return row.rowIndex;
                }

                var id = row.id;
                if (id !== null && id !== undefined && event.record) {
                  var table = event.record[FIELD.table] && event.record[FIELD.table].value;
                  if (table && Array.isArray(table)) {
                    for (var i = 0; i < table.length; i++) {
                      if (table[i].id === id) {
                        return i;
                      }
                    }
                  }
                }
              }

              return null;
            }

            /**
             * rowIndex が取得できないとき、単価空欄×裏単価ありの行を探す（優先は pending）。
             */
            function findRowIndexForHiddenSync(record, preferIndex) {
              var tradeType = record[FIELD.tradeType] && record[FIELD.tradeType].value;
              var table = record[FIELD.table] && record[FIELD.table].value;
              if (!table || !Array.isArray(table) || !tradeType) {
                return null;
              }

              function rowNeedsSync(ix) {
                var row = table[ix];
                if (!row || !row.value) {
                  return false;
                }
                if (
                  hasManualUnitPrice(row.value) &&
                  ix !== allowHiddenOverwriteRowIndex
                ) {
                  return false;
                }
                var bp = getBasePrice(row.value, tradeType);
                return bp !== null && bp !== undefined && bp !== '';
              }

              if (preferIndex !== null && preferIndex !== undefined && rowNeedsSync(preferIndex)) {
                return preferIndex;
              }

              // 複数に空単価行があるとき、直近追加の行（末尾寄り）を優先する
              for (var j = table.length - 1; j >= 0; j--) {
                if (rowNeedsSync(j)) {
                  return j;
                }
              }

              return null;
            }

            function applyHiddenToDisplayForRow(record, rowIndex) {
              if (rowIndex === null || rowIndex === undefined) {
                return record;
              }

              var table = record[FIELD.table] && record[FIELD.table].value;
              if (!table || !table[rowIndex] || !table[rowIndex].value) {
                return record;
              }

              var v = table[rowIndex].value;

              if (isProductNameEmpty(v)) {
                clearDisplayUnitPrice(record, rowIndex);
                if (allowHiddenOverwriteRowIndex === rowIndex) {
                  allowHiddenOverwriteRowIndex = null;
                }
                if (pendingUnitPriceRowIndex === rowIndex) {
                  pendingUnitPriceRowIndex = null;
                }
                return record;
              }

              if (
                hasManualUnitPrice(v) &&
                rowIndex !== allowHiddenOverwriteRowIndex
              ) {
                if (pendingUnitPriceRowIndex === rowIndex) {
                  pendingUnitPriceRowIndex = null;
                }
                return record;
              }

              var tradeType = record[FIELD.tradeType] && record[FIELD.tradeType].value;
              if (!tradeType) {
                if (allowHiddenOverwriteRowIndex === rowIndex) {
                  allowHiddenOverwriteRowIndex = null;
                }
                return record;
              }

              var basePrice = getBasePrice(v, tradeType);
              if (basePrice !== null && basePrice !== undefined && basePrice !== '') {
                v[FIELD.unitPriceDisplay].value = basePrice;
              } else if (rowIndex === allowHiddenOverwriteRowIndex) {
                clearDisplayUnitPrice(record, rowIndex);
              }

              if (allowHiddenOverwriteRowIndex === rowIndex) {
                allowHiddenOverwriteRowIndex = null;
              }
              if (pendingUnitPriceRowIndex === rowIndex) {
                pendingUnitPriceRowIndex = null;
              }

              return record;
            }

            function schedulePendingRowUnitPriceSync() {
              var delays = [0, 50, 100, 200, 450, 800];
              for (var d = 0; d < delays.length; d++) {
                (function (ms) {
                  setTimeout(function () {
                    try {
                      var appObj = kintone.app.record.get();
                      if (!appObj || !appObj.record) {
                        return;
                      }

                      repairDisplayUnitPricesWhereNoProduct(appObj.record);

                      var ix = pendingUnitPriceRowIndex;
                      if (ix !== null && ix !== undefined) {
                        applyHiddenToDisplayForRow(appObj.record, ix);
                      }

                      kintone.app.record.set(appObj);
                    } catch (e) {
                      /* noop */
                    }
                  }, ms);
                })(delays[d]);
              }
            }

            function getBasePrice(v, tradeType) {
              if (tradeType === 'NET') {
                return v[FIELD.unitPriceB2B] ? v[FIELD.unitPriceB2B].value : null;
              }
              if (tradeType === '直接') {
                return v[FIELD.unitPriceB2C] ? v[FIELD.unitPriceB2C].value : null;
              }
              return null;
            }

            /** 手入力・0 など表示単価が入っている（上書き禁止） */
            function hasManualUnitPrice(v) {
              var displayField = v[FIELD.unitPriceDisplay];
              if (!displayField) return false;
              var val = displayField.value;
              return val !== null && val !== undefined && val !== '';
            }

            function updateTablePrices(record, forceOverride, targetRowIndex) {
              var tradeType = record[FIELD.tradeType] && record[FIELD.tradeType].value;
              var table = record[FIELD.table] && record[FIELD.table].value;

              if (!table || !Array.isArray(table)) return record;
              if (!tradeType) return record;

              table.forEach(function(row, index) {
                if (targetRowIndex !== null && targetRowIndex !== undefined && index !== targetRowIndex) {
                  return;
                }

                var v = row.value;
                var displayField = v[FIELD.unitPriceDisplay];
                if (!displayField) return;

                if (!forceOverride && hasManualUnitPrice(v)) {
                  return;
                }

                var basePrice = getBasePrice(v, tradeType);
                if (basePrice !== null && basePrice !== undefined && basePrice !== '') {
                  displayField.value = basePrice;
                }
              });

              return record;
            }

            function controlFieldShown(event) {
              var eventType = event.type;

              kintone.app.record.setFieldShown(FIELD.unitPriceB2B, false);
              kintone.app.record.setFieldShown(FIELD.unitPriceB2C, false);

              if (
                eventType === 'app.record.detail.show' ||
                eventType === 'app.record.print.show'
              ) {
                kintone.app.record.setFieldShown(FIELD.tradeType, false);
              } else if (
                eventType === 'app.record.create.show' ||
                eventType === 'app.record.edit.show'
              ) {
                kintone.app.record.setFieldShown(FIELD.tradeType, true);
              }
            }

            function showHandler(event) {
              controlFieldShown(event);

              lastProductNamesSnapshot = snapshotProductNames(event.record);

              // 表示時は空欄行だけ補完。手入力済み単価は触らない。
              updateTablePrices(event.record, false, null);

              return event;
            }

            function tradeTypeChangeHandler(event) {
              pendingUnitPriceRowIndex = null;
              allowHiddenOverwriteRowIndex = null;
              // NET / 直接を変更したときだけ全行を切り替える
              updateTablePrices(event.record, true, null);
              return event;
            }

            function productNameChangeHandler(event) {
              var prevSnap = lastProductNamesSnapshot;

              var resolvedIdx = resolveChangedSubtableRowIndex(event);
              /** @type {number[]} */
              var clearTargets = [];

              if (resolvedIdx !== null && resolvedIdx !== undefined) {
                clearTargets = [resolvedIdx];
              } else {
                clearTargets = gatherChangedProductNameRowIndices(event.record, prevSnap);
              }

              var t = 0;
              while (t < clearTargets.length) {
                clearDisplayUnitPrice(event.record, clearTargets[t]);
                t += 1;
              }

              var idxPending = null;

              if (resolvedIdx !== null && resolvedIdx !== undefined) {
                idxPending = resolvedIdx;
              } else if (clearTargets.length === 1) {
                idxPending = clearTargets[0];
              } else if (clearTargets.length > 1) {
                idxPending = clearTargets[clearTargets.length - 1];
              }

              lastProductNamesSnapshot = snapshotProductNames(event.record);

              if (idxPending !== null && idxPending !== undefined) {
                pendingUnitPriceRowIndex = idxPending;
                allowHiddenOverwriteRowIndex = idxPending;
              }

              repairDisplayUnitPricesWhereNoProduct(event.record);

              schedulePendingRowUnitPriceSync();

              return event;
            }

            function hiddenPriceChangeHandler(event) {
              repairDisplayUnitPricesWhereNoProduct(event.record);

              var rowIndex = resolveChangedSubtableRowIndex(event);

              if (rowIndex === null || rowIndex === undefined) {
                rowIndex = findRowIndexForHiddenSync(event.record, pendingUnitPriceRowIndex);
              }

              applyHiddenToDisplayForRow(event.record, rowIndex);

              return event;
            }

            var showEvents = [
              'app.record.create.show',
              'app.record.edit.show',
              'app.record.detail.show',
              'app.record.print.show'
            ];
            kintone.events.on(showEvents, showHandler);

            kintone.events.on([
              'app.record.create.change.' + FIELD.tradeType,
              'app.record.edit.change.' + FIELD.tradeType
            ], tradeTypeChangeHandler);

            kintone.events.on([
              'app.record.create.change.' + PRODUCT_LOOKUP,
              'app.record.edit.change.' + PRODUCT_LOOKUP
            ], productNameChangeHandler);

            kintone.events.on([
              'app.record.create.change.' + FIELD.unitPriceB2B,
              'app.record.edit.change.' + FIELD.unitPriceB2B,
              'app.record.create.change.' + FIELD.unitPriceB2C,
              'app.record.edit.change.' + FIELD.unitPriceB2C
            ], hiddenPriceChangeHandler);

            kintone.events.on([
              'app.record.create.change.' + FIELD.table,
              'app.record.edit.change.' + FIELD.table
            ], function tableRowsChangeGuard(event) {
              var tbl = snapshotProductNames(event.record);
              /* 件数変化したときのみスナップショット更新。見積項目_T が同一行数で別フィールドのみ変わっても prev を置き換えない（クリア時に diff が検出できるように）。 */
              if (!lastProductNamesSnapshot || tbl.length !== lastProductNamesSnapshot.length) {
                lastProductNamesSnapshot = tbl.slice();
              }

              repairDisplayUnitPricesWhereNoProduct(event.record);

              return event;
            });

          })();

      })();

      (function () {
        // kintone 見積提示_テーブル内_金額0非表示_R.js

        /* 追補: サブテーブルの「金額」列で 0 を非表示（画面＆印刷）
   - 見出しテキストから「金額」列を特定（thead/role=columnheader に対応）
   - tbody/tfoot の該当列セルで "0", "0.00", "¥0", "￥0", "0円" などを非表示
   - 編集画面で input 表示の計算セルにも対応
*/
(function(){
    'use strict';
  
    const CALC_HEADERS = ['金額','小計','合計','計算','金額(税込)','金額(税抜)']; // 必要なら追加
  
    // 1) 印刷でも効くようにCSSを注入（入力要素の文字も含めて消す）
    (function ensureCSS(){
      if (document.getElementById('__zero-hide-style')) return;
      const style = document.createElement('style');
      style.id = '__zero-hide-style';
      style.textContent = `
  .__calc-zero-hidden, .__calc-zero-hidden * { color: transparent !important; text-shadow: none !important; }
  @media print {
    .__calc-zero-hidden, .__calc-zero-hidden * { color: transparent !important; text-shadow: none !important; }
  }`;
      document.head.appendChild(style);
    })();
  
    // 2) 「金額」列の列インデックスをヘッダーから特定（見つからなければ -1）
    function findCalcColIndex(tb){
      const headers = Array.from(tb.querySelectorAll('thead th, thead [role="columnheader"]'));
      if (!headers.length) return -1;
      const texts = headers.map(h => (h.innerText || h.textContent || '').trim());
      const idx = texts.findIndex(t => CALC_HEADERS.some(k => t.includes(k)));
      return idx; // 0-based
    }
  
    // 3) セルの表示値を取得（input/テキストの両方対応）
    function cellValueText(td){
      // 優先: input（編集画面）
      const inp = td.querySelector('input, textarea, [role="textbox"]');
      if (inp && typeof inp.value === 'string') return inp.value.trim();
      // 次: プレーンテキスト（詳細/印刷）
      return (td.innerText || td.textContent || '').trim();
    }
  
    // 4) 「0 とみなす」判定
    function isZeroish(text){
      if (!text) return false;
      // よくある表記を事前に正規化
      const norm = text.replace(/[,\s]/g,'') // カンマと空白除去
                       .replace(/[円¥￥]/g,''); // 通貨記号/円記号除去
      // 例: "0", "0.0", "0.00", "+0", "-0"
      if (!norm) return false;
      const num = Number(norm);
      return Number.isFinite(num) && Object.is(num, 0); // -0 も 0 判定に含める
    }
  
    // 5) 指定テーブルの対象列で 0 を非表示（tbody & tfoot）
    function hideZerosInTable(tb, colIdx){
      if (colIdx < 0) return;
      const nth = colIdx + 1; // CSS nth-child は 1始まり
  
      // tbody
      tb.querySelectorAll(`tbody tr > :nth-child(${nth})`).forEach(td => {
        const txt = cellValueText(td);
        if (isZeroish(txt)) td.classList.add('__calc-zero-hidden');
        else td.classList.remove('__calc-zero-hidden');
      });
  
      // tfoot（集計・合計）
      tb.querySelectorAll(`tfoot tr > :nth-child(${nth})`).forEach(td => {
        const txt = cellValueText(td);
        if (isZeroish(txt)) td.classList.add('__calc-zero-hidden');
        else td.classList.remove('__calc-zero-hidden');
      });
    }
  
    // 6) 画面全体に適用
    function apply(){
      document.querySelectorAll('table').forEach(tb => {
        const idx = findCalcColIndex(tb);
        if (idx >= 0) hideZerosInTable(tb, idx);
      });
    }
  
    // 7) 遅延描画対策（何度か走らせる）
    function schedule(){
      [0, 80, 160, 320, 600, 1200].forEach(ms => setTimeout(apply, ms));
    }
  
    // 8) kintone イベント
    const SHOWS = [
      'app.record.create.show',
      'app.record.edit.show',
      'app.record.detail.show',
      'app.record.print.show' // 印刷画面
    ];
    kintone.events.on(SHOWS, ev => { schedule(); return ev; });
  
    // サブテーブルや金額に影響する入力が変わったら再判定
    // （数量: 数値_0、単価: 数値、テーブル: テーブル）— フィールドコードが異なる場合は足してください
    const CHANGES = [
      'app.record.create.change.見積項目_T',
      'app.record.edit.change.見積項目_T',
      'app.record.create.change.単価_inT',
      'app.record.edit.change.単価_inT',
      'app.record.create.change.数量_inT',
      'app.record.edit.change.数量_inT'
    ];
    kintone.events.on(CHANGES, ev => { schedule(); return ev; });
  
    // DOM変化も軽く監視（過剰発火防止のため簡易）
    const mo = new MutationObserver(() => apply());
    mo.observe(document.body, { childList:true, subtree:true });
  
  })();
  
      })();
    
      (function () {
        // kintone 見積提示_テーブル内_連番_R.js

        (function() {
            "use strict";
          
            // レコード新規作成画面を開いたとき
            kintone.events.on("app.record.create.show", function(event) {
              var table = event.record.見積項目_T.value;
          
              // テーブルが空なら自動的に1行追加し、数値_1に「1」をセット
              if (table.length === 0) {
                table.push({
                  value: {
                    項目_見積_inT_js: { value: 1 }
                  }
                });
              } else {
                // すでに行がある場合は順番に連番を振り直す
                for (var i = 0; i < table.length; i++) {
                  table[i].value.項目_見積_inT_js.value = i + 1;
                }
              }
          
              return event;
            });
          
            // レコード追加や編集時にテーブルの行が変わったとき
            kintone.events.on(
              ["app.record.create.change.見積項目_T", "app.record.edit.change.見積項目_T"],
              function(event) {
                var table = event.record.見積項目_T.value;
                for (var i = 0; i < table.length; i++) {
                  table[i].value.項目_見積_inT_js.value = i + 1;
                }
                return event;
              }
            );
          
          })();
          
      })();
    
      (function () {
        // kintone 見積提示_テーブルフォーマット_R.js

        /* 見積（ID:213）サブテーブル最終版 — 単位(ドロップダウン)深掘り有効化＋計算0非表示
   - 追加直後/ルックアップ直後から「単価」「説明文」「単位(ドロップダウン)」を保存前から編集可（ev.recordのみ書換）
   - 説明文を品名の直下に移動（元セルは非表示）、説明文ヘッダーは 編集/詳細/印刷 すべてで非表示
   - 説明文テンプレ：[〈選択肢〉…] を編集画面でセレクトUI化 → 保存/印刷時は本文へ自動反映
   - 無限ループ/多重監視を防止（再入制御・スロットリング）
   - 単位(ドロップダウン)は Shadow DOM 内部まで再有効化（kuc-系カスタム要素に対応）
   - ★ 計算フィールド（例：金額）が 0 のときは数字を非表示（画面・印刷とも）
*/
(function () {
    'use strict';
  
    // ===== 固定フィールドコード =====
    const SUBTABLE = '見積項目_T';
    const NAME     = '商品名_見積_inT_js';    // 品名（ルックアップ）
    const DESC     = '説明文_見積_inT_js';  // 説明文（複数行）
    const UNIT     = '単価_見積_inT_js';               // 単価（数値）
    const UNIT_DD  = '単位_見積_inT_js';     // 単位（ドロップダウン）
  
    // ルックアップコピー後に編集可へ戻す対象
    const COPIED   = [UNIT, DESC, UNIT_DD];
  
    // 見出し候補（列特定）
    const NAME_KEYS = ['品名','商品名'];
    const DESC_KEYS = ['説明文','工事説明','説明'];
    const UNIT_KEYS = ['単位','Unit'];
    const CALC_KEYS = ['金額','合計','小計','計算']; // ★ 計算列の見出し候補
  
    // ===== グローバル状態 =====
    const State = { mo:null, applying:false, scheduled:false, editable:false, targetsCache:null };
  
    // ===== 印刷CSS =====
    function ensurePrintCSS() {
      if (document.getElementById('__desc-print-style')) return;
      const style = document.createElement('style');
      style.id = '__desc-print-style';
      style.textContent = `
  @media print {
    th.__hide-desc-header { visibility:collapse !important;padding:0 !important;border:none !important; }
    /* 印刷では avoid が複数セルで重なると末尾に空白ページだけ付く環境がある（Chrome） */
    .__desc-under-name { margin-top:4px; page-break-inside:auto; break-inside:auto; }
    .__desc-template-ui, .__desc-preview-label { display:none !important; }
    .__desc-under-name textarea { border:none !important; outline:none !important; }
    .__calc-zero-hidden { color: transparent !important; text-shadow: none !important; }
  }
  .__unit-editable * { pointer-events: auto !important; }
  .__calc-zero-hidden { color: transparent !important; text-shadow: none !important; }`;
      document.head.appendChild(style);
    }
  
    // ===== ev.record 側の解除 =====
    function unlockRecord(ev, rowIndex/*null=全行*/) {
      const tbl = ev.record[SUBTABLE];
      if (!tbl || !Array.isArray(tbl.value)) return ev;
      const targets = (rowIndex==null) ? tbl.value : [tbl.value[rowIndex]].filter(Boolean);
      targets.forEach(row => {
        COPIED.forEach(fc => {
          if (!row?.value?.[fc]) return;
          row.value[fc].disabled = false; // 後勝ち対策で常に false を入れておく
        });
      });
      return ev;
    }
  
    // ===== DOM 側の解除 =====
    function unlockRowDOM(tr) {
      tr.querySelectorAll('input,textarea,select,button').forEach(el => {
        el.disabled = false;
        el.removeAttribute('disabled');
        el.readOnly = false;
        el.removeAttribute('aria-disabled');
        el.style.pointerEvents = '';
      });
    }
  
    // === 単位セルの“深掘り”有効化（Shadow DOM を再帰探索） ===
    function deepEnable(root) {
      const stack = [root];
      while (stack.length) {
        const node = stack.pop();
        if (!node) continue;
        if ('disabled' in node) try { node.disabled = false; } catch {}
        if (node.hasAttribute && node.hasAttribute('disabled')) node.removeAttribute('disabled');
        if (node.hasAttribute && node.hasAttribute('aria-disabled')) node.removeAttribute('aria-disabled');
        if (node.style && node.style.pointerEvents === 'none') node.style.pointerEvents = 'auto';
        if ('tabIndex' in node && node.tabIndex < 0) node.tabIndex = 0;
        if (node.classList) node.classList.remove('disabled','is-disabled','kuc-dropdown-disabled','kuc--disabled');
        if (node.shadowRoot) stack.push(node.shadowRoot);
        if (node.children) for (let i=node.children.length-1;i>=0;i--) stack.push(node.children[i]);
      }
    }
    function ensureUnitEnabled(td) {
      if (!td) return;
      td.classList.add('__unit-editable');
      const enableAll = () => {
        td.querySelectorAll('select, kuc-dropdown, kuc-base-dropdown, kuc-base-mobile-dropdown, [role="combobox"]').forEach(el => deepEnable(el));
        deepEnable(td);
      };
      enableAll();
      if (td.dataset.unitWatchBound === '1') return;
      td.dataset.unitWatchBound = '1';
      let busy = false;
      const mo = new MutationObserver(() => {
        if (busy) return;
        busy = true;
        requestAnimationFrame(() => { enableAll(); busy = false; });
      });
      mo.observe(td, { subtree:true, attributes:true, attributeFilter:['disabled','aria-disabled','class','style'] });
      [80, 160, 260, 420].forEach(ms => setTimeout(enableAll, ms));
    }
  
    // ===== ゼロ非表示（計算セル） =====
    function isZeroish(text) {
      if (!text) return false;
      const num = parseFloat((text+'').replace(/[^\d.-]/g,''));
      return Number.isFinite(num) && num === 0;
    }
    function hideZeroInCalcCell(td) {
      if (!td) return;
      const txt = (td.textContent || '').trim();
      if (isZeroish(txt)) {
        if (!td.classList.contains('__calc-zero-hidden')) {
          td.classList.add('__calc-zero-hidden');
          td.style.color = 'transparent';
          td.style.textShadow = 'none';
        }
      } else {
        if (td.classList.contains('__calc-zero-hidden')) {
          td.classList.remove('__calc-zero-hidden');
          td.style.color = '';
          td.style.textShadow = '';
        }
      }
    }
  
    // ===== テーブル検出 =====
    function findTargetTables() {
      if (State.targetsCache) return State.targetsCache;
      const list = [];
      document.querySelectorAll('table').forEach(tb => {
        const headers = Array.from(tb.querySelectorAll('thead th, thead [role="columnheader"]'));
        if (!headers.length) return;
        const texts = headers.map(h => (h.innerText || h.textContent || '').trim());
        const idxName = texts.findIndex(t => NAME_KEYS.some(k => t.includes(k)));
        const idxDesc = texts.findIndex(t => DESC_KEYS.some(k => t.includes(k)));
        const idxUnit = texts.findIndex(t => UNIT_KEYS.some(k => t.includes(k)));
        const idxCalc = texts.findIndex(t => CALC_KEYS.some(k => t.includes(k))); // ★ 計算列
        if (idxName >= 0 && idxDesc >= 0) list.push({ tb, idxName, idxDesc, idxUnit:(idxUnit>=0?idxUnit:null), idxCalc:(idxCalc>=0?idxCalc:null) });
      });
      State.targetsCache = list;
      return list;
    }
  
    // ===== テンプレパース/置換 =====
    function parseHoles(text){
      const h=[]; if(!text) return h;
      const rb=/\[([\s\S]*?)\]/g, ro=/〈([^〉]+)〉/g; let m;
      while((m=rb.exec(text))!==null){ const ins=m[1]; const opts=[]; let om;
        while((om=ro.exec(ins))!==null) opts.push(om[1].trim());
        if(opts.length) h.push({start:m.index, end:m.index+m[0].length, options:opts});
      }
      return h;
    }
    function replaceWithSelections(text,holes,sel){
      if(!holes.length) return text;
      let out='', pos=0;
      holes.forEach((h,i)=>{ out+=text.slice(pos,h.start);
        const idx=(sel[i]!=null&&h.options[sel[i]]!=null)?sel[i]:0;
        out+=h.options[idx]; pos=h.end; });
      out+=text.slice(pos); return out;
    }
    function safeInsertUI(w,u,t){ if(t&&t.parentElement===w){ try{ w.insertBefore(u,t); return; }catch{} } if(u.parentElement!==w) w.prepend(u); }
  
    // ===== 説明文UI =====
    function setupDescTemplateUI(descWrap){
      if(!State.editable) return;
      const textarea = descWrap.querySelector('textarea'); if(!textarea) return;
  
      let ui = descWrap.querySelector('.__desc-template-ui');
      if(!ui){
        ui=document.createElement('div');
        ui.className='__desc-template-ui';
        ui.style.cssText='margin:6px 0;padding:8px 10px;background:#f7f7f9;border-radius:8px;font-size:12px;line-height:1.6;';
        safeInsertUI(descWrap, ui, textarea);
      }else{
        if(ui.parentElement!==descWrap) safeInsertUI(descWrap, ui, textarea);
        const sig=textarea.value.length+'|'+(textarea.value.match(/\[/g)?.length||0);
        if(ui.dataset.sig===sig) return;
        ui.innerHTML=''; ui.dataset.sig=sig;
      }
  
      const src=textarea.value||''; const holes=parseHoles(src);
      if(!holes.length){ ui.style.display='none'; return; }
      ui.style.display='';
  
      const sel = ui.__selections || new Array(holes.length).fill(0);
      ui.__selections = sel;
  
      const lbl=document.createElement('div');
      lbl.className='__desc-preview-label';
      lbl.textContent='説明文オプション';
      lbl.style.cssText='font-weight:600;margin-bottom:4px;';
      ui.appendChild(lbl);
  
      holes.forEach((h,i)=>{
        const line=document.createElement('div'); line.style.cssText='display:flex;align-items:center;gap:6px;margin:4px 0;';
        const cap=document.createElement('span'); cap.textContent=`選択${i+1}:`; cap.style.minWidth='56px';
        const s=document.createElement('select'); s.className='__desc-select';
        h.options.forEach((opt,idx)=>{const o=document.createElement('option'); o.value=String(idx); o.textContent=opt; s.appendChild(o);});
        s.value=String(sel[i]??0);
        s.onchange=()=>{ sel[i]=parseInt(s.value,10)||0; prev.textContent = replaceWithSelections(src, holes, sel); };
        line.appendChild(cap); line.appendChild(s); ui.appendChild(line);
      });
  
      const prev=document.createElement('pre');
      prev.className='__desc-preview';
      prev.style.cssText='white-space:pre-wrap;background:#fff;border:1px solid #e5e5e9;padding:8px;border-radius:6px;margin-top:6px;';
      prev.textContent = replaceWithSelections(src, holes, sel);
      ui.appendChild(prev);
  
      const ops=document.createElement('div'); ops.style.marginTop='6px';
      const btn=document.createElement('button');
      btn.type='button'; btn.textContent='選択をテキストに反映';
      btn.style.cssText='padding:4px 8px;border:1px solid #ddd;border-radius:6px;cursor:pointer;';
      btn.onclick=()=>{ textarea.value = prev.textContent; };
      ops.appendChild(btn);
      const tip=document.createElement('span'); tip.textContent='　※保存・印刷時は自動反映されます'; tip.style.opacity='0.7';
      ops.appendChild(tip);
      ui.appendChild(ops);
  
      if(!textarea.dataset.descInputBound){
        textarea.dataset.descInputBound='1';
        let tmr=null;
        textarea.addEventListener('input',()=>{ clearTimeout(tmr); tmr=setTimeout(()=>{ ui.dataset.sig=''; setupDescTemplateUI(descWrap); },160); },{passive:true});
      }
    }
  
    // ===== テーブル処理 =====
    function processTable(tb, idxName, idxDesc, idxUnit, idxCalc, isEditable) {
      // 説明文ヘッダーを隠す（1回だけ）
      const col = idxDesc + 1;
      tb.querySelectorAll(`thead tr > *:nth-child(${col})`).forEach(th => {
        if (!th.classList.contains('__hide-desc-header')) {
          th.classList.add('__hide-desc-header');
          th.style.display = 'none';
          th.style.width = '0';
          th.style.minWidth = '0';
          th.style.maxWidth = '0';
          th.style.padding = '0';
          th.style.border = 'none';
        }
      });
  
      // 各行処理
      const rows = Array.from(tb.querySelectorAll('tbody tr'));
      rows.forEach(tr => {
        const cells = Array.from(tr.children);
        const nameTd = cells[idxName];
        const descTd = cells[idxDesc];
        const unitTd = (typeof idxUnit === 'number') ? cells[idxUnit] : null;
        const calcTd = (typeof idxCalc === 'number') ? cells[idxCalc] : null; // ★ 計算セル
        if (!nameTd || !descTd) return;
  
        // 説明文を品名の直下へ（未移動のときだけ）
        let wrap = nameTd.querySelector('.__desc-under-name');
        if (!wrap) {
          wrap = document.createElement('div');
          wrap.className = '__desc-under-name';
          wrap.style.marginTop = '6px';
          wrap.style.width = '100%';
          wrap.style.whiteSpace = 'pre-wrap';
  
          const content = descTd.firstElementChild || descTd;
          if (content) {
            wrap.appendChild(content);
          
            // 説明文欄の幅縮み対策
            wrap.style.display = 'block';
            wrap.style.width = '100%';
            wrap.style.boxSizing = 'border-box';
          
            if (content.style) {
              content.style.display = 'block';
              content.style.width = '100%';
              content.style.maxWidth = '100%';
              content.style.boxSizing = 'border-box';
            }
          
            wrap.querySelectorAll('textarea, input, select, .input-text-cybozu, .textarea-cybozu, .control-value-gaia').forEach(el => {
              if (!el.style) return;
              el.style.display = 'block';
              el.style.width = '100%';
              el.style.maxWidth = '100%';
              el.style.boxSizing = 'border-box';
            });
          }
          nameTd.appendChild(wrap);
  
          // 元説明文セルは不可視（列幅は維持）
          descTd.style.display = 'none';
          descTd.style.width = '0';
          descTd.style.minWidth = '0';
          descTd.style.maxWidth = '0';
          descTd.style.padding = '0';
          descTd.style.border = 'none';
        }
  
        // ★ 計算セルの 0 を非表示（編集/詳細/印刷すべて）
        if (calcTd) hideZeroInCalcCell(calcTd);
  
        if (isEditable) {
          unlockRowDOM(tr);               // 行全体の見た目解除
          if (unitTd) ensureUnitEnabled(unitTd); // 単位セル：深掘り有効化＋監視
          setupDescTemplateUI(wrap);       // 説明文テンプレUI
        }
      });
    }
  
    // ===== 適用（再入制御） =====
    function applyAll() {
      if (State.applying) return;
      State.applying = true;
      if (State.mo) State.mo.disconnect();
      try {
        ensurePrintCSS();
        const targets = findTargetTables();
        targets.forEach(({tb, idxName, idxDesc, idxUnit, idxCalc}) =>
          processTable(tb, idxName, idxDesc, idxUnit, idxCalc, State.editable)
        );
      } finally {
        State.applying = false;
        if (State.mo) State.mo.observe(document.body, { childList:true, subtree:true });
      }
    }
  
    // 置換：スロットリング＋連打時の追いかけ実行（もう一回走る）
  function scheduleApply(delay = 120) {
    if (State.applying) return;          // 実行中は新規スケジュールしない
    if (State.scheduled) {               // すでに予約がある → 追いかけフラグを立てる
      State.scheduledAgain = true;
      return;
    }
    State.scheduled = true;
    setTimeout(() => {
      State.scheduled = false;
      applyAll();                         // 1回目
      if (State.scheduledAgain) {         // 連打で来ていたら、もう一度
        State.scheduledAgain = false;
        setTimeout(() => applyAll(), 100);
      }
    }, delay);
  }
  
  
    function ensureObserver() {
      if (State.mo) return;
      State.mo = new MutationObserver(() => scheduleApply(140));
      State.mo.observe(document.body, { childList:true, subtree:true });
    }
  
    // 保存/印刷直前：テンプレ選択を本文へ反映
    function commitAllSelections() {
      document.querySelectorAll('.__desc-under-name').forEach(wrap => {
        const ui   = wrap.querySelector('.__desc-template-ui');
        const prev = wrap.querySelector('.__desc-preview');
        const ta   = wrap.querySelector('textarea');
        if (ui && prev && ta) ta.value = prev.textContent;
      });
    }
  
    // ===== イベント =====
    const SHOW_EDIT   = ['app.record.create.show','app.record.edit.show'];
    const SHOW_DETAIL = ['app.record.detail.show'];
    const SHOW_PRINT  = ['app.record.print.show'];
  
    kintone.events.on(SHOW_EDIT, (ev) => {
      State.editable = true;
      State.targetsCache = null;
      unlockRecord(ev, null);
      ensureObserver();
      scheduleApply(140);
      return ev;
    });
  
    kintone.events.on(SHOW_DETAIL, (ev) => {
      State.editable = false;
      State.targetsCache = null;
      ensureObserver();
      scheduleApply(140);
      return ev;
    });
  
    kintone.events.on(SHOW_PRINT, (ev) => {
      State.editable = false;
      State.targetsCache = null;
      commitAllSelections();
      ensureObserver();
      scheduleApply(140);
      return ev;
    });
  
    // ルックアップ確定：当該行を保存前から編集可 → 再適用（二段がまえ）
    kintone.events.on([
      `app.record.create.change.${NAME}`,
      `app.record.edit.change.${NAME}`
    ], (ev) => {
      const idx = ev.changes && ev.changes.rowIndex;
      if (idx != null) unlockRecord(ev, idx);
      scheduleApply(180);
      setTimeout(() => scheduleApply(360), 360);
      return ev;
    });
  
    // 説明文が変わったらUI再構築
    kintone.events.on([
      `app.record.create.change.${DESC}`,
      `app.record.edit.change.${DESC}`
    ], (ev) => { scheduleApply(160); return ev; });
  
    // 行の追加/削除：最終行を保存前から編集可 → 再適用（二段がまえ）
    kintone.events.on([
    `app.record.create.change.${SUBTABLE}`,
    `app.record.edit.change.${SUBTABLE}`
  ], (ev) => {
    // 追加・削除・並べ替え等の直後に、全行のコピー列を保存前から編集可に
    ev = unlockRecord(ev, null);      // ★ 末尾だけでなく「全行」を解除
  
    // 描画の揺れを確実に拾う（＋連打対応で二段がまえ）
    scheduleApply(120);
    scheduleApply(260);
  
    return ev;
  });
  
  
    // 単位（ドロップダウン）に値が入った直後も、必ず編集可へ戻す＋再適用（二段がまえ）
    kintone.events.on([
      `app.record.create.change.${UNIT_DD}`,
      `app.record.edit.change.${UNIT_DD}`
    ], (ev) => {
      const idx = ev.changes && ev.changes.rowIndex;
      if (idx != null) unlockRecord(ev, idx);
      scheduleApply(180);
      setTimeout(() => scheduleApply(360), 360);
      return ev;
    });
  
    // 保存：本文へ自動反映
    kintone.events.on(['app.record.create.submit','app.record.edit.submit'], (ev) => { commitAllSelections(); return ev; });
  
  })();
  
      })();

      (function () {
        // kintone 見積提示_テーブル内_+詰め_R.js

        // app=213：操作列（青ヘッダー＋＋/−列）を金額列の“すぐ右”へスライド
// かつ、指定要素より背面に回す。隙間は -1px（必要なら下の GAP_PX を調整）。
(function () {
    'use strict';
  
    /** 削除した別サブテーブルに依存しないよう、見積明細側の「金額」列ヘッダを解決する */
    const ESTIMATE_LINES_TABLE_CODE = '見積項目_T';
    const ESTIMATE_AMOUNT_FIELD_CODE = '金額_見積_inT_js';

    function findEstimateAmountCalcTh () {
      const root = document.getElementById('record-gaia');
      if (!root) return null;
      const wrap = root.querySelector(
        `[data-field-code="${ESTIMATE_LINES_TABLE_CODE}"],[data-kintone-field-code="${ESTIMATE_LINES_TABLE_CODE}"]`
      );
      if (!wrap) return null;
      const table =
        wrap.querySelector('table.subtable-gaia') ||
        wrap.querySelector('table') ||
        wrap.closest('table.subtable-gaia') ||
        wrap.closest('table');
      if (!table) return null;
      let th =
        table.querySelector(`thead th[data-field-code="${ESTIMATE_AMOUNT_FIELD_CODE}"]`) ||
        table.querySelector(`thead th[data-kintone-field-code="${ESTIMATE_AMOUNT_FIELD_CODE}"]`);
      if (th) return th;
      const cands = Array.from(table.querySelectorAll('thead th.subtable-label-calc-gaia'));
      const norm = s =>
        String(s || '')
          .replace(/\u00a0|\u3000/g, ' ')
          .trim();
      th =
        cands.find(cell => norm(cell.textContent).includes('金額')) ||
        (cands.length ? cands[cands.length - 1] : null);
      return th;
    }
  
    // ぴったり詰め（重なり気味に 1px だけ内側へ）：0 〜 -2 の範囲で好みで
    const GAP_PX = -1;
  
    (function ensureStyle(){
      if (document.getElementById('__rail_slide_css')) return;
      const st = document.createElement('style');
      st.id = '__rail_slide_css';
      st.textContent = `
  /* スライド対象 */
  #record-gaia .__rail-shift { will-change: transform; position: relative !important; z-index: 0 !important; }
  
  /* 右レールの親がクリップしていたら外す */
  #record-gaia .__rail-unclip { overflow: visible !important; }
  
  /* ▼ここから “前面に出したい側” を明示。指定要素より背面にする */
  #appForm-gaia > div,
  #\\:1m,
  #\\:1n,
  body > div.container-gaia.no-navimenu-gaia.no-actionmenu-gaia > div:nth-child(2) > div.gaia-argoui-app-show-sidebar > div.gaia-argoui-app-show-sidebar-dragged > div.gaia-argoui-app-show-sidebar-content {
    position: relative !important;
    z-index: 5 !important; /* ←操作列より前面へ */
  }
  
  /* 印刷時は元位置でOKなら transform を無効化 */
  @media print { #record-gaia .__rail-shift { transform: none !important; } }`;
      document.head.appendChild(st);
    })();
  
    const isVisible = el => !!(el && (el.offsetParent || el.getClientRects().length));
  
    function calcAndShift() {
      const amountTh = findEstimateAmountCalcTh();
      if (!isVisible(amountTh)) return;
  
      const table = amountTh.closest('table');
      if (!table) return;
  
      // ─ 操作ヘッダー & 操作セル（純正の＋/−列） ─
      const opHeader = table.querySelector('thead th.subtable-operation-gaia.subtable-operation-label-gaia');
      const opCells  = Array.from(table.querySelectorAll('tbody td.subtable-operation-gaia'));
      if (!opHeader || opCells.length === 0) return;
  
      // クリッピング防止
      [opHeader, ...opCells].forEach(el => {
        let p = el.parentElement;
        for (let i = 0; i < 3 && p; i++) { try { p.classList.add('__rail-unclip'); } catch(_){} p = p.parentElement; }
      });
  
      // 累積ズレを防ぐため毎回リセット
      opHeader.style.transform = 'none';
      opCells.forEach(td => td.style.transform = 'none');
  
      // 目標位置：金額ヘッダーの右端 + GAP_PX
      const targetLeft = amountTh.getBoundingClientRect().right + GAP_PX;
  
      // 現在の操作ヘッダー左端
      const headerLeft = opHeader.getBoundingClientRect().left;
  
      // 同じ dx をヘッダーと各行セルに適用（青帯とボタン列を完全同期）
      const dx = Math.round(targetLeft - headerLeft);
  
      opHeader.classList.add('__rail-shift');
      opHeader.style.transform = `translateX(${dx}px)`;
  
      opCells.forEach(td => {
        td.classList.add('__rail-shift');
        td.style.transform = `translateX(${dx}px)`;
      });
    }
  
    function boot() {
      [0, 80, 160, 320, 600].forEach(ms => setTimeout(calcAndShift, ms));
  
      let busy = false;
      const root = document.getElementById('record-gaia') || document.body;
      const mo = new MutationObserver(() => {
        if (busy) return; busy = true;
        setTimeout(() => { busy = false; calcAndShift(); }, 120);
      });
      mo.observe(root, { childList: true, subtree: true });
  
      window.addEventListener('resize',  calcAndShift, { passive: true });
      window.addEventListener('scroll',  calcAndShift, { passive: true });
    }
  
    kintone.events.on(['app.record.create.show','app.record.edit.show'], ev => { boot(); return ev; });
  
  })();
  
      })();

      (function () {
        // kintone 見積提示_テーブル内_単価下回ったら警告_R.js

        (function () {
            'use strict';
          
            // ===== フィールドコード =====
            const SUBTABLE = '見積項目_T';       // サブテーブル
            const LOOKUP   = '商品名_見積_inT_js'; // ルックアップ（品名）
            const UNIT     = '単価_見積_inT_js';           // 単価（編集可にした数値）
            const BASEUNIT = '';    // 基準単価（任意の数値フィールド。無ければJS側で保持）
          
            // 行ごとの一時保存（ページ滞在中のみ有効）
            const BaselineByRowId = new Map();
          
            // 数値パース（空や無効値→null）
            function toNumberOrNull(v) {
              if (v == null || v === '') return null;
              const n = parseFloat(String(v).replace(/[^\d.-]/g, ''));
              return Number.isFinite(n) ? n : null;
            }
          
            // 指定行の“基準単価”を書き込む（BASEUNITあればそちら優先）
            function setBaseline(row) {
              if (!row || !row.id || !row.value) return;
              const unit = toNumberOrNull(row.value?.[UNIT]?.value);
              if (unit == null) return;
              if (row.value[BASEUNIT]) {
                row.value[BASEUNIT].value = String(unit);
                // 編集不可にしたい場合は次行を有効化：
                // row.value[BASEUNIT].disabled = true;
              }
              BaselineByRowId.set(row.id, unit);
            }
          
            // 指定行の“基準単価”を取得（BASEUNITが優先。無ければMap）
            function getBaseline(row) {
              if (!row || !row.id || !row.value) return null;
              const baseFromField = row.value[BASEUNIT] ? toNumberOrNull(row.value[BASEUNIT].value) : null;
              if (baseFromField != null) return baseFromField;
              return BaselineByRowId.get(row.id) ?? null;
            }
          
            // === 画面表示時：既存行のベースラインを初期化 ===
            kintone.events.on(['app.record.create.show', 'app.record.edit.show'], (ev) => {
              const tbl = ev.record[SUBTABLE];
              if (!tbl || !Array.isArray(tbl.value)) return ev;
          
              tbl.value.forEach((row) => {
                // 既に基準があればそれを採用、無ければ現状の単価を基準として保持
                const existing = getBaseline(row);
                if (existing == null) setBaseline(row);
              });
          
              return ev;
            });
          
            // === ルックアップ確定時：コピーされた単価を“基準単価”として保持 ===
            kintone.events.on([
              `app.record.create.change.${LOOKUP}`,
              `app.record.edit.change.${LOOKUP}`
            ], (ev) => {
              const idx = ev.changes?.rowIndex;
              const tbl = ev.record[SUBTABLE];
              if (tbl && idx != null && tbl.value[idx]) {
                setBaseline(tbl.value[idx]);
              }
              return ev;
            });
          
            // === 行の追加時：新規行の現単価を基準として保持 ===
            kintone.events.on([
              `app.record.create.change.${SUBTABLE}`,
              `app.record.edit.change.${SUBTABLE}`
            ], (ev) => {
              const tbl = ev.record[SUBTABLE];
              if (tbl && Array.isArray(tbl.value)) {
                tbl.value.forEach((row) => {
                  if (getBaseline(row) == null) setBaseline(row);
                });
              }
              return ev;
            });
          
            // === 保存時チェック：現在単価が基準単価を下回る行があるか？ ===
            function onSubmit(ev) {
              const tbl = ev.record[SUBTABLE];
              if (!tbl || !Array.isArray(tbl.value) || tbl.value.length === 0) return ev;
          
              const lowers = [];
              tbl.value.forEach((row, i) => {
                const base = getBaseline(row);
                const cur  = toNumberOrNull(row.value?.[UNIT]?.value);
                if (base != null && cur != null && cur < base) {
                  const name = row.value?.[LOOKUP]?.value || `行${i + 1}`;
                  lowers.push({ idx: i + 1, name, base, cur });
                }
              });
          
              if (lowers.length > 0) {
                // メッセージ本文をわかりやすく整形
                const lines = lowers.map(x =>
                  `・${x.idx}行目「${x.name}」：基準 ${x.base} → 入力 ${x.cur}`
                ).join('\n');
          
                const msg =
                  '注意：単価がマスタ（基準単価）を下回っています。\n\n' +
                  lines +
                  '\n\nこのまま保存してよろしいですか？\n\n' +
                  'OK：下回っていても保存する\nキャンセル：保存を中止する';
          
                if (!window.confirm(msg)) {
                  // キャンセル→保存中止（フォーム上部に一行エラーも出しておく）
                  ev.error = '保存をキャンセルしました（下回り警告）。';
                  return ev;
                }
                // OK → 何もしないで保存続行
              }
          
              return ev;
            }
          
            kintone.events.on(['app.record.create.submit', 'app.record.edit.submit'], onSubmit);
          })();
          
      })();

      (function () {
        // kintone 見積提示_テーブル内_単価下回ったら警告_単価数値維持_R.js

        (function () {
            'use strict';
          
            // ===== あなたの環境に合わせてここを設定 =====
            const SUBTABLE = '見積項目_T';       // 例: 'テーブル' / 'テーブル_0'
            const LOOKUP   = '商品名_見積_inT_js'; // 例: 'ルックアップ_0'（= マスタ検索キーになる値）
            const UNIT     = '単価_見積_inT_js';           // 例: '数値'（= 編集する単価）
          
            const MASTER_APP_ID      = 86;        // ← 単価マスタのアプリID
            const MASTER_KEY_FIELD   = '商品名';     // ← マスタ側のキー（LOOKUPの値と一致するフィールド）
            const MASTER_UNIT_FIELD  = '単価';     // ← マスタ側の単価フィールド
          
            // 数値化
            const N = (v) => {
              if (v == null || v === '') return null;
              const n = parseFloat(String(v).replace(/[^\d.-]/g, ''));
              return Number.isFinite(n) ? n : null;
            };
          
            // kintoneクエリ用に値をエスケープ
            const escQ = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
          
            // 保存時：マスタ価格をまとめて取得 → 比較 → 警告
            async function onSubmitAsync(ev) {
              const rows = ev.record[SUBTABLE]?.value || [];
              if (!rows.length) return ev;
          
              // 1) 参照すべきキー（LOOKUPの値）をユニーク抽出
              const keys = Array.from(new Set(
                rows.map(r => r.value?.[LOOKUP]?.value).filter(v => v != null && v !== '')
              ));
              if (!keys.length) return ev; // 参照キーが無ければ比較不能
          
              // 2) マスタから一括取得（IN 句でまとめ取り）
              const inClause = keys.map(k => `"${escQ(k)}"`).join(',');
              const query = `${MASTER_KEY_FIELD} in (${inClause}) limit 500`;
              let masterMap = new Map();
              try {
                const resp = await kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
                  app: MASTER_APP_ID,
                  query,
                  fields: [MASTER_KEY_FIELD, MASTER_UNIT_FIELD]
                });
                (resp.records || []).forEach(rec => {
                  const key = rec[MASTER_KEY_FIELD]?.value;
                  const unit = N(rec[MASTER_UNIT_FIELD]?.value);
                  if (key != null && unit != null) masterMap.set(String(key), unit);
                });
              } catch (e) {
                console.warn('[K205 WARN] マスタ取得に失敗', e);
                return ev; // 取得失敗時は比較せず保存（必要ならここで ev.error にして止めてもOK）
              }
          
              // 3) 各行を比較
              const lowers = [];
              rows.forEach((row, i) => {
                const nameOrKey = row.value?.[LOOKUP]?.value || `行${i + 1}`;
                const base = masterMap.get(String(nameOrKey)); // ← LOOKUP値=マスタのキーという前提
                const cur  = N(row.value?.[UNIT]?.value);
                if (base != null && cur != null && cur < base) {
                  lowers.push({ idx: i + 1, name: nameOrKey, base, cur });
                }
                console.log('[K205 INFO] submit-check', { row: i + 1, key: nameOrKey, base, cur });
              });
          
              if (!lowers.length) return ev;
          
              const lines = lowers.map(x => `・${x.idx}行目「${x.name}」：マスタ ${x.base} → 入力 ${x.cur}`).join('\n');
              const msg =
                '注意：単価がマスタ単価を下回っています。\n\n' +
                lines +
                '\n\nこのまま保存してよろしいですか？\n\n' +
                'OK：下回っていても保存する\nキャンセル：保存を中止する';
          
              if (!window.confirm(msg)) {
                ev.error = '保存をキャンセルしました（下回り警告）。';
                return ev;
              }
              return ev;
            }
          
            // Promise/async対応のイベントハンドラ登録
            kintone.events.on(['app.record.create.submit', 'app.record.edit.submit'], (ev) => {
              const p = onSubmitAsync(ev);
              // kintoneはPromiseを返すと非同期待機してくれる
              return p;
            });
          })();
          
      })();

      (function () {
        // kintone 見積提示_工事管理からアクション転記BtoBBtoC.js

        (function() {
            'use strict';
          
            const STORAGE_KEY = 'estimateFromKoji';
          
            kintone.events.on('app.record.create.show', function(event) {
              const raw = sessionStorage.getItem(STORAGE_KEY);
              if (!raw) {
                // 工事管理から来ていない通常の＋新規
                return event;
              }
          
              // 先に消す（2重反映防止）
              sessionStorage.removeItem(STORAGE_KEY);
          
              let payload;
              try {
                payload = JSON.parse(raw);
              } catch (e) {
                console.error('[見積] 転記データのJSONパースに失敗', e, raw);
                return event;
              }
          
              console.log('[見積] 工事管理からの転記データ受信:', payload);
          
              const record = event.record;
          
              // ★ 新形式 { type, fields } / 旧形式 { 工事ID:..., 顧客名:... } の両対応
              const fields = payload.fields || payload;
          
              Object.keys(fields).forEach(function(code) {
                if (!record[code]) {
                  console.warn('[見積] フィールドが見つからないためスキップ:', code);
                  return;
                }
                record[code].value = fields[code];
              });
          
              // 必要なら payload.type でBtoB/BtoC判定
              // if (payload.type === '見積書を作成する(BtoB)' && record['BtoB_BtoC区分']) {
              //   record['BtoB_BtoC区分'].value = 'BtoB';
              // }
          
              // 他JSより後で確定
              setTimeout(function() {
                kintone.app.record.set({ record: record });
                console.log('[見積] 転記後レコード:', record);
              }, 0);
          
              return event;
            });
          
          })();
          
      })();

      (function () {
        // kintone 見積提示_テーブル内_値引き値F_R2.js

        /**
 * 見積提示_テーブル内_値引き値F.js（フル・強制可視＆監視版）
 * - 値引き入力（保存はマイナス）、+行追加でも値が消えない
 * - 金額0でも詳細/印刷に値引きを表示
 * - 透明化対策（color / -webkit-text-fill-color）+ 監視で即再適用
 */

(function(){
    'use strict';
  
    const AMOUNT_HEADER_TEXT   = '金額';
    const QUANTITY_HEADER_TEXT = '数量';
    const DISCOUNT_HEADER_TEXT = '値引き';
    const DISCOUNT_CODE        = '値引き値_見積_inT_js';
  
    const EVENTS = [
      'app.record.create.show','app.record.edit.show',
      'app.record.detail.show','app.record.print.show'
    ];
  
    // ===== utils =====
    function debounce(fn, ms){ let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a), ms); }; }
    const toNum = v => {
      if (v == null) return NaN;
      if (typeof v === 'number') return v;
      const s = String(v).replace(/[^\d.\-]/g,'').replace(/,/g,'').trim();
      if (!s) return NaN;
      const n = Number(s);
      return Number.isFinite(n) ? n : NaN;
    };
    const fmt = v => { const n = toNum(v); if(!Number.isFinite(n)) return ''; return (n<0?'-':'') + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
  
    // ===== 可視化・透明化対策 CSS =====
    (function ensureVisibleCss(){
      if (document.getElementById('__ug_discount_visible_css')) return;
      const st = document.createElement('style');
      st.id = '__ug_discount_visible_css';
      st.textContent = `
        #record-gaia .ug-discount-line {
          opacity: 1 !important;
          visibility: visible !important;
          mix-blend-mode: normal !important;
        }
        #record-gaia .ug-discount-text {
          color: #000 !important;
          -webkit-text-fill-color: #000 !important;
          opacity: 1 !important;
          visibility: visible !important;
          mix-blend-mode: normal !important;
          text-indent: 0 !important;
        }
        #record-gaia .ug-discount-line input {
          color: #333 !important;
          -webkit-text-fill-color: #333 !important;
          caret-color: #333 !important;
          opacity: 1 !important;
          background: #fff !important;
          mix-blend-mode: normal !important;
          filter: none !important;
          text-shadow: none !important;
        }
        /* 親が display:none 等でも復元できるように */
        .ug-discount-force-show, .ug-discount-force-show * {
          display: block !important;
          visibility: visible !important;
          opacity: 1 !important;
          color: #000 !important;
          -webkit-text-fill-color: #000 !important;
          text-indent: 0 !important;
          filter: none !important;
          mix-blend-mode: normal !important;
        }
        td.ug-discount-force-show, th.ug-discount-force-show { display: table-cell !important; }
        tr.ug-discount-force-show { display: table-row !important; }
      `;
      document.head.appendChild(st);
    })();
  
    // numberスピン非表示＆IME抑止
    (function ensureNoSpinCss(){
      if (document.getElementById('__ug_nospin_css')) return;
      const st = document.createElement('style');
      st.id='__ug_nospin_css';
      st.textContent = `
        input.ug-num::-webkit-outer-spin-button,
        input.ug-num::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        input.ug-num[type=number] { -moz-appearance:textfield; }
        input.ug-num { ime-mode: disabled; }
      `;
      document.head.appendChild(st);
    })();
  
    const getApp = () => (kintone.app?.record?.get?.()) || null;
    const setApp = (appObj) => { kintone.app?.record?.set?.(appObj); };
  
    function ensureStack(td){
      let stack = td.querySelector('.ug-amount-stack');
      if (stack) return stack;
      stack = document.createElement('div');
      stack.className = 'ug-amount-stack';
      const orig = document.createElement('div');
      orig.className = 'ug-amount-original';
      while (td.firstChild) orig.appendChild(td.firstChild);
      stack.appendChild(orig);
      td.appendChild(stack);
      return stack;
    }
  
    function getCellByHeadIndex(tr, headIdx){
      if (headIdx < 0 || !tr) return null;
      let col = 0;
      for (const td of Array.from(tr.cells)) {
        const span = Number(td.colSpan || 1);
        if (col <= headIdx && headIdx < col + span) return td;
        col += span;
      }
      return null;
    }
  
    function findSubtableElement(){
      const tables = [...document.querySelectorAll('#record-gaia table, #print-gaia table, .print-area-gaia table')];
      for (const tbl of tables) {
        const ths = [...tbl.querySelectorAll('thead tr th')].map(th => (th.innerText||th.textContent||'').trim());
        if (ths.length && ths.some(h => /金額/.test(h.replace(/\s+/g,'')))) {
          if (tbl.tBodies && tbl.tBodies[0]) return tbl;
        }
      }
      return null;
    }
  
    function hideColumnByIdx(table, idx){
      if (idx < 0) return;
      const nth = idx + 1;
      const uid = table.getAttribute('data-ug-uid') || ('ug_'+Math.random().toString(36).slice(2));
      table.setAttribute('data-ug-uid', uid);
      const styleId = '__ug_hide_'+uid+'_'+nth;
      if (!document.getElementById(styleId)){
        const st = document.createElement('style');
        st.id = styleId;
        st.textContent =
          `#record-gaia table[data-ug-uid="${uid}"] thead tr th:nth-child(${nth}),`+
          `#record-gaia table[data-ug-uid="${uid}"] tbody tr td:nth-child(${nth}),`+
          `#print-gaia table[data-ug-uid="${uid}"] thead tr th:nth-child(${nth}),`+
          `#print-gaia table[data-ug-uid="${uid}"] tbody tr td:nth-child(${nth}),`+
          `.print-area-gaia table[data-ug-uid="${uid}"] thead tr th:nth-child(${nth}),`+
          `.print-area-gaia table[data-ug-uid="${uid}"] tbody tr td:nth-child(${nth})`+
          `{display:none!important;}`;
        document.head.appendChild(st);
      }
    }
  
    // ===== main =====
    function placeDiscount(ev){
      const record = ev.record;
      const mode =
        ev.type.includes('create') ? 'create' :
        ev.type.includes('edit')   ? 'edit'   :
        ev.type.includes('detail') ? 'detail' : 'print';
  
      const subKey = Object.keys(record).find(k => record[k]?.type === 'SUBTABLE');
      if (!subKey) return;
      const rows = record[subKey].value || [];
      if (!rows.length) return;
  
      const table = findSubtableElement();
      if (!table || !table.tBodies || !table.tBodies[0]) return;
  
      const labels = Array.from(table.querySelectorAll('thead tr th'))
        .map(th => (th.innerText||th.textContent||'').trim());
      const amountIdx   = labels.findIndex(t => /金額/.test(t.replace(/\s+/g,'')));
      const discountIdx = labels.findIndex(t => /値引き/.test(t.replace(/\s+/g,'')));
      const qtyIdx      = labels.findIndex(t => /数量/.test(t.replace(/\s+/g,'')));
      if (amountIdx < 0) return;
  
      hideColumnByIdx(table, discountIdx);
  
      const trs = Array.from(table.tBodies[0].rows);
      trs.forEach((tr, i) => {
        const tdAmount = getCellByHeadIndex(tr, amountIdx);
        if (!tdAmount) return;
        const stack = ensureStack(tdAmount);
  
        let line = stack.querySelector('.ug-discount-line');
        if (!line){
          line = document.createElement('div');
          line.className = 'ug-discount-line';
          stack.appendChild(line);
        } else {
          line.innerHTML = '';
        }
  
        const rowObj = rows[i]?.value || {};
        const curVal = rowObj[DISCOUNT_CODE]?.value ?? '';
  
        if (mode==='create' || mode==='edit'){
          // 編集UI
          const qtyCell  = (qtyIdx >= 0) ? getCellByHeadIndex(tr, qtyIdx) : null;
          const qtyInput = qtyCell ? qtyCell.querySelector('input,textarea,select') : null;
          const qtyOuter = qtyCell ? qtyCell.querySelector('.input-outer-cybozu') : null;
  
          line.style.setProperty('display', 'flex', 'important');
          line.style.setProperty('align-items', 'center', 'important');
          line.style.setProperty('gap', '4px', 'important');
          line.style.setProperty('opacity','1','important');
          line.style.setProperty('visibility','visible','important');
  
          const minusSign = document.createElement('span');
          minusSign.textContent = '-';
          minusSign.style.cssText = 'color: #333; font-size: 14px; font-weight: 600; flex-shrink: 0;';
          line.appendChild(minusSign);
  
          let inp, outer;
          if (!qtyOuter) {
            inp = document.createElement('input');
            line.appendChild(inp);
          } else {
            outer = document.createElement('span');
            outer.className = qtyOuter.className || 'input-outer-cybozu';
            outer.style.display = 'block';
            outer.style.width   = '100%';
            outer.style.flex    = '1';
            inp = document.createElement('input');
            outer.appendChild(inp);
            line.appendChild(outer);
          }
  
          inp.type = 'number';
          [
            ['color','#333'], ['-webkit-text-fill-color','#333'], ['caret-color','#333'],
            ['opacity','1'], ['background-color','#fff'], ['mix-blend-mode','normal'],
            ['filter','none'], ['text-shadow','none'], ['position','relative'], ['z-index','1']
          ].forEach(([k,v])=>inp.style.setProperty(k, v, 'important'));
  
          inp.className = (qtyInput ? qtyInput.className : 'input-text-cybozu input-number-cybozu') + ' ug-num';
          inp.setAttribute('inputmode','decimal');
          inp.setAttribute('step','1');
          inp.setAttribute('autocomplete','off');
          inp.setAttribute('min', '0');
          inp.setAttribute('max', '999999999');
          inp.style.textAlign = 'right';
          inp.style.width = '100%';
  
          const numValue = toNum(curVal);
          if (Number.isFinite(numValue)) inp.value = String(Math.abs(numValue));
  
          if (qtyInput){
            const cs = getComputedStyle(qtyInput);
            [
              'height','font','fontSize','lineHeight',
              'paddingTop','paddingRight','paddingBottom','paddingLeft',
              'borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth',
              'borderTopStyle','borderRightStyle','borderBottomStyle','borderLeftStyle',
              'borderTopColor','borderRightColor','borderBottomColor','borderLeftColor',
              'borderRadius','boxSizing','boxShadow','backgroundColor','color'
            ].forEach(k => { inp.style[k] = cs[k]; });
          }
  
          const syncToRecord = () => {
            const raw = inp.value.replace(/,/g,'').trim();
            const num = Number(raw);
            let val = '';
            if (raw !== '' && Number.isFinite(num) && num > 0) val = String(-Math.abs(num));
            else if (num === 0) val = '';
            const app = kintone.app?.record?.get?.();
            if (!app || !app.record) return;
  
            const subKeys = Object.keys(app.record).filter(k => app.record[k]?.type === 'SUBTABLE');
            let targetKey = null;
            for (const key of subKeys) {
              const rows = app.record[key].value || [];
              if (rows[i]?.value && (DISCOUNT_CODE in rows[i].value)) { targetKey = key; break; }
              if (targetKey === null) targetKey = key;
            }
            if (!targetKey) return;
  
            const arr = app.record[targetKey].value || [];
            if (!arr[i]) return;
            if (!arr[i].value[DISCOUNT_CODE]) arr[i].value[DISCOUNT_CODE] = { type: 'NUMBER', value: '' };
            arr[i].value[DISCOUNT_CODE].value = val;
  
            kintone.app.record.set(app);
          };
  
          inp.addEventListener('input',  syncToRecord);
          inp.addEventListener('change', syncToRecord);
          inp.addEventListener('blur',   syncToRecord);
          inp.addEventListener('keydown', (e) => {
            const ctrl = e.ctrlKey || e.metaKey;
            const allowed = ['Backspace','Delete','Tab','Escape','Enter','Home','End','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
            if (allowed.includes(e.key)) return;
            if (ctrl && ['a','c','v','x','z','y'].includes(e.key.toLowerCase())) return;
            if (e.key === '-' || e.key === 'Subtract') { e.preventDefault(); return; }
            if (e.key === '.') { const cur = inp.value.replace(/,/g,''); if (cur.includes('.')) e.preventDefault(); return; }
            if (/^\d$/.test(e.key)) return;
            e.preventDefault();
          });
          inp.addEventListener('wheel', (e) => { if (document.activeElement === inp) e.preventDefault(); }, { passive:false });
  
        } else {
          // ===== 詳細/印刷：テキスト表示 =====
          let v = rowObj[DISCOUNT_CODE]?.value ?? '';
  
          // 値引き列からも拾うフォールバック
          if (v === '' || v == null) {
            const discCell = (discountIdx >= 0) ? getCellByHeadIndex(tr, discountIdx) : null;
            if (discCell) {
              const s = (discCell.innerText || discCell.textContent || '').trim();
              if (s) v = s;
            }
          }
  
          const span = document.createElement('span');
          span.className = 'ug-discount-text';
          span.textContent = fmt(v);
  
          // 可視化（透明化も上書き）
          [
            ['display','block'], ['width','100%'], ['text-align','right'], ['box-sizing','border-box'],
            ['color','#000'], ['-webkit-text-fill-color','#000'], ['opacity','1'], ['mix-blend-mode','normal']
          ].forEach(([k,val]) => span.style.setProperty(k, val, 'important'));
  
          line.appendChild(span);
  
          const has = Number.isFinite(toNum(v)) && toNum(v) !== 0;
          line.style.setProperty('display', has ? 'block' : 'none', 'important');
        }
      });
    }
  
    function alignByMargins(){
      const tbl = findSubtableElement();
      if(!tbl || !tbl.tBodies || !tbl.tBodies[0]) return;
  
      const ths=[...tbl.querySelectorAll('thead tr th')];
      const labels=ths.map(th=>(th.innerText||th.textContent||'').trim());
      const aIdx=labels.findIndex(t=>/金額/.test(t.replace(/\s+/g,'')));
      if(aIdx<0) return;
  
      [...tbl.tBodies[0].rows].forEach(tr=>{
        const td= getCellByHeadIndex(tr, aIdx); if(!td) return;
        const stack=td.querySelector('.ug-amount-stack');
        const line =td.querySelector('.ug-discount-line');
        if(!stack||!line) return;
  
        const ref = td.querySelector('.input-outer-cybozu')
                 || td.querySelector('.control-value-gaia')
                 || td.querySelector('input,textarea,select')
                 || stack.firstElementChild || td;
  
        const rr=ref.getBoundingClientRect();
        const sr=stack.getBoundingClientRect();
        const ml=Math.max(0, Math.round(rr.left  - sr.left));
        const mr=Math.max(0, Math.round(sr.right - rr.right));
  
        line.style.setProperty('margin-left',  ml+'px','important');
        line.style.setProperty('margin-right', mr+'px','important');
        line.style.setProperty('width','auto','important');
        line.style.setProperty('max-width','none','important');
        line.style.setProperty('box-sizing','border-box','important');
      });
    }
  
    function run(ev){
      let tries = 0;
      const tick = () => {
        const ready = !!findSubtableElement();
        if (!ready && (++tries) < 20) { setTimeout(tick, 50); return; }
        placeDiscount(ev);
        setTimeout(alignByMargins, 0);
        // 初回：既存生成物にも色を強制
        enforceAllDiscountColors();
        // 念押しリトライ（DOM構築が遅いケース）
        setTimeout(enforceAllDiscountColors, 50);
        setTimeout(enforceAllDiscountColors, 150);
        setTimeout(enforceAllDiscountColors, 350);
      };
      tick();
    }
  
    // ====== ここが“監視して即再適用”のコア ======
    let colorObserver = null;
    function enforceColor(el){
      if (!el) return;
      el.style.setProperty('color', '#000', 'important');
      el.style.setProperty('-webkit-text-fill-color', '#000', 'important');
      el.style.setProperty('opacity', '1', 'important');
      el.style.setProperty('mix-blend-mode', 'normal', 'important');
      el.style.removeProperty('text-indent');
    }
    function isTransparent(el){
      const cs = getComputedStyle(el);
      return cs.color === 'rgba(0, 0, 0, 0)';
    }
    function enforceAllDiscountColors(){
      document.querySelectorAll('.ug-discount-text').forEach(el => {
        if (isTransparent(el)) enforceColor(el);
        // 親が隠されても復帰
        const td = el.closest('td'); const tr = el.closest('tr');
        if (td && getComputedStyle(td).display === 'none') td.classList.add('ug-discount-force-show');
        if (tr && getComputedStyle(tr).display === 'none') tr.classList.add('ug-discount-force-show');
      });
    }
    function startColorObserver(){
      stopColorObserver();
      const root = document.getElementById('record-gaia') || document.body;
      colorObserver = new MutationObserver((mutations)=>{
        let need = false;
        for (const m of mutations) {
          if (m.type === 'attributes') {
            const el = m.target;
            if (el.classList?.contains('ug-discount-text')) {
              if (isTransparent(el)) enforceColor(el);
            }
            need = true;
          } else if (m.type === 'childList') {
            need = true;
          } else if (m.type === 'characterData') {
            need = true;
          }
        }
        if (need) enforceAllDiscountColors();
      });
      colorObserver.observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
        attributeFilter: ['style','class']
      });
    }
    function stopColorObserver(){
      if (colorObserver) { colorObserver.disconnect(); colorObserver = null; }
    }
  
    // ===== イベント設定 =====
    kintone.events.on(EVENTS, function(ev){
      setTimeout(() => { run(ev); startColorObserver(); }, 100);
      window.addEventListener('resize', ()=>setTimeout(alignByMargins, 0), {once:false});
      return ev;
    });
  
    // テーブル変更時に再描画
    kintone.events.on([
      'app.record.create.change.見積項目_T',
      'app.record.edit.change.見積項目_T'
    ], function(ev){
      setTimeout(() => { run(ev); }, 100);
      return ev;
    });
  
    // 保存直前の最終同期
    kintone.events.on(['app.record.create.submit','app.record.edit.submit'], function(ev){
      try {
        const record = ev.record;
        const subKey = Object.keys(record).find(k => record[k]?.type === 'SUBTABLE');
        if (!subKey) return ev;
  
        const tbl = findSubtableElement();
        if (!tbl) return ev;
  
        const labels=[...tbl.querySelectorAll('thead tr th')].map(th=>(th.innerText||th.textContent||'').trim());
        const amountIdx = labels.findIndex(t=>/金額/.test(t.replace(/\s+/g,'')));
  
        const rows = record[subKey].value || [];
        const trs = [...tbl.tBodies[0].rows];
  
        trs.forEach((tr, i) => {
          const tdAmount = getCellByHeadIndex(tr, amountIdx);
          const line = tdAmount?.querySelector('.ug-discount-line');
          const inp  = line?.querySelector('input');
          if (!inp || !rows[i]) return;
  
          const raw = inp.value.replace(/,/g,'').trim();
          const num = Number(raw);
  
          let val = '';
          if (raw !== '' && Number.isFinite(num) && num > 0) {
            val = String(-Math.abs(num)); // 必ずマイナス値
          } else if (num === 0) {
            val = ''; // 0は空として扱う
          }
  
          if (!rows[i].value[DISCOUNT_CODE]) {
            rows[i].value[DISCOUNT_CODE] = { type:'NUMBER', value:'' };
          }
          rows[i].value[DISCOUNT_CODE].value = val;
        });
  
        return ev;
      } catch(e){
        console.warn('保存時の同期失敗', e);
        return ev;
      } finally {
        // 監視は編集終了で不要に
        stopColorObserver();
      }
    });
  
  })();
  
  (function(){
    'use strict';
    // 値引きフィールドを背面に配置するCSS上書き
    const stId = '__ug_discount_back_css';
    if (!document.getElementById(stId)) {
      const st = document.createElement('style');
      st.id = stId;
      st.textContent = `
        /* 値引き入力を背面に配置 */
        #record-gaia .ug-num {
          position: relative !important;
          z-index: 0 !important;      /* ← 背面へ */
          mix-blend-mode: multiply !important; /* 印刷時などの重なりも自然に */
        }
  
        /* 値引きコンテナも下げる */
        #record-gaia .ug-discount-line {
          position: relative !important;
          z-index: 0 !important;
        }
  
        /* 金額セルスタック全体も調整（重なりを抑える） */
        #record-gaia .ug-amount-stack {
          position: relative !important;
          z-index: 0 !important;
        }
      `;
      document.head.appendChild(st);
    }
  })();
(() => {
  'use strict';

  /*** 設定ここから（必要なら調整） ***/
  const MASTER_APP_ID = 89;           // マスタアプリID
  const THIS_APP_ID   = 87; // 199のはず。ゲストスペースなら別途対応
  // 見積管理アプリ（87側）のフィールドコード
  const F_USER_IN_199 = '営業担当者';         // ユーザー選択
  const F_BRANCH_199  = '営業所';  // 営業所
  const F_ADDR_199    = '営業所住所';  // 営業所住所

  // マスタ（89側）のフィールドコード
  const F_USER_IN_207 = '営業担当者';        // ユーザー選択（同じユーザーを保持）
  const F_BRANCH_207  = '営業所';           // ドロップダウン
  const F_ADDR_207    = '営業所住所'; // ドロップダウン（営業所住所）
  /*** 設定ここまで ***/

  // 文字列をクエリ用にエスケープ（" を \" に）
  const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  // マスタから 1 件取得（ユーザーコードで検索）
  async function fetchMasterByUserCode(userCode) {
    const query = `${F_USER_IN_207} in ("${esc(userCode)}") limit 1`;
    const params = { app: MASTER_APP_ID, query };
    const resp = await kintone.api(kintone.api.url('/k/v1/records.json', true), 'GET', params);
    return resp.records && resp.records[0] ? resp.records[0] : null;
  }

  // 工事管理レコードの営業所・住所へマスタ値を書き込む（record オブジェクトのみ変更、API 不使用）
  function applyMasterBranchAddressToRecord(eventRecord, masterRec) {
    if (masterRec) {
      eventRecord[F_BRANCH_199].value = masterRec[F_BRANCH_207]?.value ?? '';
      eventRecord[F_ADDR_199].value   = masterRec[F_ADDR_207]?.value ?? '';
    } else {
      eventRecord[F_BRANCH_199].value = '';
      eventRecord[F_ADDR_199].value   = '';
    }
  }

  /** change / show イベント内: record.set は不可のためイベント record のみ更新 */
  function applyToEventRecord(eventRecord, masterRec) {
    applyMasterBranchAddressToRecord(eventRecord, masterRec);
  }

  /** ボタン押下などイベント外からの反映に使用 */
  function applyToCurrentRecord(masterRec) {
    var cur = kintone.app.record.get();
    applyMasterBranchAddressToRecord(cur.record, masterRec);
    kintone.app.record.set(cur);
  }

  // ユーザー選択の現在値からユーザーコードを取り出す（先頭のみ使用）
  function getSelectedUserCode(eventRecord) {
    const users = eventRecord[F_USER_IN_199]?.value;
    if (!Array.isArray(users) || users.length === 0) return null;
    return users[0]?.code || null;
  }

  // 変更時のメイン処理（change 後 await 済みでも set() は呼ばない）
  async function handleUserChange(e) {
    try {
      const userCode = getSelectedUserCode(e.record);
      if (!userCode) {
        applyToEventRecord(e.record, null);
        return e;
      }
      const masterRec = await fetchMasterByUserCode(userCode);
      applyToEventRecord(e.record, masterRec);
      if (!masterRec) {
        window.setTimeout(function () {
          kintone.app.record.setFieldShown(F_BRANCH_199, true);
        }, 0);
      }
    } catch (err) {
      console.error('マスタ取得エラー', err);
    }
    return e;
  }

  // フォーム表示時（既存値があるときの自動反映）
  kintone.events.on(
    ['app.record.create.show', 'app.record.edit.show'],
    async (e) => {
      await handleUserChange(e);
      return e;
    }
  );

  // ユーザー選択変更時（作成/編集/一覧インライン編集）
  kintone.events.on(
    [
      `app.record.create.change.${F_USER_IN_199}`,
      `app.record.edit.change.${F_USER_IN_199}`,
      `app.record.index.edit.change.${F_USER_IN_199}`
    ],
    async (e) => {
      await handleUserChange(e);
      return e;
    }
  );

})();
  
      })();

      (function () {
        // kintone 見積提示_ユーザードロップダウン自動入力_R.js
        (() => {
            'use strict';
          
            /*** 設定ここから（必要なら調整） ***/
            const MASTER_APP_ID = 89;           // マスタアプリID
            const THIS_APP_ID   = 87; // 199のはず。ゲストスペースなら別途対応
            // 見積管理アプリ（87側）のフィールドコード
            const F_USER_IN_199 = '営業担当者';         // ユーザー選択
            const F_BRANCH_199  = '営業所';  // 営業所
            const F_ADDR_199    = '営業所住所';  // 営業所住所
          
            // マスタ（89側）のフィールドコード
            const F_USER_IN_207 = '営業担当者';        // ユーザー選択（同じユーザーを保持）
            const F_BRANCH_207  = '営業所';           // ドロップダウン
            const F_ADDR_207    = '営業所住所'; // ドロップダウン（営業所住所）
            /*** 設定ここまで ***/
          
            // 文字列をクエリ用にエスケープ（" を \" に）
            const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
          
            // マスタから 1 件取得（ユーザーコードで検索）
            async function fetchMasterByUserCode(userCode) {
              const query = `${F_USER_IN_207} in ("${esc(userCode)}") limit 1`;
              const params = { app: MASTER_APP_ID, query };
              const resp = await kintone.api(kintone.api.url('/k/v1/records.json', true), 'GET', params);
              return resp.records && resp.records[0] ? resp.records[0] : null;
            }
          
            // 工事管理レコードの営業所・住所へマスタ値を書き込む（record のみ変更、set 不使用）
            function applyMasterBranchAddressToRecord(eventRecord, masterRec) {
              if (masterRec) {
                eventRecord[F_BRANCH_199].value = masterRec[F_BRANCH_207]?.value ?? '';
                eventRecord[F_ADDR_199].value   = masterRec[F_ADDR_207]?.value ?? '';
              } else {
                eventRecord[F_BRANCH_199].value = '';
                eventRecord[F_ADDR_199].value   = '';
              }
            }

            function applyToEventRecord(eventRecord, masterRec) {
              applyMasterBranchAddressToRecord(eventRecord, masterRec);
            }

            function applyToCurrentRecord(masterRec) {
              var cur = kintone.app.record.get();
              applyMasterBranchAddressToRecord(cur.record, masterRec);
              kintone.app.record.set(cur);
            }

            // ユーザー選択の現在値からユーザーコードを取り出す（先頭のみ使用）
            function getSelectedUserCode(eventRecord) {
              const users = eventRecord[F_USER_IN_199]?.value;
              if (!Array.isArray(users) || users.length === 0) return null;
              return users[0]?.code || null;
            }

            async function handleUserChange(e) {
              try {
                const userCode = getSelectedUserCode(e.record);
                if (!userCode) {
                  applyToEventRecord(e.record, null);
                  return e;
                }
                const masterRec = await fetchMasterByUserCode(userCode);
                applyToEventRecord(e.record, masterRec);
                if (!masterRec) {
                  window.setTimeout(function () {
                    kintone.app.record.setFieldShown(F_BRANCH_199, true);
                  }, 0);
                }
              } catch (err) {
                console.error('マスタ取得エラー', err);
              }
              return e;
            }

            kintone.events.on(
              ['app.record.create.show', 'app.record.edit.show'],
              async (e) => {
                await handleUserChange(e);
                return e;
              }
            );

            kintone.events.on(
              [
                `app.record.create.change.${F_USER_IN_199}`,
                `app.record.edit.change.${F_USER_IN_199}`,
                `app.record.index.edit.change.${F_USER_IN_199}`
              ],
              async (e) => {
                await handleUserChange(e);
                return e;
              }
            );
          
          })();
          
      })();

  
  })();

// ===== 金額表示切替 =====
(function () {
  'use strict';

  const FIELD_MODE = '税込み_税抜_js';
  const FIELD_TOTAL_EXCL = '合計';
  const FIELD_TOTAL_INCL = '税込み金額';
  const FIELD_DISPLAY = '御見積金額_税込';

  let syncing = false;
  let observer = null;
  let timer = null;
  let lastSignature = '';

  function normalizeNumberText(text) {
    if (text == null) return '';
    const s = String(text).replace(/,/g, '').trim();
    if (s === '') return '';
    const n = Number(s);
    return Number.isFinite(n) ? String(n) : '';
  }

  function readFieldValueFromRecord(record, fieldCode) {
    if (!record || !record[fieldCode]) return '';
    const v = record[fieldCode].value;
    return normalizeNumberText(v);
  }

  function getMode(record) {
    return record?.[FIELD_MODE]?.value || '';
  }

  function getDesiredDisplayValue(record) {
    const mode = getMode(record);
    if (mode === '（税抜）' || mode === '（税抜き）') {
      return readFieldValueFromRecord(record, FIELD_TOTAL_EXCL);
    }
    return readFieldValueFromRecord(record, FIELD_TOTAL_INCL);
  }

  function syncEstimateAmount() {
    if (syncing) return;

    const appObj = kintone.app.record.get();
    if (!appObj || !appObj.record) return;

    const record = appObj.record;
    if (!record[FIELD_DISPLAY]) return;

    const desired = getDesiredDisplayValue(record);
    const current = normalizeNumberText(record[FIELD_DISPLAY].value);

    const signature = [
      getMode(record),
      readFieldValueFromRecord(record, FIELD_TOTAL_EXCL),
      readFieldValueFromRecord(record, FIELD_TOTAL_INCL),
      current
    ].join('|');

    if (signature === lastSignature && current === desired) return;
    lastSignature = signature;

    if (current === desired) return;

    syncing = true;
    try {
      record[FIELD_DISPLAY].value = desired === '' ? '' : Number(desired);
      kintone.app.record.set(appObj);
    } finally {
      syncing = false;
    }
  }

  function scheduleSync(delay) {
    clearTimeout(timer);
    timer = setTimeout(syncEstimateAmount, delay);
  }

  function startWatching() {
    if (observer) return;

    const root = document.getElementById('record-gaia') || document.body;
    observer = new MutationObserver(() => {
      scheduleSync(0);
      scheduleSync(80);
      scheduleSync(200);
    });

    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true
    });

    window.addEventListener('input', () => scheduleSync(0), true);
    window.addEventListener('change', () => scheduleSync(0), true);
  }

  kintone.events.on([
    'app.record.create.show',
    'app.record.edit.show'
  ], function (event) {
    startWatching();
    scheduleSync(0);
    scheduleSync(100);
    scheduleSync(300);
    return event;
  });

  kintone.events.on([
    `app.record.create.change.${FIELD_MODE}`,
    `app.record.edit.change.${FIELD_MODE}`,
    `app.record.create.change.${FIELD_TOTAL_EXCL}`,
    `app.record.edit.change.${FIELD_TOTAL_EXCL}`,
    `app.record.create.change.${FIELD_TOTAL_INCL}`,
    `app.record.edit.change.${FIELD_TOTAL_INCL}`,
    'app.record.create.change.見積項目_T',
    'app.record.edit.change.見積項目_T',
    'app.record.create.change.お値引き_その他_js',
    'app.record.edit.change.お値引き_その他_js',
    'app.record.create.change.紹介料',
    'app.record.edit.change.紹介料',
    'app.record.create.change.交通費',
    'app.record.edit.change.交通費',
    'app.record.create.change.コミッション率_js',
    'app.record.edit.change.コミッション率_js',
    'app.record.create.change.コミッション_手入力',
    'app.record.edit.change.コミッション_手入力'
  ], function (event) {
    scheduleSync(0);
    scheduleSync(100);
    scheduleSync(300);
    return event;
  });

  kintone.events.on([
    'app.record.create.submit',
    'app.record.edit.submit'
  ], function (event) {
    const desired = getDesiredDisplayValue(event.record);
    if (event.record[FIELD_DISPLAY]) {
      event.record[FIELD_DISPLAY].value = desired === '' ? '' : Number(desired);
    }
    return event;
  });
})();

// 丸め区分反映 + 消費税丸め
// - 新規作成時：丸め区分が空なら四捨五入
// - 顧客IDを入力・変更した時：顧客情報アプリから丸め区分を反映
// - 編集画面を開いただけでは丸め区分を上書きしない
// - 丸め区分を手動変更した場合はその値を優先
// - イベント処理中に kintone.app.record.get() を呼ばない
(function () {
  'use strict';

  const CONFIG = {
    CUSTOMER_APP_ID: 295,

    estimateCustomerId: '顧客ID',
    estimateRoundingType: '丸め区分_見積用',
    estimateSubtotal: '合計',
    estimateTax: '消費税',
    taxRate: 0.1,

    customerCustomerId: '顧客ID',
    customerRoundingType: '丸め区分',

    defaultRoundingType: '四捨五入'
  };

  const AMOUNT_CHANGELIST = [
    CONFIG.estimateSubtotal,
    '見積項目_T',
    'お値引き_その他_js',
    '紹介料',
    '交通費',
    'コミッション率_js',
    'コミッション_手入力'
  ];

  let editAmountBaseline = null;
  let taxDeferTimer = null;

  function toNumber(value) {
    if (value === null || value === undefined || value === '') return 0;
    const n = Number(String(value).replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  function escapeForQuery(value) {
    return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function getCustomerId(record) {
    const v = record[CONFIG.estimateCustomerId]?.value;
    if (v === null || v === undefined) return '';
    return String(v).trim();
  }

  function applyRounding(value, roundingType) {
    switch (roundingType) {
      case '切り上げ':
        return Math.ceil(value);
      case '切り捨て':
        return Math.floor(value);
      case '四捨五入':
      default:
        return Math.round(value);
    }
  }

  function disableTaxField(record) {
    if (record[CONFIG.estimateTax]) {
      record[CONFIG.estimateTax].disabled = true;
    }
  }

  function calcRoundedTax(record) {
    const subtotal = toNumber(record[CONFIG.estimateSubtotal]?.value);
    const roundingType =
      record[CONFIG.estimateRoundingType]?.value || CONFIG.defaultRoundingType;

    return applyRounding(subtotal * CONFIG.taxRate, roundingType);
  }

  function applyTaxToRecord(record) {
    if (!record || !record[CONFIG.estimateTax]) return;

    record[CONFIG.estimateTax].value = calcRoundedTax(record);
    disableTaxField(record);
  }

  function safeJson(v) {
    try {
      return JSON.stringify(v ?? null);
    } catch (e) {
      return '';
    }
  }

  function buildAmountBaselineSignature(record) {
    if (!record) return '';

    return [
      toNumber(record[CONFIG.estimateSubtotal]?.value),
      String(record[CONFIG.estimateRoundingType]?.value || ''),
      safeJson(record['見積項目_T']?.value),
      toNumber(record['お値引き_その他_js']?.value),
      toNumber(record['紹介料']?.value),
      toNumber(record['交通費']?.value),
      String(record['コミッション率_js']?.value ?? ''),
      toNumber(record['コミッション_手入力']?.value)
    ].join('\x1e');
  }

  async function fetchCustomerRoundingType(customerId) {
    if (!customerId) return null;

    const query =
      `${CONFIG.customerCustomerId} = "${escapeForQuery(customerId)}" limit 1`;

    const resp = await kintone.api(
      kintone.api.url('/k/v1/records', true),
      'GET',
      {
        app: CONFIG.CUSTOMER_APP_ID,
        query: query,
        fields: [
          CONFIG.customerCustomerId,
          CONFIG.customerRoundingType
        ]
      }
    );

    const rec = resp.records && resp.records[0];
    if (!rec) return null;

    return rec[CONFIG.customerRoundingType]?.value || null;
  }

  async function syncRoundingTypeFromCustomer(record) {
    if (!record[CONFIG.estimateRoundingType]) return;

    const customerId = getCustomerId(record);

    if (!customerId) {
      record[CONFIG.estimateRoundingType].value = CONFIG.defaultRoundingType;
      return;
    }

    try {
      const roundingType = await fetchCustomerRoundingType(customerId);
      record[CONFIG.estimateRoundingType].value =
        roundingType || CONFIG.defaultRoundingType;
    } catch (error) {
      console.error('[estimate rounding] 顧客情報取得失敗', error);
      record[CONFIG.estimateRoundingType].value = CONFIG.defaultRoundingType;
    }
  }

  // setTimeout 後だけ kintone.app.record.get() を使う
  function scheduleLatestFormSync(delay) {
    setTimeout(async function () {
      try {
        const appObj = kintone.app.record.get();
        if (!appObj || !appObj.record) return;

        await syncRoundingTypeFromCustomer(appObj.record);
        applyTaxToRecord(appObj.record);

        kintone.app.record.set(appObj);
        disableTaxField(appObj.record);
      } catch (e) {
        console.error('[estimate rounding] delayed sync', e);
      }
    }, delay);
  }

  // 合計など計算フィールド反映待ち用
  function scheduleDeferredTaxRecalcFromForm() {
    clearTimeout(taxDeferTimer);

    taxDeferTimer = setTimeout(function () {
      try {
        const appObj = kintone.app.record.get();
        if (!appObj || !appObj.record) return;

        applyTaxToRecord(appObj.record);
        kintone.app.record.set(appObj);
        disableTaxField(appObj.record);
      } catch (e) {
        console.error('[estimate rounding] deferred tax', e);
      }
    }, 180);
  }

  // 新規作成時
  kintone.events.on('app.record.create.show', async function (event) {
    editAmountBaseline = null;
    disableTaxField(event.record);

    if (
      !event.record[CONFIG.estimateRoundingType] ||
      !event.record[CONFIG.estimateTax]
    ) {
      return event;
    }

    // まず event.record だけで処理
    await syncRoundingTypeFromCustomer(event.record);
    applyTaxToRecord(event.record);

    // 他アプリからのアクション転記が後から入る場合のため、遅延で最新フォームを読む
    scheduleLatestFormSync(300);
    scheduleLatestFormSync(700);
    scheduleLatestFormSync(1200);

    return event;
  });

  // 編集表示時は既存値を維持
  kintone.events.on('app.record.edit.show', function (event) {
    disableTaxField(event.record);
    editAmountBaseline = buildAmountBaselineSignature(event.record);
    return event;
  });

  // 顧客IDを手入力・変更した時
  kintone.events.on([
    `app.record.create.change.${CONFIG.estimateCustomerId}`,
    `app.record.edit.change.${CONFIG.estimateCustomerId}`
  ], function (event) {
    disableTaxField(event.record);

    if (
      !event.record[CONFIG.estimateRoundingType] ||
      !event.record[CONFIG.estimateTax]
    ) {
      return event;
    }

    const customerId = getCustomerId(event.record);

    if (!customerId) {
      event.record[CONFIG.estimateRoundingType].value = CONFIG.defaultRoundingType;
      applyTaxToRecord(event.record);
      return event;
    }

    fetchCustomerRoundingType(customerId)
      .then(function (roundingType) {
        setTimeout(function () {
          const appObj = kintone.app.record.get();
          if (!appObj || !appObj.record) return;

          appObj.record[CONFIG.estimateRoundingType].value =
            roundingType || CONFIG.defaultRoundingType;

          applyTaxToRecord(appObj.record);

          kintone.app.record.set(appObj);
          disableTaxField(appObj.record);
        }, 0);
      })
      .catch(function (error) {
        console.error('[estimate rounding] change 顧客ID', error);
      });

    return event;
  });

  // 丸め区分を直接変更した時
  kintone.events.on([
    `app.record.create.change.${CONFIG.estimateRoundingType}`,
    `app.record.edit.change.${CONFIG.estimateRoundingType}`
  ], function (event) {
    disableTaxField(event.record);
    if (!event.record[CONFIG.estimateTax]) return event;
    applyTaxToRecord(event.record);
    return event;
  });

  // 金額関係が変わった時だけ再計算
  (function registerAmountHandlers() {
    const events = [];

    AMOUNT_CHANGELIST.forEach(function (code) {
      events.push(
        'app.record.create.change.' + code,
        'app.record.edit.change.' + code
      );
    });

    kintone.events.on(events, function (event) {
      disableTaxField(event.record);

      if (event.record[CONFIG.estimateTax]) {
        applyTaxToRecord(event.record);
        scheduleDeferredTaxRecalcFromForm();
      }

      return event;
    });
  })();

  // 新規保存時は計算
  kintone.events.on('app.record.create.submit', function (event) {
    disableTaxField(event.record);

    if (event.record[CONFIG.estimateTax]) {
      applyTaxToRecord(event.record);
    }

    return event;
  });

  // 編集保存時は、金額系が変わっていないなら消費税を維持
  kintone.events.on('app.record.edit.submit', function (event) {
    disableTaxField(event.record);

    if (!event.record[CONFIG.estimateTax]) return event;

    const currentSignature = buildAmountBaselineSignature(event.record);

    if (
      editAmountBaseline !== null &&
      currentSignature === editAmountBaseline
    ) {
      return event;
    }

    applyTaxToRecord(event.record);
    return event;
  });
})();
  
  //検索用作業者・更新者自動入力

  (function() {
    'use strict';
  
    const HAS_ASSIGNEE = false; // 作業者フィールドがあるアプリだけ true
  
    const FIELD_CODES = {
      creatorDisplay: '作成者表示名',
      modifierDisplay: '更新者表示名',
      assigneeDisplay: '作業者表示名',
      assignee: '作業者'
    };
  
    function getLoginUserName() {
      const user = kintone.getLoginUser();
      return user && user.name ? user.name : '';
    }
  
    function getJoinedUserNames(userValue) {
      if (!Array.isArray(userValue)) return '';
      return userValue
        .map(function(user) {
          return user && user.name ? user.name : '';
        })
        .filter(Boolean)
        .join(', ');
    }
  
    function setDisplayFields(record, eventType) {
      const loginUserName = getLoginUserName();
  
      if (record[FIELD_CODES.creatorDisplay]) {
        // 新規時は作成者表示名をログインユーザーでセット
        // 編集時は空なら補完、入っていれば維持
        if (eventType === 'create') {
          record[FIELD_CODES.creatorDisplay].value = loginUserName;
        } else if (!record[FIELD_CODES.creatorDisplay].value) {
          record[FIELD_CODES.creatorDisplay].value = loginUserName;
        }
      }
  
      if (record[FIELD_CODES.modifierDisplay]) {
        // 更新者表示名は保存した本人を入れる
        record[FIELD_CODES.modifierDisplay].value = loginUserName;
      }
  
      if (
        HAS_ASSIGNEE &&
        record[FIELD_CODES.assigneeDisplay] &&
        record[FIELD_CODES.assignee]
      ) {
        record[FIELD_CODES.assigneeDisplay].value = getJoinedUserNames(
          record[FIELD_CODES.assignee].value
        );
      }
  
      return record;
    }
  
    function hideDisplayFields() {
      const appRecord = kintone.app.record;
      if (!appRecord || !appRecord.setFieldShown) return;
  
      if (FIELD_CODES.creatorDisplay) {
        appRecord.setFieldShown(FIELD_CODES.creatorDisplay, false);
      }
      if (FIELD_CODES.modifierDisplay) {
        appRecord.setFieldShown(FIELD_CODES.modifierDisplay, false);
      }
      if (HAS_ASSIGNEE && FIELD_CODES.assigneeDisplay) {
        appRecord.setFieldShown(FIELD_CODES.assigneeDisplay, false);
      }
    }
  
    kintone.events.on('app.record.create.show', function(event) {
      hideDisplayFields();
      return event;
    });
  
    kintone.events.on('app.record.edit.show', function(event) {
      hideDisplayFields();
      return event;
    });
  
    kintone.events.on('app.record.detail.show', function(event) {
      hideDisplayFields();
      return event;
    });
  
    kintone.events.on('app.record.create.submit', function(event) {
      event.record = setDisplayFields(event.record, 'create');
      return event;
    });
  
    kintone.events.on('app.record.edit.submit', function(event) {
      event.record = setDisplayFields(event.record, 'edit');
      return event;
    });
  })();

  (function () {
    'use strict';
  
    /**
     * 見積アプリから見た商品マスタ先（環境混入で dev ファイルが prod に載るミスでも破綻しにくいよう実行時決定）。
     * dev 289→303／prod 141→86
     */
    const PRODUCT_APP_ID = (function () {
      var est = typeof kintone !== 'undefined' && kintone.app ? kintone.app.getId() : null;
      switch (est) {
        case 141:
          return 86;
        case 289:
          return 303;
        default:
          if (est != null) {
            console.warn(
              '[原価展開] 見積アプリID が未対応です（289→303／141→86）。商品マスタ 303 を試行:',
              est
            );
          }
          return 303;
      }
    })();
    const PRODUCT_QUERY_FIELD = '文字列__1行__0';
    const PRODUCT_COST_TABLE = '原価内訳_T';
  
    const ESTIMATE_ITEM_TABLE = '見積項目_T';
    const ESTIMATE_PRODUCT_FIELD = '商品名_見積_inT_js';
    const ESTIMATE_SUBTOTAL_FIELD = '小計_見積_inT';
    /**
     * 販売掛け率原価のベースとなる見積行の金額ソース（単一フィールドのみ）の試行順。
     * 0 / 空 / undefined は isValidMoneySourceRaw で無効。
     */
    const ESTIMATE_BASE_AMOUNT_FIELD_SEQUENCE = [
      '小計_見積_inT',
      '小計_見積_inT_js',
      '金額_見積_inT',
      '金額_見積_inT_js',
      '金額'
    ];
    const ESTIMATE_UNIT_FIELD = '単価_見積_inT_js';
    const ESTIMATE_QTY_FIELD = '数量_見積_inT_js';
  
    /**
     * 原価展開が商品マスタ「原価内訳_T」1行から読む論理名（dev 303 の正）。
     * 実取得は resolveProductMasterCostRowFields が *_FIELD_TRY の先頭非空で決める。
     *
     * - 分類: 諸雑費等分類
     * - lookup 表示名: genka_lookup_name_inT（空なら 原価コード＋全角｜＋原価名 を batch スクリプトと同様に合成）
     * - 数量: 数量
     * - 単位: PRODUCT_COST_UNIT_FIELD_TRY_ORDER
     * - 請求・費目単位タイプ（式固定判定）: PRODUCT_COST_EXPENSE_TYPE_FIELD_TRY（優先。未設定時は単位列の「式」にフォールバック）
     * - 最低保証: 最低保証額_js / 最低保証単位_js
     */
    const PRODUCT_COST_FIELDS = {
      category: '諸雑費等分類',
      lookupName: 'genka_lookup_name_inT',
      qty: '数量',
      minimumAmount: '最低保証額_js',
      minimumUnit: '最低保証単位_js'
    };

    /** batch-product-cost-lookup.mjs の区切りと同一（U+FF5C 全角｜） */
    const GENKA_LOOKUP_SEPARATOR = '\uff5c';

    /** dev/prod でサブテーブル内フィールドコードがずれる場合の候補（先頭優先） */
    const PRODUCT_COST_CATEGORY_FIELD_TRY = [
      PRODUCT_COST_FIELDS.category,
      '諸雑費等分類_inT',
      /** dev/prod でラベル差（諸経費 vs 諸雑費）、コード自動採番差の吸収 */
      '諸経費等分類',
      '諸経費等分類_inT'
    ];
    const PRODUCT_COST_LOOKUP_FIELD_TRY = [
      PRODUCT_COST_FIELDS.lookupName,
      'genka_lookup_name'
    ];
    const PRODUCT_COST_QTY_FIELD_TRY = [PRODUCT_COST_FIELDS.qty, '数量_inT'];
    const PRODUCT_COST_GENKA_CODE_TRY = ['原価コード', '原価コード_inT'];
    const PRODUCT_COST_GENKA_NAME_TRY = ['原価名', '原価名_inT'];
    const PRODUCT_COST_MIN_AMOUNT_FIELD_TRY = [
      PRODUCT_COST_FIELDS.minimumAmount,
      '最低保証額'
    ];
    const PRODUCT_COST_MIN_UNIT_FIELD_TRY = [
      PRODUCT_COST_FIELDS.minimumUnit,
      '最低保証単位'
    ];

    /**
     * 商品マスタ 原価内訳_T の「単位」相当（load import の単位列は主にコード `単位` を想定）。
     */
    const PRODUCT_COST_UNIT_FIELD_TRY_ORDER = ['単位', '単位_inT'];

    /** 請求側の単位タイプ（例: 式）。環境によりフィールドコード差を吸収。 */
    const PRODUCT_COST_EXPENSE_TYPE_FIELD_TRY = ['expense_type', 'expense_type_inT'];

    /** ベイト工法：ステーション等の数量算出に用いる外周間隔（m） */
    const BAIT_STATION_INTERVAL_M = 2.9;
  
    const TABLE_MAP = {
      '材料費': { table: '諸雑費計算_T', lookup: '登録単価_inT_js', qty: '数量_inT_js', cost: '原価_inT_js' },
      'その他': { table: '諸雑費計算_T', lookup: '登録単価_inT_js', qty: '数量_inT_js', cost: '原価_inT_js' },
      '床下改善商品': { table: '諸雑費計算_T', lookup: '登録単価_inT_js', qty: '数量_inT_js', cost: '原価_inT_js' },
      '外注費': { table: '諸雑費計算_T', lookup: '登録単価_inT_js', qty: '数量_inT_js', cost: '原価_inT_js' },
  
      '人件費': { table: '人件費計算_T', lookup: '登録単価_inT_js_0', qty: '数量_inT_js_0', cost: '原価_inT_js_0' },
      '薬剤代': { table: '薬剤代計算_T', lookup: '登録単価_inT_js_1', qty: '数量_inT_js_1', cost: '原価_inT_js_1' },
      '保険代': { table: '保険代計算_T', lookup: '登録単価_inT_js_2', qty: '数量_inT_js_2', cost: '原価_inT_js_2' },
      '車代': { table: '車代計算_T', lookup: '登録単価_inT_js_3', qty: '数量_inT_js_3', cost: '原価_inT_js_3' },
      'ベイトシステム代': { table: 'ベイトシステム代計算_T', lookup: '登録単価_inT_js_4', qty: '数量_inT_js_4', cost: '原価_inT_js_4' },
  
      // ここが今回の重要修正
      '付属手当': { table: '付属手当計算_T', lookup: '登録単価_inT_js_5', qty: '数量_inT_js_5', cost: '原価_inT_js_5' }
    };

    const LABOR_CATEGORY = '人件費';

    /** マスタ「諸雑費等分類」の表記ゆれを TABLE_MAP キーへ寄せる */
    const COST_CATEGORY_ALIASES = {
      ベイトシステム代計算: 'ベイトシステム代',
      薬剤費: '薬剤代',
      付属手当費: '付属手当',
      付属手当_費: '付属手当',
      労務費: '人件費'
    };

    function normalizeCostDropdownLabel(raw) {
      return String(raw ?? '').replace(/\u3000/g, ' ').trim();
    }

    function resolveCostCategoryKey(rawCat) {
      var n = normalizeCostDropdownLabel(rawCat)
        .normalize('NFKC')
        .replace(/\s+/g, ' ')
        .trim();
      if (!n) {
        return '';
      }
      if (TABLE_MAP[n]) {
        return n;
      }
      var softened = n.replace(/（[^）]*）/g, '').replace(/\s+/g, ' ').trim();
      if (softened !== n && TABLE_MAP[softened]) {
        return softened;
      }
      var mapped = COST_CATEGORY_ALIASES[n] || COST_CATEGORY_ALIASES[softened];
      if (mapped && TABLE_MAP[mapped]) {
        return mapped;
      }
      return n;
    }

    /** サブテーブルセル値をドロップダウン／文字列／数値の文字へ正規化（配列・オブジェクトは無視） */
    function scalarStringFromSubtableCell(cell) {
      if (!cell || !Object.prototype.hasOwnProperty.call(cell, 'value')) {
        return '';
      }
      var val = cell.value;
      if (val === null || val === undefined) {
        return '';
      }
      if (typeof val === 'object') {
        return '';
      }
      return normalizeCostDropdownLabel(val);
    }

    /** 分類ではないフィールドを走査から外す（原価コード・lookup などの誤一致防止） */
    function shouldSkipFieldForCategoryFallbackScan(fc) {
      var nf = String(fc || '').normalize('NFKC');
      if (/lookup/i.test(fc)) {
        return true;
      }
      if (nf.indexOf('単価') !== -1) {
        return true;
      }
      if (nf.indexOf('単位') !== -1 && nf.indexOf('分類') === -1) {
        return true;
      }
      if (nf.indexOf('数量') !== -1) {
        return true;
      }
      if (nf.indexOf('小計') !== -1) {
        return true;
      }
      if (nf.indexOf('備考') !== -1) {
        return true;
      }
      if (nf.indexOf('最低保証') !== -1) {
        return true;
      }
      /** 原価コード／原価名の列除外（分類のみ「分類」を含む想定で区別できないときは名前で除外） */
      if (nf.indexOf('コード') !== -1 && nf.indexOf('分類') === -1) {
        return true;
      }
      if (
        nf.indexOf('原価') !== -1 &&
        nf.indexOf('名') !== -1 &&
        nf.indexOf('分類') === -1
      ) {
        return true;
      }
      return false;
    }

    /** 明示コードが取れない env 向け：行全体から TABLE_MAP に載る選択肢のみ拾う */
    function scanRowForTableMapCategory(rowVals) {
      var keys = Object.keys(rowVals || {}).sort();
      for (var i = 0; i < keys.length; i++) {
        var fc = keys[i];
        if (shouldSkipFieldForCategoryFallbackScan(fc)) {
          continue;
        }
        var raw = scalarStringFromSubtableCell(rowVals[fc]);
        if (!raw) {
          continue;
        }
        var rk = resolveCostCategoryKey(raw);
        if (TABLE_MAP[rk]) {
          return { text: raw, fieldCode: fc };
        }
      }
      return { text: '', fieldCode: null };
    }

    /** 原価コード／原価名のコードが異なる場合：フィールド名パターンで走査合成 */
    function scanRowGenkaCodeNameForLookup(rowVals) {
      var keys = Object.keys(rowVals || {}).sort();
      var codePick = { text: '', fieldCode: null };
      var namePick = { text: '', fieldCode: null };
      for (var j = 0; j < keys.length; j++) {
        var fc = keys[j];
        var nf = String(fc || '').normalize('NFKC');
        if (/lookup/i.test(nf)) {
          continue;
        }
        var t = scalarStringFromSubtableCell(rowVals[fc]);
        if (!t) {
          continue;
        }
        var looksCode =
          (nf.indexOf('原価') !== -1 && nf.indexOf('コード') !== -1) ||
          nf.indexOf('原価コード') !== -1 ||
          (nf.indexOf('コスト') !== -1 && nf.indexOf('コード') !== -1);
        var looksName =
          (nf.indexOf('原価') !== -1 &&
            (nf.indexOf('名') !== -1 || nf.indexOf('名称') !== -1)) ||
          nf.indexOf('原価名') !== -1 ||
          nf.indexOf('原価名称') !== -1;

        if (looksCode && !codePick.text) {
          codePick = { text: t, fieldCode: fc };
        } else if (looksName && !namePick.text) {
          namePick = { text: t, fieldCode: fc };
        }
      }

      if (!codePick.text || !namePick.text) {
        return {
          text: '',
          synthesized: false,
          codeField: codePick.fieldCode,
          nameField: namePick.fieldCode
        };
      }
      return {
        text: codePick.text + GENKA_LOOKUP_SEPARATOR + namePick.text,
        synthesized: true,
        codeField: codePick.fieldCode,
        nameField: namePick.fieldCode
      };
    }

    /** サブテーブル行から先頭一致でスカラー文字列を取得 */
    function pickFirstSubtableScalar(rowVals, candidateFieldCodes) {
      if (!rowVals || !candidateFieldCodes || !candidateFieldCodes.length) {
        return { text: '', fieldCode: null };
      }
      for (var i = 0; i < candidateFieldCodes.length; i++) {
        var fc = candidateFieldCodes[i];
        if (!fc) {
          continue;
        }
        var s = scalarStringFromSubtableCell(rowVals[fc]);
        if (!s) {
          continue;
        }
        return { text: s, fieldCode: fc };
      }
      return { text: '', fieldCode: null };
    }

    function buildGenkaLookupFromCodeName(rowVals) {
      var codePick = pickFirstSubtableScalar(rowVals, PRODUCT_COST_GENKA_CODE_TRY);
      var namePick = pickFirstSubtableScalar(rowVals, PRODUCT_COST_GENKA_NAME_TRY);
      if (codePick.text && namePick.text) {
        return {
          text: codePick.text + GENKA_LOOKUP_SEPARATOR + namePick.text,
          synthesized: true,
          codeField: codePick.fieldCode,
          nameField: namePick.fieldCode
        };
      }
      return scanRowGenkaCodeNameForLookup(rowVals);
    }

    /**
     * API 行オブジェクトをそのままログ比較できるようにスカラーだけ抽出する。
     */
    function scalarSnapshotForCostRowDebug(rowVals) {
      var snap = {};
      Object.keys(rowVals || {})
        .sort()
        .forEach(function (k) {
          var cell = rowVals[k];
          if (!cell || !Object.prototype.hasOwnProperty.call(cell, 'value')) {
            snap[k] = null;
            return;
          }
          var val = cell.value;
          if (val !== null && typeof val === 'object') {
            snap[k] = '[object]';
            return;
          }
          snap[k] = val;
        });
      return snap;
    }

    function costExpandDebugRowsEnabled() {
      try {
        return /[?&]costExpandDebugRows=1(?:&|$)/.test(String(location.search || ''));
      } catch (e) {
        return false;
      }
    }

    /**
     * 商品マスタ原価内訳 1 行ぶんの解決結果。
     * @param {Object} rowVals costRow.value
     */
    function resolveProductMasterCostRowFields(rowVals) {
      var catPick = pickFirstSubtableScalar(rowVals, PRODUCT_COST_CATEGORY_FIELD_TRY);
      if (!catPick.text) {
        var catScan = scanRowForTableMapCategory(rowVals);
        if (catScan.text && catScan.fieldCode) {
          catPick = catScan;
        }
      }
      var category = resolveCostCategoryKey(catPick.text || '');

      var lookupPick = pickFirstSubtableScalar(rowVals, PRODUCT_COST_LOOKUP_FIELD_TRY);
      var lookupName = lookupPick.text;
      var lookupFieldUsed = lookupPick.fieldCode;
      var lookupSynthesized = false;

      if (!lookupName) {
        var syn = buildGenkaLookupFromCodeName(rowVals);
        if (syn.text) {
          lookupName = syn.text;
          lookupSynthesized = !!syn.synthesized;
          if (syn.synthesized) {
            lookupFieldUsed =
              syn.codeField && syn.nameField
                ? syn.codeField + '+' + syn.nameField + '(合成)'
                : '原価コード+原価名(合成)';
          }
        }
      }

      var qtyPick = pickFirstSubtableScalar(rowVals, PRODUCT_COST_QTY_FIELD_TRY);

      var maPick = pickFirstSubtableScalar(rowVals, PRODUCT_COST_MIN_AMOUNT_FIELD_TRY);
      var muPick = pickFirstSubtableScalar(rowVals, PRODUCT_COST_MIN_UNIT_FIELD_TRY);
      var minimumAmount =
        maPick.fieldCode != null ? rowVals[maPick.fieldCode]?.value : undefined;
      var minimumUnit =
        muPick.fieldCode != null ? rowVals[muPick.fieldCode]?.value : undefined;

      return {
        rawCategoryFromMaster: catPick.text,
        categoryFieldUsed: catPick.fieldCode,
        category: category,
        lookupName: lookupName,
        lookupFieldUsed: lookupFieldUsed,
        lookupSynthesized: lookupSynthesized,
        baseQty: toNumber(qtyPick.text, 1),
        qtyFieldUsed: qtyPick.fieldCode,
        minimumAmount: minimumAmount,
        minimumAmountFieldUsed: maPick.fieldCode,
        minimumUnit: minimumUnit,
        minimumUnitFieldUsed: muPick.fieldCode
      };
    }

    function escapeRegexForCost(s) {
      return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    /** 末尾の「inT_js_<suffix>」（suffix に _ を含む場合あり）のみ取得。インデックス無しフィールドは null */
    function extractInTJsSuffix(fieldCode) {
      const m = /inT_js_(.+)$/.exec(fieldCode || '');
      return m ? m[1] : null;
    }

    /**
     * 参照テンプレート行のフィールドコードを展開先行へ写す。
     * 参照は lookup / qty のインデックスが同一（人件費・保険など）であること。
     */
    function mapRefFieldCodeToTarget(fieldCode, refCfg, tgtCfg) {
      if (fieldCode === refCfg.lookup) return tgtCfg.lookup;
      if (fieldCode === refCfg.qty) return tgtCfg.qty;

      const srcL = extractInTJsSuffix(refCfg.lookup);
      const srcQ = extractInTJsSuffix(refCfg.qty);

      if (srcL === null || srcQ === null || srcL !== srcQ) {
        return fieldCode;
      }

      const tgtL = extractInTJsSuffix(tgtCfg.lookup);
      const tgtQ = extractInTJsSuffix(tgtCfg.qty);

      if (tgtL === null || tgtQ === null) {
        return fieldCode;
      }

      var reEnd = new RegExp('inT_js_' + escapeRegexForCost(srcQ) + '$');

      if (tgtL === tgtQ) {
        return fieldCode.replace(reEnd, 'inT_js_' + tgtQ);
      }
      if (/^登録単価/.test(fieldCode)) {
        return fieldCode.replace(reEnd, 'inT_js_' + tgtL);
      }
      if (/^数量/.test(fieldCode)) {
        return fieldCode.replace(reEnd, 'inT_js_' + tgtQ);
      }
      return fieldCode.replace(reEnd, 'inT_js_' + tgtQ);
    }

    /** テーブルが0行のときでも pushCostRow が成立するよう、別テーブル行から構造のみ合成する */
    function buildSyntheticTemplateRow(referenceRowSnap, refCfg, tgtCfg) {
      const newSnap = {
        id: referenceRowSnap && referenceRowSnap.id,
        value: {}
      };
      Object.keys((referenceRowSnap && referenceRowSnap.value) || {}).forEach(function (k) {
        const nk = mapRefFieldCodeToTarget(k, refCfg, tgtCfg);
        newSnap.value[nk] = referenceRowSnap.value[k];
      });
      return newSnap;
    }

    /**
     * テンプレがある「inT_js_*」の表を検索。
     */
    function findReferenceTemplateAndCfg(templateRows) {
      const preference = [
        LABOR_CATEGORY,
        '保険代',
        '薬剤代',
        '車代',
        'ベイトシステム代'
      ];

      for (let i = 0; i < preference.length; i++) {
        var cfg = TABLE_MAP[preference[i]];
        if (!cfg) continue;
        var tpl = templateRows[cfg.table];
        if (!tpl || !tpl.value) continue;

        var sl = extractInTJsSuffix(cfg.lookup);
        var sq = extractInTJsSuffix(cfg.qty);

        if (sl === null || sq === null || sl !== sq) {
          continue;
        }
        return { tpl: tpl, refCfg: cfg };
      }
      return null;
    }

    function fillMissingSyntheticTemplates(templateRows) {
      var ref = findReferenceTemplateAndCfg(templateRows);
      if (!ref) {
        return;
      }

      var seenTbl = {};
      Object.values(TABLE_MAP).forEach(function (cfg) {
        if (seenTbl[cfg.table]) return;
        seenTbl[cfg.table] = true;
        if (templateRows[cfg.table]) return;

        if (extractInTJsSuffix(cfg.lookup) === null || extractInTJsSuffix(cfg.qty) === null) {
          return;
        }

        templateRows[cfg.table] = buildSyntheticTemplateRow(ref.tpl, ref.refCfg, cfg);
      });
    }

    /**
     * まとめるモード時に追加する単一ルックアップ文言（マスタの表示と一致させる）。
     * 原価ID 1／原価コード 1／原価名「人件費　1人工」に対応した取得キー想定。
     */
    const LABOR_MERGED_LOOKUP_LABEL = '1｜人件費　1人工';

    /** @returns {'stack'|'summary'} */
    function getCostExpandMode() {
      const el = document.querySelector(
        '#cost-expand-ui input[name="cost_expand_mode"]:checked'
      );
      return el && el.value === 'summary' ? 'summary' : 'stack';
    }

    /**
     * 日当たり人工の集約対象か（将来は costRowValue の専用フィールドで判定しやすいよう分離）
     * @param {string} category
     * @param {string} lookupName
     * @param {Object} costRowValue 原価内訳_T の1行 value
     */
    function isDailyLaborCost(category, lookupName, costRowValue) {
      if (category !== LABOR_CATEGORY) {
        return false;
      }
      /* 将来: costRowValue 側のフラグフィールドで判定する場合はここに追加 */
      const name = String(lookupName || '').trim();
      if (!name) {
        return false;
      }
      return name.indexOf('日当たり') !== -1 || name.indexOf('人工') !== -1;
    }

    /**
     * まとめるモードで、日当たり人工由来が1件でもあれば共通の「1｜人件費　1人工」1行のみ追加（数量は空で手入力可）。
     * @param {boolean} placeholderNeeded
     */
    function pushLaborMergedPlaceholderIfNeeded(record, placeholderNeeded, templateRows) {
      if (!placeholderNeeded) {
        return;
      }
      pushCostRow(record, LABOR_CATEGORY, LABOR_MERGED_LOOKUP_LABEL, null, templateRows, {
        leaveQtyEmpty: true
      });
    }

    function escapeQuery(value) {
      return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    }
  
    function toNumber(value, fallback = 0) {
      if (value === null || value === undefined || value === '') return fallback;
      const n = Number(String(value).replace(/,/g, '').trim());
      return Number.isFinite(n) ? n : fallback;
    }

    /** マスタ原価行の単位フィールドから表示値を読む（複数コードを順に試す） */
    function readProductCostUnitRawFromMasterRow(masterCostRowVals) {
      if (!masterCostRowVals) {
        return '';
      }
      var i;
      var order =
        PRODUCT_COST_UNIT_FIELD_TRY_ORDER && PRODUCT_COST_UNIT_FIELD_TRY_ORDER.length
          ? PRODUCT_COST_UNIT_FIELD_TRY_ORDER
          : ['単位', '単位_inT'];
      for (i = 0; i < order.length; i++) {
        var fc = order[i];
        var cell = masterCostRowVals[fc];
        if (
          cell != null &&
          cell.value !== null &&
          cell.value !== undefined &&
          String(cell.value).trim() !== ''
        ) {
          return String(cell.value);
        }
      }
      return '';
    }

    /** 単位ドロップダウン比較用（NFKC・全角スペース正規化） */
    function normalizeProductCostMasterUnitLabel(raw) {
      return String(raw ?? '')
        .normalize('NFKC')
        .replace(/\u3000/g, ' ')
        .trim();
    }

    /** 単位が「式」のとき本数計算しない（係数適用しない）ためのフラグに用いる */
    function masterCostUnitIsShiki(masterCostRowVals) {
      return normalizeProductCostMasterUnitLabel(readProductCostUnitRawFromMasterRow(masterCostRowVals)) === '式';
    }

    /**
     * 請求側の単位タイプ expense_type が「式」のときのみ真（未入力は false）。
     * 付属手当の数量固定は単位列フォールバック付きで masterCostTreatAsShikiForFusokuCostQty を使う。
     */
    function masterCostExpenseTypeIsShiki(masterCostRowVals) {
      var etPick = pickFirstSubtableScalar(
        masterCostRowVals,
        PRODUCT_COST_EXPENSE_TYPE_FIELD_TRY
      );
      if (!etPick.text) {
        return false;
      }
      return normalizeProductCostMasterUnitLabel(etPick.text) === '式';
    }

    /**
     * 付属手当計算_T 展開の数量固定用：expense_type「式」を優先し、未設定時はマスタ単位列「式」でも真。
     * （expense_type 未入力でルックアップ先だけ「式」になる行での取りこぼし防止）
     */
    function masterCostTreatAsShikiForFusokuCostQty(masterCostRowVals) {
      return (
        masterCostExpenseTypeIsShiki(masterCostRowVals) ||
        masterCostUnitIsShiki(masterCostRowVals)
      );
    }

    /**
     * 原価名に「その他」があっても、括弧書き （その他） のステンキャップ系や AG は本数算出へ回すため
     * 「その他→固定1」ルールから外すか。
     */
    function baitBypassSonotaFixedOneLookup(lookupName) {
      var nm = String(lookupName ?? '');
      if (nm.indexOf('ステンキャップ') !== -1) {
        return true;
      }
      var nfk = nm.normalize('NFKC').replace(/\u3000/g, ' ');
      if (nfk.indexOf('AG') !== -1 && /\(\s*その他\s*\)/.test(nfk)) {
        return true;
      }
      return false;
    }

    /**
     * 商品名に「ベイト工法」を含む行のみ、原価内訳_T 展開先の数量を原価名で変換する。
     * 見積項目_T の数量・単価・小計は触らない（本関数は展開数量のみ）。
     * 外周 m は空・0・非数値のとき 0 扱い（NaN にしない）。
     * 本数 = Math.ceil(外周m / BAIT_STATION_INTERVAL_M)、外周が無効なら本数 0。
     *
     * 優先順位：
     * ① マスタ単位が「式」→ 固定 1／または原価名に「その他」（ただし「ステンキャップ」および「AG」「(その他)」併記は除く）
     * ② 「ステーション」「デバイス」「ステンキャップ」「AG」（かつ括弧その他）、を含む原価名 → 本数（単位「個」も含む）
     * ③ ベイト代 → 本数 × 係数（②より先に判定し、「ダブルステーション」と「ベイト代」が併記の行での誤適用を防ぐ）
     * ④ モリ／モニ／人件費 → 1
     */
    function computeExpandedCostQtyForEstimateRow(
      productName,
      lookupName,
      estimateRowVals,
      estimateQty,
      baseQty,
      masterCostRowVals
    ) {
      if (String(productName || '').indexOf('ベイト工法') === -1) {
        return estimateQty * baseQty;
      }

      var perimeterM = toNumber(estimateRowVals[ESTIMATE_QTY_FIELD]?.value, 0);
      var nm = String(lookupName || '');
      var bunkisu =
        perimeterM > 0 ? Math.ceil(perimeterM / BAIT_STATION_INTERVAL_M) : 0;

      if (
        masterCostUnitIsShiki(masterCostRowVals) ||
        (nm.indexOf('その他') !== -1 && !baitBypassSonotaFixedOneLookup(nm))
      ) {
        return 1;
      }

      if (nm.indexOf('ベイト代') !== -1) {
        if (bunkisu === 0) {
          return 0;
        }
        var coef = 1;
        if (nm.indexOf('初年度') !== -1) {
          coef = 0.4;
        } else if (nm.indexOf('2年目') !== -1) {
          coef = 0.2;
        } else if (nm.indexOf('継続') !== -1) {
          coef = 0.2;
        }
        return bunkisu * coef;
      }

      var nk = nm.normalize('NFKC').replace(/\u3000/g, ' ');
      if (
        nm.indexOf('ステーション') !== -1 ||
        nm.indexOf('デバイス') !== -1 ||
        nm.indexOf('ステンキャップ') !== -1 ||
        (nk.indexOf('AG') !== -1 && /\(\s*その他\s*\)/.test(nk))
      ) {
        return bunkisu;
      }

      if (
        nm.indexOf('モリタリング代') !== -1 ||
        nm.indexOf('モニタリング代') !== -1 ||
        nm.indexOf('人件費') !== -1
      ) {
        return 1;
      }

      var existing = estimateQty * baseQty;
      if (!Number.isFinite(existing)) {
        return 1;
      }
      return existing;
    }

    function debugCostExpandSkip(reason, detail) {
      console.debug('[原価展開][skip]', reason, detail || '');
    }

    /** 0 / 空 / undefined は金額ソースとして無効（小計・金額・単価いずれも） */
    function isValidMoneySourceRaw(raw) {
      if (raw === undefined || raw === null) {
        return false;
      }
      if (typeof raw === 'string' && String(raw).trim() === '') {
        return false;
      }
      const n = toNumber(raw, NaN);
      return Number.isFinite(n) && n !== 0;
    }

    function hasInputValue(value) {
      return value !== null && value !== undefined && String(value).trim() !== '';
    }

    function normalizeSalesRateLookupName(raw) {
      return String(raw ?? '')
        .normalize('NFKC')
        .replace(/\r\n|\r|\n/g, ' ')
        .replace(/[\s\u3000]+/g, '')
        .replace(/[/／｜|・.．、，,]+/g, '');
    }

    function normalizedLookupHasAllSidePenezarb(nameNormalized) {
      const fullKey = normalizeSalesRateLookupName('オールサイドペネザーブ');
      if (fullKey && nameNormalized.indexOf(fullKey) !== -1) {
        return true;
      }
      const ks = normalizeSalesRateLookupName('オールサイド');
      const kp = normalizeSalesRateLookupName('ペネザーブ');
      return ks && kp && nameNormalized.indexOf(ks) !== -1 && nameNormalized.indexOf(kp) !== -1;
    }

    function isSalesRateCostTarget(lookupName) {
      const name = normalizeSalesRateLookupName(lookupName);
      if (
        name.indexOf(normalizeSalesRateLookupName('モクボープラグ手当')) !== -1
      ) {
        return true;
      }
      return normalizedLookupHasAllSidePenezarb(name);
    }

    /** ログ用：モクボープラグ手当（見積行ベース算出の確認） */
    function isSalesRateMokuboPlugLookup(lookupName) {
      const needle = normalizeSalesRateLookupName('モクボープラグ手当');
      const name = normalizeSalesRateLookupName(lookupName);
      return needle && name.indexOf(needle) !== -1;
    }

    /**
     * lookup 適用などで付属テーブルの原価だけ 0 に戻る問題への対処。
     * 原価コード lookup フィールドは変更せず costField のみ設定する。
     */
    function scheduleDeferredFusokuSalesRateOverrides(salesRateOverridePlans) {
      var delayMs = 400;
      var plansCount =
        salesRateOverridePlans && salesRateOverridePlans.length
          ? salesRateOverridePlans.length
          : 0;

      console.debug('[deferredFusokuCost][scheduled]', {
        plansCount: plansCount,
        delayMs: delayMs
      });

      if (!salesRateOverridePlans || salesRateOverridePlans.length === 0) {
        return;
      }

      var fusCfg = TABLE_MAP['付属手当'];
      if (!fusCfg) {
        console.debug('[deferredFusokuCost]', { message: 'TABLE_MAP に付属手当なし' });
        return;
      }

      var lookupCellCodeFusoku = fusCfg.lookup;

      window.setTimeout(function () {
        console.debug('[原価展開][deferredFusokuCost]', {
          message: 'setTimeout経過、kintone.app.record.get で再適用開始',
          planCount: salesRateOverridePlans.length,
          delayMs: delayMs,
          lookupCellCodeUntouched: lookupCellCodeFusoku
        });

        var latestCur = kintone.app.record.get();
        var latestRecord = latestCur.record;
        var rows =
          latestRecord[fusCfg.table] && Array.isArray(latestRecord[fusCfg.table].value)
            ? latestRecord[fusCfg.table].value
            : null;

        if (!rows || !rows.length) {
          console.debug('[原価展開][deferredFusokuCost]', {
            message: '付属テーブル行なし',
            tableCode: fusCfg.table
          });
          return;
        }

        var consumedRowIndexes = {};

        salesRateOverridePlans.forEach(function (plan, planIdx) {
          var matched = false;
          var rr;
          for (rr = 0; rr < rows.length; rr++) {
            if (consumedRowIndexes[rr]) {
              continue;
            }
            var rowSnapVal = rows[rr].value || {};
            var luCell = rowSnapVal[lookupCellCodeFusoku];
            var luVal = luCell && luCell.value;
            var luTrim = luVal != null && String(luVal).trim() !== '';
            var luNorm = luTrim ? normalizeSalesRateLookupName(luVal) : '';
            var planNorm = normalizeSalesRateLookupName(plan.lookupName);
            if (luTrim && luNorm === planNorm && planNorm !== '') {
              consumedRowIndexes[rr] = true;
              matched = true;

              var costCell = rowSnapVal[plan.costField];
              var oldValue = costCell ? costCell.value : undefined;
              var finalNumeric = Number(plan.finalCost);

              if (costCell) {
                costCell.value = finalNumeric;
              }

              console.debug('[原価展開][deferredFusokuCost][reapplied]', {
                lookupName: plan.lookupName,
                oldValue: oldValue,
                finalCost: finalNumeric,
                tableCode: plan.tableCode,
                costField: plan.costField,
                planIdx: planIdx,
                fusokuRowIndex: rr
              });
              break;
            }
          }

          if (!matched) {
            console.debug('[原価展開][deferredFusokuCost]', {
              message: 'lookupName が一致する行が見つからず',
              lookupName: plan.lookupName,
              tableCode: plan.tableCode,
              costField: plan.costField,
              planIdx: planIdx
            });
          }
        });

        kintone.app.record.set({ record: latestRecord });
      }, delayMs);
    }

    /**
     * 見積行ベース金額:
     * （指定順の単一金額列）→ 単価×数量 → 単価（いずれも 0/空/undefined は無効）
     */
    function estimateRowBaseAmountPieces(rowVals, dbgCtx) {
      dbgCtx = dbgCtx || {};
      var fieldCodesSorted = Object.keys(rowVals || {}).concat().sort();
      console.debug(
        '[原価展開][estimateRowBaseAmountPieces]',
        Object.assign(
          {},
          dbgCtx.rowIndex_estimate !== undefined
            ? { rowIndex_estimate: dbgCtx.rowIndex_estimate }
            : {},
          {
            msg: '見積項目_T の1行(row.value に相当するオブジェクト)のフィールドコード一覧',
            fieldCodesSorted: fieldCodesSorted
          }
        )
      );
      var valueByCode = {};

      fieldCodesSorted.forEach(function (fc) {
        var cell = rowVals[fc];
        valueByCode[fc] = {
          type: cell && cell.type,
          value: cell && cell.value
        };
      });
      console.debug(
        '[原価展開][estimateRowBaseAmountPieces]',
        dbgCtx.rowIndex_estimate !== undefined
          ? { rowIndex_estimate: dbgCtx.rowIndex_estimate }
          : {},
        '各フィールドの value （金額欄コード特定用）:',
        valueByCode
      );

      var i;
      var seq = ESTIMATE_BASE_AMOUNT_FIELD_SEQUENCE;
      for (i = 0; i < seq.length; i++) {
        var sc = seq[i];
        var sraw = rowVals[sc]?.value;
        if (isValidMoneySourceRaw(sraw)) {
          return {
            amount: toNumber(sraw, 0),
            source: String(sc)
          };
        }
      }

      var unitRaw = rowVals[ESTIMATE_UNIT_FIELD]?.value;
      var qtyRaw = rowVals[ESTIMATE_QTY_FIELD]?.value;

      if (isValidMoneySourceRaw(unitRaw) && isValidMoneySourceRaw(qtyRaw)) {
        var up = toNumber(unitRaw, NaN);
        var qp = toNumber(qtyRaw, NaN);
        var prodUq = up * qp;

        if (Number.isFinite(prodUq) && prodUq !== 0) {
          return {
            amount: prodUq,
            source:
              String(ESTIMATE_UNIT_FIELD) + '×' + String(ESTIMATE_QTY_FIELD)
          };
        }
      }

      if (isValidMoneySourceRaw(unitRaw)) {
        return {
          amount: toNumber(unitRaw, 0),
          source: String(ESTIMATE_UNIT_FIELD)
        };
      }

      return {
        amount: 0,
        source: '(なし)'
      };
    }

    /**
     * 付属手当系: 最低保証額_js は発生閾値。空なら常に10%。値ありなら base >= 閾値 のときだけ10%。
     */
    function calculateSalesRateCostBase(baseAmount, minimumAmount) {
      const amt = Number.isFinite(Number(baseAmount)) ? Number(baseAmount) : toNumber(baseAmount, 0);
      if (!hasInputValue(minimumAmount)) {
        return Math.round(amt * 0.1);
      }

      const minimum = toNumber(minimumAmount, 0);

      return amt >= minimum ? Math.round(amt * 0.1) : 0;
    }
  
    function emptyValueFor(field) {
      if (!field) return '';
      if (Array.isArray(field.value)) return [];
      return '';
    }
  
    function cloneBlankRow(templateRow) {
      const newRow = {
        id: null,
        value: {}
      };
  
      Object.keys(templateRow.value || {}).forEach(function (fieldCode) {
        const field = templateRow.value[fieldCode];
  
        newRow.value[fieldCode] = {
          type: field.type,
          value: emptyValueFor(field)
        };
  
        if (field.lookup !== undefined) {
          newRow.value[fieldCode].lookup = false;
        }
      });
  
      return newRow;
    }
  
    function clearTargetTables(record) {
      const done = new Set();
  
      Object.values(TABLE_MAP).forEach(function (cfg) {
        if (done.has(cfg.table)) return;
        if (record[cfg.table]) record[cfg.table].value = [];
        done.add(cfg.table);
      });
    }
  
    async function fetchProduct(productName) {
      const query = `${PRODUCT_QUERY_FIELD} = "${escapeQuery(productName)}" limit 1`;
  
      const resp = await kintone.api(
        kintone.api.url('/k/v1/records', true),
        'GET',
        {
          app: PRODUCT_APP_ID,
          query: query
        }
      );
  
      return resp.records && resp.records.length ? resp.records[0] : null;
    }
  
    function getTemplateRow(record, tableCode) {
      const table = record[tableCode];
      if (!table || !Array.isArray(table.value) || table.value.length === 0) {
        return null;
      }
      return table.value[0];
    }
  
    /** @param {Object} [options] leaveQtyEmpty: 数量フィールドは空にし手入力させる */
    function pushCostRow(record, category, lookupName, qty, templateRows, options) {
      options = options || {};
      var leaveQtyEmpty = !!options.leaveQtyEmpty;
      var overrideFields = options.overrideFields || {};
      var overrideFieldCodes = Object.keys(overrideFields);

      const cfg = TABLE_MAP[category];

      if (!cfg) {
        debugCostExpandSkip('TABLE_MAP_miss_category', {
          category: category,
          lookupName: lookupName
        });
        console.warn('[原価展開] 未対応分類:', category);
        return;
      }

      if (!record[cfg.table]) {
        debugCostExpandSkip('record_table_missing', {
          category: category,
          table: cfg.table,
          lookupName: lookupName
        });
        console.warn('[原価展開] テーブルなし:', cfg.table);
        return;
      }

      const templateRow = templateRows[cfg.table];
      if (!templateRow) {
        debugCostExpandSkip('template_row_missing', {
          category: category,
          table: cfg.table,
          lookupName: lookupName
        });
        console.warn('[原価展開] テンプレート行なし:', cfg.table);
        return;
      }

      const newRow = cloneBlankRow(templateRow);

      if (!newRow.value[cfg.lookup]) {
        debugCostExpandSkip('lookup_cell_missing_after_clone', {
          category: category,
          table: cfg.table,
          lookupCode: cfg.lookup,
          lookupName: lookupName
        });
        console.warn('[原価展開] lookupフィールドなし:', cfg.table, cfg.lookup);
        return;
      }

      if (!newRow.value[cfg.qty]) {
        debugCostExpandSkip('qty_cell_missing_after_clone', {
          category: category,
          table: cfg.table,
          qtyCode: cfg.qty,
          lookupName: lookupName
        });
        console.warn('[原価展開] 数量フィールドなし:', cfg.table, cfg.qty);
        return;
      }

      newRow.value[cfg.lookup].value = lookupName || '';
      newRow.value[cfg.lookup].lookup = true;
      const qtyCell = newRow.value[cfg.qty];
      if (leaveQtyEmpty) {
        qtyCell.value = null;
        qtyCell.value = '';
      } else {
        qtyCell.value = qty;
      }

      /** push 直前に override を最終適用（テンプレ・途中代入で cost が上書きされないように） */
      overrideFieldCodes.forEach(function (fieldCode) {
        if (!newRow.value[fieldCode]) {
          console.warn('[原価展開] overrideフィールドなし:', cfg.table, fieldCode);
          return;
        }
        newRow.value[fieldCode].value = overrideFields[fieldCode];
      });

      if (overrideFieldCodes.length) {
        console.debug('[原価展開] overrideFields finalized', {
          table: cfg.table,
          lookupName: lookupName,
          fieldCodes: overrideFieldCodes
        });
      }

      record[cfg.table].value.push(newRow);
    }
  
    async function rebuildCostTables(mode) {
      const expandMode = mode === 'summary' ? 'summary' : 'stack';
      console.debug('[原価展開]', {
        message:
          'rebuildCostTables: seenCostCodes / seenLookupNames / groupedCosts / mergeCostRows は未定義・未使用。人件費集約は summary モードのみ。'
      });

      const current = kintone.app.record.get();
      const record = current.record;

      const templateRows = {};
      Object.values(TABLE_MAP).forEach(function (cfg) {
        if (!templateRows[cfg.table]) {
          templateRows[cfg.table] = getTemplateRow(record, cfg.table);
        }
      });

      fillMissingSyntheticTemplates(templateRows);

      clearTargetTables(record);

      var laborMergedPlaceholderNeeded = false;
      /** @type {{ lookupName:string, tableCode:string, costField:string, finalCost:number }[]} */
      var salesRateOverridePlans = [];

      for (
        let rowIndex = 0;
        ;
        rowIndex++
      ) {
        var liveEstimateTable =
          kintone.app.record.get().record[ESTIMATE_ITEM_TABLE]?.value || [];

        if (rowIndex >= liveEstimateTable.length) break;

        const estimateRowSnap = liveEstimateTable[rowIndex];
        const row = estimateRowSnap.value || {};
        const productName = row[ESTIMATE_PRODUCT_FIELD]?.value;

        /** クリック時点の入力を毎回取り直し（単価・数量・小計の未確定にも追従） */
        var estimateQty = toNumber(row[ESTIMATE_QTY_FIELD]?.value, 1);
        var estimateBasePieces = estimateRowBaseAmountPieces(row, {
          rowIndex_estimate: rowIndex
        });

        var subtotalRawDbg = row[ESTIMATE_SUBTOTAL_FIELD]?.value;
        var unitPriceRawDbg = row[ESTIMATE_UNIT_FIELD]?.value;

        if (!productName) {
          debugCostExpandSkip('estimate_row_no_product_name', { rowIndex: rowIndex });
          continue;
        }

        const product = await fetchProduct(productName);

        if (!product) {
          debugCostExpandSkip('product_master_not_found', { productName: productName });
          console.warn('[原価展開] 商品マスタ未取得:', productName);
          continue;
        }

        const costRows = product[PRODUCT_COST_TABLE]?.value || [];

        costRows.forEach(function (costRow) {
          const v = costRow.value || {};

          var resolved = resolveProductMasterCostRowFields(v);
          var rawCategoryFromMaster = resolved.rawCategoryFromMaster;
          var category = resolved.category;
          var lookupName = resolved.lookupName;
          var baseQty = resolved.baseQty;
          var minimumAmount = resolved.minimumAmount;
          var minimumUnit = resolved.minimumUnit;

          if (costExpandDebugRowsEnabled()) {
            console.debug('[原価展開][masterRowProbe]', {
              estimateAppId: kintone.app.getId(),
              productMasterAppId: PRODUCT_APP_ID,
              productName: productName,
              rowIndex_estimate: rowIndex,
              resolvedMasterFields: resolved,
              scalarSnapshotSortedKeys: scalarSnapshotForCostRowDebug(v)
            });
          }

          var cfg = TABLE_MAP[category];
          var calculatedSalesRateCost;

          /** ユーザー指定 PROBE: 付属手当 × オールサイドペネザーブ × コストコード39相当 */
          if (
            category === '付属手当' &&
            String(lookupName).indexOf('オールサイドペネザーブ') !== -1 &&
            /^39\s*[｜|]/.test(String(lookupName).trim())
          ) {
            console.debug(
              '[原価展開][PROBE オールサイドペネザーブ｜39｜付属手当][loopEntry]',
              {
                productName: productName,
                rawCategoryFromMaster: rawCategoryFromMaster,
                categoryResolved: category,
                lookupName: lookupName,
                rowIndex_estimate: rowIndex
              }
            );
          }

          if (!TABLE_MAP[category]) {
            console.warn('[原価展開][skip][unsupported_category]', {
              reason: 'unsupported_category_SKIP_before_push',
              unsupportedCategoryValue_JSON: JSON.stringify(rawCategoryFromMaster || ''),
              categoryResolved_JSON: JSON.stringify(category || ''),
              categoryFieldUsed: resolved.categoryFieldUsed,
              lookupNameForRef: lookupName,
              adoptedLookupSource: resolved.lookupFieldUsed,
              lookupSynthesized: resolved.lookupSynthesized,
              productName: productName,
              estimateAppId: kintone.app.getId(),
              productMasterAppId: PRODUCT_APP_ID,
              subtableFieldCodes: Object.keys(v).sort()
            });
            debugCostExpandSkip('unsupported_category_SKIP_before_push', {
              categoryResolved: category,
              rawCategoryFromMaster: rawCategoryFromMaster,
              lookupName: lookupName,
              productName: productName,
              categoryFieldUsed: resolved.categoryFieldUsed
            });
          }

          if (!lookupName) {
            var snap = scalarSnapshotForCostRowDebug(v);
            var codeHint = pickFirstSubtableScalar(v, PRODUCT_COST_GENKA_CODE_TRY);
            var nameHint = pickFirstSubtableScalar(v, PRODUCT_COST_GENKA_NAME_TRY);
            var lkHint = pickFirstSubtableScalar(v, PRODUCT_COST_LOOKUP_FIELD_TRY);
            console.warn('[原価展開][skip][empty_genka_lookup_name]', {
              reason: 'empty_genka_lookup_name',
              productName: productName,
              rawCategoryFromMaster: rawCategoryFromMaster,
              categoryResolved_JSON: JSON.stringify(category || ''),
              estimateAppId: kintone.app.getId(),
              productMasterAppId: PRODUCT_APP_ID,
              hints: {
                原価コード候補: codeHint,
                原価名候補: nameHint,
                genka_lookup候補: lkHint
              },
              scalarSnapshotSortedKeys: snap
            });
            debugCostExpandSkip('empty_genka_lookup_name', {
              productName: productName,
              rawCategoryFromMaster: rawCategoryFromMaster,
              scalarSnapshotSortedKeys: snap
            });
            return;
          }

          if (cfg && cfg.cost && isSalesRateCostTarget(lookupName)) {
            calculatedSalesRateCost = calculateSalesRateCostBase(
              estimateBasePieces.amount,
              minimumAmount
            );

            /** category は resolveCostCategoryKey 済み（categoryResolved と同値） */
            var categoryResolved = category;

            if (
              categoryResolved === '付属手当' &&
              isSalesRateCostTarget(lookupName) &&
              Number.isFinite(calculatedSalesRateCost)
            ) {
              var fusCfgDeferred = TABLE_MAP['付属手当'];
              if (fusCfgDeferred && fusCfgDeferred.table && fusCfgDeferred.cost) {
                salesRateOverridePlans.push({
                  lookupName: lookupName,
                  tableCode: fusCfgDeferred.table,
                  costField: fusCfgDeferred.cost,
                  finalCost: Number(calculatedSalesRateCost)
                });
                console.debug('[deferredFusokuCost][plan pushed]', {
                  lookupName: lookupName,
                  finalCost: Number(calculatedSalesRateCost),
                  tableCode: fusCfgDeferred.table,
                  costField: fusCfgDeferred.cost,
                  plansCount: salesRateOverridePlans.length,
                  categoryResolved: categoryResolved
                });
              }
            }
          }

          if (isSalesRateMokuboPlugLookup(lookupName)) {
            console.debug('[原価展開][モクボープラグ手当]', {
              lookupName: lookupName,
              baseAmount: estimateBasePieces.amount,
              minimumAmount: minimumAmount,
              calculatedCost: calculatedSalesRateCost,
              adoptedFieldCode: estimateBasePieces.source
            });
          }

          console.debug('[rebuildCostTables]', {
            商品名: productName,
            lookupName: lookupName,
            categoryResolved: category,
            lookupSource: resolved.lookupFieldUsed,
            lookupSynthesized: resolved.lookupSynthesized,
            raw諸雑費等分類: rawCategoryFromMaster,
            adoptedCategoryField: resolved.categoryFieldUsed,
            adoptedQtyField: resolved.qtyFieldUsed,
            minimumAmount: minimumAmount,
            minimumAmountFieldUsed: resolved.minimumAmountFieldUsed,
            minimumUnit: minimumUnit,
            minimumUnitFieldUsed: resolved.minimumUnitFieldUsed,
            展開先テーブル: cfg ? cfg.table : '(未対応)',
            'cfg.cost': cfg ? cfg.cost : '(なし)',
            小計_見積_inT: subtotalRawDbg,
            単価_見積_inT_js: unitPriceRawDbg,
            ベース算出: estimateBasePieces.source,
            ベース金額: estimateBasePieces.amount,
            calculatedSalesRateCost: calculatedSalesRateCost,
            mergeKey_dummy_category_plus_lookup_only:
              'マージしない·実キー:' + category + '||' + lookupName,
            '(scriptに seenCostCodes/seenLookupNames/groupedCosts/merge は無い)': ''
          });

          var lineQty = computeExpandedCostQtyForEstimateRow(
            productName,
            lookupName,
            row,
            estimateQty,
            baseQty,
            v
          );

          /** 付属手当計算_T×マスタ「式」（expense_type または単位）のとき数量1固定 */
          if (
            category === '付属手当' &&
            masterCostTreatAsShikiForFusokuCostQty(v)
          ) {
            lineQty = 1;
          }

          if (
            category === LABOR_CATEGORY &&
            expandMode === 'summary' &&
            isDailyLaborCost(category, lookupName, v)
          ) {
            debugCostExpandSkip('labor_merge_summary_human_day_skip_emit', {
              expandMode: expandMode,
              lookupName: lookupName,
              productName: productName
            });
            laborMergedPlaceholderNeeded = true;
            return;
          }

          var pushOptions = {};

          cfg = TABLE_MAP[category];
          if (cfg && cfg.cost && isSalesRateCostTarget(lookupName)) {
            pushOptions.overrideFields = {};
            pushOptions.overrideFields[cfg.cost] = calculatedSalesRateCost;
          }

          if (category === '付属手当') {
            console.debug('[原価展開][付属手当・pushCostRow直前]', {
              category: category,
              lookupName: lookupName,
              cfgTable: cfg ? cfg.table : '(TABLE_MAP_miss)',
              cfgCost: cfg ? cfg.cost : '(TABLE_MAP_miss)',
              calculatedCost: calculatedSalesRateCost,
              overrideFields_preview: pushOptions.overrideFields || null
            });
          }

          pushCostRow(record, category, lookupName, lineQty, templateRows, pushOptions);
        });
      }

      pushLaborMergedPlaceholderIfNeeded(record, laborMergedPlaceholderNeeded, templateRows);

      /** UI 側の見積項目が古いオブジェクトだと編集値を上書きするため反映直前に同期 */
      const liveFinalize = kintone.app.record.get().record;
      const estLive = liveFinalize[ESTIMATE_ITEM_TABLE];
      if (estLive && record[ESTIMATE_ITEM_TABLE]) {
        record[ESTIMATE_ITEM_TABLE].value = estLive.value;
      }

      var fusokuPlansCountBeforeSchedule = salesRateOverridePlans.length;
      console.debug('[deferredFusokuCost][before schedule]', {
        plansCount: fusokuPlansCountBeforeSchedule
      });

      kintone.app.record.set({ record: record });
      if (fusokuPlansCountBeforeSchedule > 0) {
        scheduleDeferredFusokuSalesRateOverrides(salesRateOverridePlans);
      }
    }
  
    kintone.events.on([
      'app.record.create.show',
      'app.record.edit.show'
    ], function (event) {
      const space = kintone.app.record.getSpaceElement('cost_expand_button_space');
      if (!space) return event;

      if (document.getElementById('cost-expand-ui')) return event;

      const wrap = document.createElement('div');
      wrap.id = 'cost-expand-ui';
      wrap.style.margin = '8px 0';
      wrap.style.fontSize = '12px';

      const modeTitle = document.createElement('div');
      modeTitle.style.fontWeight = '600';
      modeTitle.style.marginBottom = '6px';
      modeTitle.textContent = '原価展開モード';
      wrap.appendChild(modeTitle);

      function addRadio(value, labelText, checked) {
        const lbl = document.createElement('label');
        lbl.style.display = 'block';
        lbl.style.marginBottom = '4px';
        lbl.style.cursor = 'pointer';

        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'cost_expand_mode';
        input.value = value;
        input.checked = !!checked;
        input.style.marginRight = '6px';
        input.style.verticalAlign = 'middle';

        lbl.appendChild(input);
        lbl.appendChild(document.createTextNode(labelText));
        wrap.appendChild(lbl);
      }

      addRadio('stack', '積み上げる', true);
      addRadio('summary', 'まとめる（日当たり人工を集約）', false);

      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '原価自動反映';
      button.style.padding = '8px 14px';
      button.style.marginTop = '8px';
      button.style.border = '1px solid #999';
      button.style.borderRadius = '6px';
      button.style.background = '#fff';
      button.style.cursor = 'pointer';

      button.onclick = async function () {
        button.disabled = true;
        button.textContent = '原価展開中...';

        try {
          await rebuildCostTables(getCostExpandMode());
          button.textContent = '原価自動反映';
        } catch (error) {
          console.error('[原価展開] エラー:', error);
          alert('原価内訳の展開でエラーが発生しました。コンソールを確認してください。');
          button.textContent = '原価自動反映';
        } finally {
          button.disabled = false;
        }
      };

      wrap.appendChild(button);
      space.appendChild(wrap);
      return event;
    });
  })();
