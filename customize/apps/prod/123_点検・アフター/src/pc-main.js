//kintone 日付変換(テーブル外)

(function() {
  'use strict';

  const CALC_FIELD = '文字列__1行__0'; // 計算式フィールド YYYY-MM
  const DATE_FIELD = '日付_0'; // 自動入力したい日付フィールド

  // 保存前イベントでコピー
  kintone.events.on(['app.record.create.submit', 'app.record.edit.submit'], function(event) {
    const record = event.record;
    const ym = record[CALC_FIELD].value; // 例: "2025-07"

    if (ym) {
      // その月の1日を日付にする
      const firstDay = ym + '-01';
      record[DATE_FIELD].value = firstDay;
    }
    return event;
  });
})();


//kintone 連続登録(アクション含む)点検

(function() {
  'use strict';

  // レコードの「新規保存」が成功した直後のイベントを捕捉します
  kintone.events.on('app.record.create.submit.success', function(event) {
    
    // ブラウザの標準機能で確認ダイアログを表示します
    // メッセージ: 「連続で登録しますか？」
    if (confirm('連続で登録しますか？')) {
      // ユーザーが「OK」（はい）を押した場合
      
      // 現在のアプリIDを取得します
      const appId = kintone.app.getId();
      
      // ★修正点★
      // kintoneの標準機能を利用して、保存後の遷移先URLを
      // 新しいレコードの作成画面に変更します。
      // これが最も確実で安定した方法です。
      event.url = '/k/' + appId + '/edit';
      
    }
    // ユーザーが「キャンセル」（いいえ）を押した場合は、
    // event.urlを変更しないため、通常の動作（保存したレコードの詳細画面に移動）になります。
    
    return event;
  });

})();
