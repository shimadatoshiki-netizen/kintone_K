//kintone 工事管理_請求入力必須警告ダイアログ.js
(function () {
    'use strict';
  
    // "確定T" がチェックされているかを幅広く判定
    function isChecked(v) {
      if (v === true) return true;                 // 真偽値
      if (Array.isArray(v)) return v.length > 0;   // チェックボックス（配列）
      if (typeof v === 'string') return v === '1' || v.toLowerCase() === 'true';
      if (typeof v === 'number') return v === 1;
      return false;
    }
  
    // 値が「未入力」かの判定（0 は入力済みとして扱う）
    function isEmpty(val) {
      return val === null || val === undefined || val === '';
    }
  
    kintone.events.on(['app.record.create.submit', 'app.record.edit.submit'], function (event) {
      const record = event.record;
  
      const name = record['請求先ご氏名']?.value;     // 文字列(1行)など
      const total = record['契約総額']?.value;         // 数値フィールド想定
      const table = record['請求履歴T']?.value || [];
  
      // 確定T が「チェック済み」の行のみ抽出（チェックボックス/真偽値どちらでも可）
      const confirmedRows = table.filter(row => {
        const v = row.value['確定T']?.value;
        return isChecked(v);
      });
  
      // 確定行が1つでもあるときだけチェックする
      if (confirmedRows.length > 0) {
        const missing = [];
  
        if (isEmpty(name)) {
          missing.push('請求先ご氏名');
        }
  
        if (isEmpty(total)) {
          missing.push('契約総額');
        }
  
        confirmedRows.forEach((row, idx) => {
          const amount = row.value['請求額T']?.value;
          if (isEmpty(amount)) {
            // 行番号は見た目基準で 1 始まり
            missing.push(`請求履歴T ${idx + 1}行目の請求額T`);
          }
        });
  
        if (missing.length > 0) {
          const msg =
            '⚠️ 注意！以下は入力必須項目です：\n' +
            '----------------------------------\n' +
            missing.join('\n') +
            '\n----------------------------------\n' +
            '未入力のまま保存してもよろしいですか？\n\n' +
            'OK：未入力のまま保存\n' +
            'キャンセル：入力してから保存';
  
          if (!confirm(msg)) {
            event.error = '保存をキャンセルしました。未入力項目を確認してください。';
            return false; // 保存中止
          }
        }
      }
  
      return event; // 保存続行
    });
  })();


  //kintone 工事管理_入金テーブル.js

  (function() {
    'use strict';
  
    const F = {
      // 親
      claim: '請求金額',          // number
      paidOk: '入金合計_確定',     // number（確認済 合計）
      paidNg: '入金合計_未確',     // number（未確認 合計）
      balance: '入金差額',         // number（=請求−確認済）
      status: '入金ステータス',     // ドロップ：未入金／未確認あり／一部入金／完了
      due: '予定入金日',           // date（任意）
      lateDays: '遅延日数',        // number（任意）
      delayBasis: '遅延判定基準',      // ドロップ：着金日/確認日/入金日（任意）
      lastPaidOk: '最終入金日_確定',// date（確認済の最遅）
  
      // テーブル
      table: '入金テーブル',
      t_datePay: '入金日',         // date
      t_dateArrive: '着金日',      // date
      t_dateConfirm: '入金確認日', // date（これが入っていれば確認済扱い）
      t_amount: '入金額',          // number
      t_fee: '手数料'              // number
    };
  
    const ONE_DAY = 86400000;
  
    function recalc(rec){
      const rows = rec[F.table]?.value || [];
      let sumOk = 0, sumNg = 0;
      let lastOk = null;
  
      rows.forEach(r=>{
        const v = r.value;
        const amt = Number(v[F.t_amount]?.value || 0);
        const fee = Number(v[F.t_fee]?.value || 0);
        const net = amt - fee;
  
        const confirmed = !!v[F.t_dateConfirm]?.value; // 確認日入力あり＝確認済
        if (confirmed){
          sumOk += net;
          const dStr = v[F.t_dateConfirm]?.value || v[F.t_dateArrive]?.value || v[F.t_datePay]?.value;
          if (dStr){
            const d = new Date(dStr);
            if (!lastOk || d > lastOk) lastOk = d;
          }
        } else {
          sumNg += net;
        }
      });
  
      const claim = Number(rec[F.claim]?.value || 0);
      const bal = claim - sumOk;
  
      if (rec[F.paidOk]) rec[F.paidOk].value = String(sumOk);
      if (rec[F.paidNg]) rec[F.paidNg].value = String(sumNg);
      if (rec[F.balance]) rec[F.balance].value = String(bal);
      if (rec[F.lastPaidOk]) rec[F.lastPaidOk].value = lastOk ? lastOk.toISOString().slice(0,10) : '';
  
      if (rec[F.status]){
        rec[F.status].value =
          (sumOk <= 0 && sumNg <= 0) ? '未入金' :
          (sumOk < claim && sumNg > 0) ? '未確認あり' :
          (sumOk < claim) ? '一部入金' : '完了';
      }
  
      if (rec[F.lateDays] && rec[F.due]?.value){
        const today = new Date(); today.setHours(0,0,0,0);
        const due = new Date(rec[F.due].value);
        const diff = Math.floor((today - due)/ONE_DAY);
        rec[F.lateDays].value = String( (bal > 0 && diff > 0) ? diff : 0 );
      }
    }
  
    // ---- ここからイベント設定（リアルタイム反映用に拡張） ----
    const baseShow = ['app.record.create.show','app.record.edit.show'];
    const baseSubmit = ['app.record.create.submit','app.record.edit.submit'];
  
    // テーブル行の追加/削除に反応（tableコードのchangeは行の増減にも効く）
    const tableChange = [
      'app.record.create.change.'+F.table,
      'app.record.edit.change.'  +F.table
    ];
  
    // テーブル内セルの入力に反応（行ごと・セルごとに即再計算）
    const cellChanges = [
      F.t_amount, F.t_fee,
      F.t_datePay, F.t_dateArrive, F.t_dateConfirm
    ].flatMap(code => ([
      'app.record.create.change.'+code,
      'app.record.edit.change.'  +code
    ]));
  
    // 親の金額や遅延基準を変えた時も再計算
    const parentChanges = [
      'app.record.create.change.'+F.claim,
      'app.record.edit.change.'  +F.claim,
      'app.record.create.change.'+F.delayBasis,
      'app.record.edit.change.'  +F.delayBasis
    ];
  
    kintone.events.on(baseShow,   ev => { recalc(ev.record); return ev; });
    kintone.events.on(tableChange.concat(cellChanges).concat(parentChanges),
      ev => { recalc(ev.record); return ev; });
    kintone.events.on(baseSubmit, ev => { recalc(ev.record); return ev; });
  
  })();
  
  //kintone 工事管理_請求_パターン分.js

  (function(){
    'use strict';
  
    const F = {
      // 方式・金額
      mode: '請求方式',                   // ドロップ: 定額定期(月次)/定額定期(年次)/分割(マイルストーン)/都度(手動)
      total: '契約総額',                   // number
      fixedAmt: '定額請求金額',           // number
      months: '複数選択',                  // 年次時の請求月（複数選択）
  
      // 分割テーブル
      splitT: '分割T',                     // table
      splitName: '分割名称T',
      splitAmt: '分割額T',                 // number
      splitOrder: '順序T',                 // number
      splitStatus: '分割ステータスT',       // 未請求/請求済
  
      // 請求履歴（確定集計）
      histT: '請求履歴T',
      histDate: '請求日T',
      histAmt: '請求額T',                  // number
      histFixed: '確定T',                  // checkbox (checked=確定)
  
      // 入金（既存の確定合計）
      paidOk: '入金合計_確定',            // number（あなたの入金テーブルJSが計算）
  
      // 出力
      currAmt: '今回請求額_候補',          // number
      billedSum: '請求済累計',             // number
      paidSum: '入金済累計',               // number
      billedPct: '請求進捗pct',            // number
      paidPct: '回収進捗pct',              // number
      billedRemain: '請求残額',            // number
      paidRemain: '回収残額'               // number
    };
  
    // 進捗の再計算
    function recalcProgress(rec){
      // 1) 請求済累計（履歴の確定のみ）
      const rows = rec[F.histT]?.value || [];
      let billed = 0;
      rows.forEach(r=>{
        const fixed = Array.isArray(r.value[F.histFixed]?.value) && r.value[F.histFixed].value.length>0;
        if (fixed){
          billed += Number(r.value[F.histAmt]?.value || 0);
        }
      });
  
      // 2) 入金済累計（既存フィールドから）
      const paid = Number(rec[F.paidOk]?.value || 0);
  
      // 3) 進捗％・残額
      const total = Number(rec[F.total]?.value || 0);
      const pct = (x) => (total>0 ? Math.round((x/total)*1000)/10 : 0); // 小数1桁
      const clamp0 = n => (n<0?0:n);
  
      if (rec[F.billedSum])   rec[F.billedSum].value   = String(billed);
      if (rec[F.paidSum])     rec[F.paidSum].value     = String(paid);
      if (rec[F.billedPct])   rec[F.billedPct].value   = String(pct(billed));
      if (rec[F.paidPct])     rec[F.paidPct].value     = String(pct(paid));
      if (rec[F.billedRemain])rec[F.billedRemain].value= String(clamp0(total - billed));
      if (rec[F.paidRemain])  rec[F.paidRemain].value  = String(clamp0(total - paid));
    }
  
    // 今回請求額の候補（方式別）
    function suggestCurrentAmount(rec){
      const mode = rec[F.mode]?.value || '';
      let val = '';
  
      if (mode === '定額定期(月次)' || mode === '定額定期(年次)'){
        val = rec[F.fixedAmt]?.value || '';
      } else if (mode === '分割(マイルストーン)'){
        const rows = (rec[F.splitT]?.value || []).slice().sort((a,b)=>{
          const ao = Number(a.value[F.splitOrder]?.value || 0);
          const bo = Number(b.value[F.splitOrder]?.value || 0);
          return ao - bo;
        });
        const nextRow = rows.find(r => (r.value[F.splitStatus]?.value || '') === '未請求');
        val = nextRow ? (nextRow.value[F.splitAmt]?.value || '') : '';
      } else {
        // 都度(手動)：候補は触らない（現値維持）
        val = rec[F.currAmt]?.value || '';
      }
  
      if (rec[F.currAmt]) rec[F.currAmt].value = val ? String(val) : '';
    }
  
    function refresh(rec){
      suggestCurrentAmount(rec);
      recalcProgress(rec);
    }
  
    const events = [
      // 表示
      'app.record.create.show','app.record.edit.show','app.record.detail.show',
      // 入力変更
      'app.record.create.change.'+F.mode,     'app.record.edit.change.'+F.mode,
      'app.record.create.change.'+F.fixedAmt, 'app.record.edit.change.'+F.fixedAmt,
      'app.record.create.change.'+F.total,    'app.record.edit.change.'+F.total,
      'app.record.create.change.'+F.paidOk,   'app.record.edit.change.'+F.paidOk,
      // 分割テーブルの更新
      'app.record.create.change.'+F.splitT,   'app.record.edit.change.'+F.splitT,
      // 請求履歴の更新
      'app.record.create.change.'+F.histT,    'app.record.edit.change.'+F.histT
    ];
  
    kintone.events.on(events, ev => { refresh(ev.record); return ev; });
  
    kintone.events.on(['app.record.create.submit','app.record.edit.submit'], ev => {
      refresh(ev.record); return ev;
    });
  
  })();
  
//kintone 工事管理_予実テーブル編集.js

(function() {
    'use strict';
  
    // 編集画面・一覧のインライン編集の両方に効かせる
    const EVENTS = [
      'app.record.edit.show',
      'app.record.index.edit.show'
    ];
  
    kintone.events.on(EVENTS, function(event) {
      const record = event.record;
  
      // --- 1) 施工点検内訳_予定_T：編集不可（グレーアウト） ---
      (function() {
        const tableCode = '施工点検内訳_予定_T';
        const table = record[tableCode];
        if (!table || !Array.isArray(table.value)) return;
  
        table.value.forEach(function(row) {
          [
            '商品名_予_inT',
            '説明文_予_inT',
            '単価_予_inT',
            '数量_予_inT',
            '単位_予_inT',
            '値引き値_予_inT'
          ].forEach(function(fieldCode) {
            if (row.value[fieldCode]) {
              row.value[fieldCode].disabled = true; // スナップショットとしてロック
            }
          });
        });
      })();
  
      // --- 2) 施工点検内訳_実績_T：編集可（lookupも含めて触れる） ---
      (function() {
        const tableCode = '施工点検内訳_実績_T';
        const table = record[tableCode];
        if (!table || !Array.isArray(table.value)) return;
  
        table.value.forEach(function(row) {
          [
            // ここは「表示用フィールド」たち
            '商品名_inT',
            '説明文_inT',
            '単価_inT',
            '数量_inT',
            '単位_inT',
            '値引き値_inT'
            // lookupフィールド（例：商品ID_LU_inT）に触りたくない場合はここには書かない
          ].forEach(function(fieldCode) {
            if (row.value[fieldCode]) {
              row.value[fieldCode].disabled = false; // 念のため明示的に編集可
            }
          });
        });
      })();
  
      return event;
    });
  })();
  
//kintone 工事管理_工事予定テーブル日時変換.js

(function() {
    'use strict';
  
    // --- 設定ここから ---
  
    const CONFIG = {
      // 1. 対象となるテーブルのフィールドコード
      TABLE_CODE: '工事予定テーブル_js',
  
      // 2. テーブル内にある「日時」フィールドのフィールドコード
      DATETIME_IN_TABLE: '工事予定日_inT_js',
  
      // 3. コピー先となる、テーブル「外」の「開始日」フィールドのコード
      START_DATE_OUTSIDE: '工事開始日_js',
  
      // 4. コピー先となる、テーブル「外」の「終了日」フィールドのコード
      END_DATE_OUTSIDE: '工事終了日_js'
    };
  
    // --- 設定ここまで ---
  
    /**
     * ★★★ 新規追加 ★★★
     * UTC日時文字列を、ブラウザのローカルタイムゾーン（日本時間）に基づいた
     * YYYY-MM-DD形式の日付文字列に変換するヘルパー関数
     * @param {string} utcDateTimeString - Kintoneの日時フィールドの値 (例: '2025-08-21T15:00:00Z')
     * @returns {string | null} - YYYY-MM-DD形式の文字列 (例: '2025-08-22')
     */
    function toLocalDateString(utcDateTimeString) {
      if (!utcDateTimeString) {
        return null;
      }
      // Dateオブジェクトを生成すると、自動的にブラウザのローカルタイムゾーンに変換されます
      const date = new Date(utcDateTimeString);
      const year = date.getFullYear();
      // getMonth()は0から始まるため、+1します
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
  
  
    /**
     * テーブル内の日時を元に、開始日と終了日を更新するメインの関数
     */
    function updateStartEndDates() {
      setTimeout(() => {
        const eventObj = kintone.app.record.get();
        const record = eventObj.record;
        const tableRows = record[CONFIG.TABLE_CODE].value;
  
        const validDateTimes = tableRows
          .map(row => row.value[CONFIG.DATETIME_IN_TABLE].value)
          .filter(dateTime => dateTime);
  
        let newStartDate = null;
        let newEndDate = null;
  
        if (validDateTimes.length > 0) {
          validDateTimes.sort();
          const minDateTime = validDateTimes[0];
          const maxDateTime = validDateTimes[validDateTimes.length - 1];
          
          // ★★★ 修正点: タイムゾーンを考慮した日付変換 ★★★
          // 単純に文字列を切り出すのではなく、専用の関数を使って正しく日付に変換します。
          newStartDate = toLocalDateString(minDateTime);
          newEndDate = toLocalDateString(maxDateTime);
        }
  
        const currentStartDate = record[CONFIG.START_DATE_OUTSIDE].value;
        const currentEndDate = record[CONFIG.END_DATE_OUTSIDE].value;
  
        if (currentStartDate !== newStartDate || currentEndDate !== newEndDate) {
          record[CONFIG.START_DATE_OUTSIDE].value = newStartDate;
          record[CONFIG.END_DATE_OUTSIDE].value = newEndDate;
          kintone.app.record.set(eventObj);
        }
      }, 0);
    }
  
  
    // --- イベントハンドラーの登録 ---
  
    const events = [
      'app.record.create.show',
      'app.record.edit.show',
      `app.record.create.change.${CONFIG.TABLE_CODE}`,
      `app.record.edit.change.${CONFIG.TABLE_CODE}`,
      `app.record.create.change.${CONFIG.DATETIME_IN_TABLE}`,
      `app.record.edit.change.${CONFIG.DATETIME_IN_TABLE}`
    ];
  
    kintone.events.on(events, function(event) {
      // イベントが発生したら、メインの関数を呼び出す
      updateStartEndDates();
      return event;
    });
  
  })();
  
//kintone 工事管理 請求締め日+着日 自動入力.js

(function () {
    'use strict';
  
    // ===== フィールドコード =====
    const F = {
      // 条件
      done: '日付_15',            // 施工完了日（初期基準）
      cutoffDD: '請求締日',       // 締日：'5','10','15','20','25','30','月末'
      months: '複数選択',         // 年次の請求月（複数選択：9月/10月 等）※空でもOK
      begin: '契約開始日',
      end:   '契約終了日',
  
      // 表示（今回／次回）
      currYm:  '今回請求対象月',  // 今回 請求対象月（YYYY-MM）
      currCut: '日付_10',          // 今回 締日（実日付）
      nextYm:  '次回請求対象月',
      nextCut: '次回締日',
  
      // 追加：着日（請求書が届く日）
      receiveDD: '着日_0',        // 顧客ごとの着日（ドロップダウン：'5','10',...,'月末'）
      receive:   '着日',          // 着日（日付）
  
      // 最終（保存済みの確定）
      lastYm:  '最終請求月',
      lastCut: '最終請求締日',
  
      // 請求履歴テーブル
      histT: '請求履歴T',
      histFixed: '確定T',   // チェック
      histYm: '対象月T',    // 1行（YYYY-MM）
      histCut: '締日T'      // 日付
    };
  
    // ===== Util =====
    const pad2 = n => String(n).padStart(2,'0');
    const ymStr = (y,m0) => `${y}-${pad2(m0+1)}`;
    const toDateStr = d => d ? `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}` : '';
    const eom = (y,m0) => new Date(y, m0+1, 0).getDate();
    const sameDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  
    const normMonth = s => {
      if (typeof s !== 'string') return NaN;
      const m = s.replace(/\s+/g,'').match(/\d{1,2}/);
      const n = m ? Number(m[0]) : NaN;
      return (n>=1 && n<=12) ? n : NaN;
    };
  
    function dayFromDD(y,m0,valRaw){
      const v = (valRaw||'').toString().trim();
      if (v === '月末') return eom(y,m0);
      const n = Number(v);
      if (!Number.isFinite(n) || n<=0) return null;
      return Math.min(n, eom(y,m0));
    }
  
    const beginOk = (d, beginStr) => !beginStr || sameDay(d) >= sameDay(new Date(beginStr));
    const endOk   = (d, endStr)   => !endStr   || sameDay(d) <= sameDay(new Date(endStr));
  
    // anchor 以後の直近の締日（monthsが空なら1〜12月を全て候補として扱う＝毎月運用）
    function pickNext(anchor, monthsVal, cutoffVal, beginStr, endStr){
      const a = sameDay(anchor);
      const ay = a.getFullYear(), am = a.getMonth();
      let months = (Array.isArray(monthsVal)? monthsVal:[])
        .map(normMonth).filter(n=>!Number.isNaN(n)).sort((x,y)=>x-y);
      if (!cutoffVal) return null;
      if (months.length === 0) months = [1,2,3,4,5,6,7,8,9,10,11,12];
  
      const cands = [];
      for (const m of months){
        let y = (m-1 >= am) ? ay : ay+1;
        let d = new Date(y, m-1, dayFromDD(y, m-1, cutoffVal));
        if (d < a) { y = y+1; d = new Date(y, m-1, dayFromDD(y, m-1, cutoffVal)); }
        if (!beginOk(d, beginStr) || !endOk(d, endStr)) continue;
        cands.push({ ym: ymStr(y, m-1), cut: d });
      }
      cands.sort((x,y)=> x.cut - y.cut);
      return cands[0] || null;
    }
  
    // 最終請求（保存済み）を基準に今回/次回を計算（※書き込みは呼び出し側で）
    function computeCycle(rec){
      const months = rec[F.months]?.value || [];
      const cutoffV= rec[F.cutoffDD]?.value || '';
      const begin  = rec[F.begin]?.value || '';
      const end    = rec[F.end]?.value   || '';
  
      // 基準：最終請求締日の翌日 > 施工完了日 > 今日
      let anchor = null;
      if (rec[F.lastCut]?.value) {
        const d = new Date(rec[F.lastCut].value); d.setDate(d.getDate()+1); anchor = d;
      } else if (rec[F.done]?.value) {
        anchor = new Date(rec[F.done].value);
      } else {
        anchor = new Date();
      }
  
      // 今回
      const curr = pickNext(anchor, months, cutoffV, begin, end);
      const currYmStr  = curr ? curr.ym : '';
      const currCutStr = curr ? toDateStr(curr.cut) : '';
  
      // 次回
      let nextYmStr = '', nextCutStr = '';
      if (curr) {
        const anchor2 = new Date(curr.cut); anchor2.setDate(anchor2.getDate()+1);
        const next = pickNext(anchor2, months, cutoffV, begin, end);
        nextYmStr  = next ? next.ym : '';
        nextCutStr = next ? toDateStr(next.cut) : '';
      }
      return { currYmStr, currCutStr, nextYmStr, nextCutStr };
    }
  
    // 着日を「今回締日」と同じ月内で算出
    function computeReceiveDateStr(currCutStr, receiveDD){
      if (!currCutStr || !receiveDD) return '';
      const base = new Date(currCutStr);
      const y = base.getFullYear();
      const m0 = base.getMonth();
      const dnum = dayFromDD(y, m0, receiveDD);
      if (!dnum) return '';
      return toDateStr(new Date(y, m0, dnum));
    }
  
    // ---- 共通：画面へ反映 ----
    function reflectView(rec){
      const { currYmStr, currCutStr, nextYmStr, nextCutStr } = computeCycle(rec);
      if (rec[F.currYm])  rec[F.currYm].value  = currYmStr;
      if (rec[F.currCut]) rec[F.currCut].value = currCutStr;
      if (rec[F.nextYm])  rec[F.nextYm].value  = nextYmStr;
      if (rec[F.nextCut]) rec[F.nextCut].value = nextCutStr;
  
      // 着日
      if (rec[F.receive]){
        const receiveDD = rec[F.receiveDD]?.value || '';
        rec[F.receive].value = computeReceiveDateStr(currCutStr, receiveDD);
      }
    }
  
    // ---- 表示時（保存しない） ----
    kintone.events.on(['app.record.create.show','app.record.edit.show','app.record.detail.show'], ev => {
      reflectView(ev.record);
      return ev;
    });
  
    // ---- 入力変更時（即時反映） ----
    const changeEvents = [
      F.cutoffDD, F.months, F.receiveDD,
      F.done, F.begin, F.end,
      F.lastCut // 参照更新されたときも再計算
    ].flatMap(code => ([
      'app.record.create.change.'+code,
      'app.record.edit.change.'  +code
    ]));
  
    kintone.events.on(changeEvents, ev => { reflectView(ev.record); return ev; });
  
    // ---- 保存時：確定チェックで進める（ここでだけ書き換えて保存） ----
    kintone.events.on(['app.record.create.submit','app.record.edit.submit'], ev => {
      const rec = ev.record;
  
      // 1) 確定チェックが付いた行：対象月T/締日Tが空なら「今回」をコピー
      const rows = rec[F.histT]?.value || [];
      rows.forEach(r => {
        const v = r.value;
        const fixedOn = Array.isArray(v[F.histFixed]?.value) && v[F.histFixed].value.length > 0;
        if (!fixedOn) return;
        if (v[F.histYm]  && !v[F.histYm].value)  v[F.histYm].value  = rec[F.currYm]?.value  || '';
        if (v[F.histCut] && !v[F.histCut].value) v[F.histCut].value = rec[F.currCut]?.value || '';
      });
  
      // 2) 履歴の確定行の中で最も遅い 締日T を「最終」に反映
      let latestCut = null, latestYm = '';
      rows.forEach(r => {
        const v = r.value;
        const fixedOn = Array.isArray(v[F.histFixed]?.value) && v[F.histFixed].value.length > 0;
        if (!fixedOn) return;
        const cutStr = v[F.histCut]?.value;
        if (!cutStr) return;
        const cut = new Date(cutStr);
        if (!latestCut || cut > latestCut) {
          latestCut = cut;
          latestYm  = v[F.histYm]?.value || '';
        }
      });
      if (latestCut){
        if (rec[F.lastYm])  rec[F.lastYm].value  = latestYm;
        if (rec[F.lastCut]) rec[F.lastCut].value = toDateStr(latestCut);
      }
  
      // 3) 更新された「最終」を基準に、“今回/次回” を再計算して書き込み
      const { currYmStr, currCutStr, nextYmStr, nextCutStr } = computeCycle(rec);
      if (rec[F.currYm])  rec[F.currYm].value  = currYmStr;
      if (rec[F.currCut]) rec[F.currCut].value = currCutStr;
      if (rec[F.nextYm])  rec[F.nextYm].value  = nextYmStr;
      if (rec[F.nextCut]) rec[F.nextCut].value = nextCutStr;
  
      // 4) 着日も保存時に補完（今回締日の月内）
      if (rec[F.receive]){
        const receiveDD = rec[F.receiveDD]?.value || '';
        rec[F.receive].value = computeReceiveDateStr(rec[F.currCut]?.value || currCutStr, receiveDD);
      }
  
      // → ここで ev.record に反映された値がそのまま保存される
      return ev;
    });
  
  })();
  
//kintone 工事管理_保証テーブル内ドロップダウン数値化.js

(function() {
    'use strict';
  
    // --- 設定ここから ---
  
    const CONFIG = {
      // 1. 対象となる「テーブル」のフィールドコードを記述してください
      TABLE_CODE: '保証テーブル_js', // 例: '商品リスト'
  
      // 2. テーブル内にある、値の元となる「ドロップダウン」のフィールドコード
      SOURCE_DROPDOWN_IN_TABLE: '点検周期_年_js',
  
      // 3. テーブル内にある、変換した数値を格納する「数値」フィールドのフィールドコード
      DEST_NUMBER_IN_TABLE: '年数_js'
    };
  
    // --- 設定ここまで ---
  
  
    /**
     * テーブルの各行を処理し、ドロップダウンの値を数値に変換するメインの関数
     */
    function updateTableValuesAndUI() {
      // ★★★ 修正点: 画面に表示されている最新のレコード情報を取得します ★★★
      const eventObj = kintone.app.record.get();
      const record = eventObj.record;
      const tableRows = record[CONFIG.TABLE_CODE].value;
  
      // まず、フィールドが非表示であることを確実にします
      kintone.app.record.setFieldShown(CONFIG.DEST_NUMBER_IN_TABLE, false);
  
      let isChanged = false; // 値が実際に変更されたかを記録するフラグ
  
      // テーブルの各行をループ処理
      tableRows.forEach(function(row) {
        const dropdownValue = row.value[CONFIG.SOURCE_DROPDOWN_IN_TABLE].value;
        const numberField = row.value[CONFIG.DEST_NUMBER_IN_TABLE];
        let numericValue = null;
  
        if (dropdownValue) {
          const sanitizedValue = String(dropdownValue).replace(/,/g, '');
          const parsedValue = parseFloat(sanitizedValue);
          if (!isNaN(parsedValue)) {
            numericValue = parsedValue;
          }
        }
        
        // ★★★ 修正点: 値が変更された場合のみ、更新フラグを立てます ★★★
        if (String(numberField.value || '') !== String(numericValue || '')) {
          numberField.value = numericValue;
          isChanged = true;
        }
      });
  
      // ★★★ 修正点: 実際に値が変更された場合のみ、画面を更新します ★★★
      // これにより、不要な処理や無限ループを防ぎ、計算フィールドの再計算を確実にします。
      if (isChanged) {
        kintone.app.record.set(eventObj);
      }
    }
  
  
    // --- イベントハンドラーの登録 ---
  
    const events = [
      'app.record.create.show',
      'app.record.edit.show',
      `app.record.create.change.${CONFIG.SOURCE_DROPDOWN_IN_TABLE}`,
      `app.record.edit.change.${CONFIG.SOURCE_DROPDOWN_IN_TABLE}`,
      `app.record.create.change.${CONFIG.TABLE_CODE}`,
      `app.record.edit.change.${CONFIG.TABLE_CODE}`
    ];
  
    kintone.events.on(events, function(event) {
      // ★★★ 修正点: setTimeoutで処理を囲み、kintoneの内部処理との競合を避けます ★★★
      setTimeout(updateTableValuesAndUI, 0);
      return event;
    });
  
    // レコード詳細画面でも、数値フィールドの列を非表示にする
    kintone.events.on('app.record.detail.show', function(event) {
      kintone.app.record.setFieldShown(CONFIG.DEST_NUMBER_IN_TABLE, false);
      return event;
    });
  
  })();
  
//kintone 工事管理_コミッション_予_ドロップダウン数値化.js

(function() {
    'use strict';
  
    // --- 設定ここから ---
  
    const CONFIG = {
      // 1. 値の元となる「ドロップダウン」フィールドのフィールドコード
      SOURCE_DROPDOWN_FIELD: 'コミッション率_予_js',
  
      // 2. 変換した数値を格納する、裏側の「数値」フィールドのフィールドコード
      DEST_NUMBER_FIELD: 'コミッション率_予_計算用_js'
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
  
//kintone 工事管理_コミッションドロップダウン数値化.js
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

/**
 * 工事実績テーブル「作業者」選択肢を 302 担当者マスタから自動同期
 * （CSV取込などで 302 側 JS が動かない場合の保険）
 */
(function () {
  'use strict';

  var WORK_REPORT_APP_ID = Number(kintone.app.getId());
  var MASTER_APP_ID = 302;
  var SUBTABLE_CODE = 'テーブル_15';
  var FIELD_CODE = '作業者_実績';
  var FIELD_LABEL = '作業者';
  var MASTER_NAME_FIELD = '文字列__1行_';
  var syncing = false;
  var RELOAD_FLAG = 'workerOptionsSyncedReload';

  function fetchAllWorkerNames() {
    var names = [];
    var offset = 0;
    var limit = 500;

    function fetchPage() {
      return kintone.api(kintone.api.url('/k/v1/records.json', true), 'GET', {
        app: MASTER_APP_ID,
        query: 'order by $id asc limit ' + limit + ' offset ' + offset,
        fields: [MASTER_NAME_FIELD]
      }).then(function (resp) {
        var records = resp.records || [];
        records.forEach(function (rec) {
          var name = String(
            (rec[MASTER_NAME_FIELD] && rec[MASTER_NAME_FIELD].value) || ''
          ).trim();
          if (name) names.push(name);
        });
        if (records.length < limit) return names;
        offset += limit;
        return fetchPage();
      });
    }

    return fetchPage().then(function () {
      var seen = {};
      return names.filter(function (name) {
        if (seen[name]) return false;
        seen[name] = true;
        return true;
      });
    });
  }

  function buildOptions(names) {
    var options = {};
    names.forEach(function (name, index) {
      options[name] = { label: name, index: String(index) };
    });
    return options;
  }

  function optionsEqual(a, b) {
    var ka = Object.keys(a || {}).sort();
    var kb = Object.keys(b || {}).sort();
    if (ka.length !== kb.length) return false;
    return ka.every(function (key, i) {
      return key === kb[i];
    });
  }

  function waitDeploy() {
    return new Promise(function (resolve, reject) {
      var tries = 0;
      function poll() {
        tries += 1;
        kintone.api(kintone.api.url('/k/v1/preview/app/deploy.json', true), 'GET', {
          apps: [WORK_REPORT_APP_ID]
        }).then(function (resp) {
          var status = resp.apps && resp.apps[0] && resp.apps[0].status;
          if (status === 'SUCCESS') return resolve();
          if (status === 'FAIL' || status === 'CANCEL') {
            return reject(new Error('deploy failed: ' + status));
          }
          if (tries >= 40) return reject(new Error('deploy timeout'));
          setTimeout(poll, 1500);
        }).catch(reject);
      }
      poll();
    });
  }

  function syncWorkerOptionsFromMaster() {
    if (syncing) return Promise.resolve({ updated: false });
    syncing = true;

    return fetchAllWorkerNames()
      .then(function (names) {
        if (!names.length) return { updated: false };
        var nextOptions = buildOptions(names);

        return kintone.api(
          kintone.api.url('/k/v1/preview/app/form/fields.json', true),
          'GET',
          { app: WORK_REPORT_APP_ID }
        ).then(function (form) {
          var subtable = form.properties && form.properties[SUBTABLE_CODE];
          var field = subtable && subtable.fields && subtable.fields[FIELD_CODE];
          if (!field) return { updated: false };
          if (optionsEqual(field.options, nextOptions)) return { updated: false };

          var props = {};
          props[SUBTABLE_CODE] = {
            type: 'SUBTABLE',
            code: SUBTABLE_CODE,
            label: (subtable && subtable.label) || '工事実績',
            fields: {}
          };
          props[SUBTABLE_CODE].fields[FIELD_CODE] = {
            type: 'MULTI_SELECT',
            code: FIELD_CODE,
            label: FIELD_LABEL,
            noLabel: false,
            required: false,
            options: nextOptions,
            defaultValue: field.defaultValue || []
          };

          return kintone.api(
            kintone.api.url('/k/v1/preview/app/form/fields.json', true),
            'PUT',
            { app: WORK_REPORT_APP_ID, properties: props }
          )
            .then(function () {
              return kintone.api(
                kintone.api.url('/k/v1/preview/app/deploy.json', true),
                'POST',
                { apps: [{ app: WORK_REPORT_APP_ID }] }
              );
            })
            .then(function () {
              return waitDeploy();
            })
            .then(function () {
              console.info(
                '[294] 作業者選択肢を302から同期しました',
                names.length + '件'
              );
              return { updated: true };
            });
        });
      })
      .catch(function (error) {
        console.warn('[294] 作業者選択肢の同期に失敗しました', error);
        return { updated: false };
      })
      .then(function (result) {
        syncing = false;
        return result;
      });
  }

  kintone.events.on(
    ['app.record.create.show', 'app.record.edit.show'],
    function (event) {
      syncWorkerOptionsFromMaster().then(function (result) {
        if (result && result.updated && !sessionStorage.getItem(RELOAD_FLAG)) {
          sessionStorage.setItem(RELOAD_FLAG, '1');
          location.reload();
          return;
        }
        if (!result || !result.updated) {
          sessionStorage.removeItem(RELOAD_FLAG);
        }
      });
      return event;
    }
  );
})();
