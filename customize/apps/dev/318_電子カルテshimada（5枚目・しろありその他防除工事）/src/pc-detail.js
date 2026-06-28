(function () {
  'use strict';

  const SPACE_ELEMENT_ID = 'karte_html_space';

  kintone.events.on('app.record.detail.show', function (event) {
    const space = kintone.app.record.getSpaceElement(SPACE_ELEMENT_ID);

    if (!space) {
      console.warn('[karte-dashboard] space element not found: ' + SPACE_ELEMENT_ID);
      return event;
    }

    space.innerHTML = '';
    space.innerHTML = renderKarteDashboard();

    return event;
  });

  function renderKarteDashboard() {
    return (
      '<div class="karte-dashboard-wrap">' +
        '<div class="karte-dashboard">' +
          '<header class="karte-dashboard-header">' +
            '<h1>試作版カルテ（1枚目・しろありその他防除工事）</h1>' +
            '<p>箱レイアウト確認用 — kintone連携なし / リンクなし / 仮データ表示</p>' +
          '</header>' +
          '<div class="karte-layout">' +
            renderColumnLeft() +
            renderColumnCenterLeft() +
            renderColumnCenterRight() +
            renderColumnRight() +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderColumnLeft() {
    return (
      '<div class="karte-column">' +
        renderBlock('請求コード / 締日・支払日 / ステータス',
          '<div class="mini-row"><span class="mini-row-label">請求コード</span><span class="mini-row-value">INV-2026-0042</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">締日</span><span class="mini-row-value">2026/03/31</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">支払日</span><span class="mini-row-value">2026/04/30</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">ステータス</span><span class="mini-row-value"><span class="status-badge">請求済</span></span></div>'
        ) +
        renderBlock('請求先',
          '<div class="mini-row"><span class="mini-row-label">会社名</span><span class="mini-row-value">株式会社サンプル建設</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">住所</span><span class="mini-row-value">東京都千代田区〇〇 1-2-3</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">電話</span><span class="mini-row-value">03-1234-5678</span></div>'
        ) +
        renderBlock('工事先',
          '<div class="mini-row"><span class="mini-row-label">現場名</span><span class="mini-row-value">〇〇邸 新築工事</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">住所</span><span class="mini-row-value">神奈川県横浜市〇〇区△△ 5-6-7</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">工事ID</span><span class="mini-row-value">K-2026-0088</span></div>'
        ) +
        renderBlock('振込先',
          '<div class="mini-row"><span class="mini-row-label">銀行名</span><span class="mini-row-value">〇〇銀行 △△支店</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">口座</span><span class="mini-row-value">普通 1234567</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">名義</span><span class="mini-row-value">カ）サンプルケンセツ</span></div>'
        ) +
        renderBlock('コミッション・紹介・保証情報',
          '<div class="mini-row"><span class="mini-row-label">コミッション</span><span class="mini-row-value">5%</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">紹介元</span><span class="mini-row-value">〇〇不動産</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">保証期間</span><span class="mini-row-value">施工後5年</span></div>'
        ) +
      '</div>'
    );
  }

  function renderColumnCenterLeft() {
    return (
      '<div class="karte-column">' +
        renderBlock('担当営業・受注日',
          '<div class="mini-row"><span class="mini-row-label">担当営業</span><span class="mini-row-value">山田 太郎</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">受注日</span><span class="mini-row-value">2026/02/15</span></div>'
        ) +
        renderBlock('受注金額',
          '<div class="mini-row"><span class="mini-row-label">受注金額</span><span class="mini-row-value">¥1,280,000</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">税込</span><span class="mini-row-value">¥1,408,000</span></div>'
        ) +
        renderBlock('粗利計算',
          '<div class="mini-row"><span class="mini-row-label">原価</span><span class="mini-row-value">¥720,000</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">粗利</span><span class="mini-row-value">¥560,000</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">粗利率</span><span class="mini-row-value">43.8%</span></div>'
        ) +
        renderBlock('営業報告',
          '<p class="placeholder-text">顧客よりしろあり防除工事の見積依頼あり。現地調査済み。受注見込み高。</p>',
          'block-body--tall'
        ) +
        renderBlock('工事報告',
          '<p class="placeholder-text">施工完了。薬剤散布・外周処理実施。お客様立会いのもと確認済み。</p>',
          'block-body--tall'
        ) +
      '</div>'
    );
  }

  function renderColumnCenterRight() {
    return (
      '<div class="karte-column">' +
        renderBlock('工事年月日',
          '<div class="mini-row"><span class="mini-row-label">着工日</span><span class="mini-row-value">2026/03/01</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">完了日</span><span class="mini-row-value">2026/03/05</span></div>'
        ) +
        renderBlock('施工明細',
          '<div class="mini-row"><span class="mini-row-label">①基礎周り</span><span class="mini-row-value">薬剤処理 45m</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">②外周</span><span class="mini-row-value">土壌注入 32m</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">③その他</span><span class="mini-row-value">点検口設置 2箇所</span></div>',
          'block-body--tall'
        ) +
        renderBlock('各工程の作業者',
          '<div class="mini-row"><span class="mini-row-label">①基礎</span><span class="mini-row-value">佐藤、鈴木</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">②外周</span><span class="mini-row-value">佐藤</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">③仕上</span><span class="mini-row-value">田中</span></div>'
        ) +
        renderBlock('間取図',
          '間取図プレースホルダ',
          'block-body--floorplan'
        ) +
      '</div>'
    );
  }

  function renderColumnRight() {
    return (
      '<div class="karte-column">' +
        renderBlock('施工履歴',
          '<div class="mini-row"><span class="mini-row-label">2024/03</span><span class="mini-row-value">しろあり防除（新築時）</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">2026/03</span><span class="mini-row-value">5年点検・追加処理</span></div>',
          'block-body--tall'
        ) +
        renderBlock('点検状況',
          '<div class="mini-row"><span class="mini-row-label">次回点検</span><span class="mini-row-value">2031/03（予定）</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">前回結果</span><span class="mini-row-value">異常なし</span></div>'
        ) +
        renderBlock('モニタリング状況',
          '<div class="mini-row"><span class="mini-row-label">設置数</span><span class="mini-row-value">4箇所</span></div>' +
          '<div class="mini-row"><span class="mini-row-label">最終確認</span><span class="mini-row-value">2026/03/05 捕獲0</span></div>'
        ) +
        renderBlock('現場地図',
          '地図プレースホルダ',
          'block-body--map'
        ) +
        renderBlock('特記事項',
          '<p class="placeholder-text">駐車スペース2台分あり。施工時は北側出入口を使用。ペット（犬）あり—事前連絡要。</p>',
          'block-body--tall'
        ) +
      '</div>'
    );
  }

  function renderBlock(title, bodyHtml, bodyClass) {
    const bodyClasses = 'block-body' + (bodyClass ? ' ' + bodyClass : '');
    return (
      '<section class="karte-block">' +
        '<div class="block-title">' +
          '<span class="link-mark">■</span>' +
          title +
        '</div>' +
        '<div class="' + bodyClasses + '">' +
          bodyHtml +
        '</div>' +
      '</section>'
    );
  }

  window.KarteDetailRenderer = {
    render: function (record) {
      return renderKarteDashboard();
    }
  };
})();

(function () {
  'use strict';

  var TARGET_APP_ID = 318;
  var MODAL_ID = 'karte-list-modal-overlay';

  window.__karteListModalVersion = 'list-modal-in-pc-detail-2026-06-27-v1';

  var latestIndexRecords = [];
  var lastBlockedDetailIcon = null;

  kintone.events.on('app.record.index.show', function (event) {
    latestIndexRecords = event.records || [];
    console.log('[karte-list-modal] index.show records:', latestIndexRecords.length);
    return event;
  });

  if (!window.__karteListModalEventsBound) {
    window.__karteListModalEventsBound = true;

    ['pointerdown', 'mousedown', 'click'].forEach(function (eventName) {
      document.addEventListener(
        eventName,
        function (event) {
          handleDetailIconEvent(event, eventName);
        },
        true
      );
    });
  }

  function handleDetailIconEvent(event, eventName) {
    if (!isTargetApp()) return;

    var detailIcon = findDetailIconFromEvent(event);
    if (!detailIcon) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    lastBlockedDetailIcon = detailIcon;

    console.log('[karte-list-modal] blocked standard detail event:', eventName, detailIcon);

    if (eventName !== 'click') return;

    var record = getRecordFromClickedDetailIcon(detailIcon);
    if (!record) {
      openKarteModalError('一覧データから対象レコードを取得できませんでした。');
      return;
    }

    var recordId = getRecordId(record);
    if (!recordId) {
      openKarteModalError('対象レコードIDを取得できませんでした。');
      return;
    }

    openKarteModalByRecordId(recordId);
  }

  function isTargetApp() {
    try {
      return Number(kintone.app.getId()) === TARGET_APP_ID;
    } catch (e) {
      return false;
    }
  }

  function findDetailIconFromEvent(event) {
    var target = event.target;
    if (!target || !target.closest) return null;

    var icon = target.closest('.recordlist-detail-gaia');
    if (icon) return icon;

    var cell = target.closest('td');
    if (cell) {
      icon = cell.querySelector('.recordlist-detail-gaia');
      if (icon) return icon;
    }

    if (typeof event.composedPath === 'function') {
      var path = event.composedPath();
      for (var i = 0; i < path.length; i++) {
        var el = path[i];
        if (!el || !el.classList) continue;

        if (el.classList.contains('recordlist-detail-gaia')) {
          return el;
        }

        if (el.tagName === 'TD') {
          icon = el.querySelector && el.querySelector('.recordlist-detail-gaia');
          if (icon) return icon;
        }
      }
    }

    return null;
  }

  function getRecordFromClickedDetailIcon(detailIcon) {
    var row = detailIcon.closest('tr');
    if (!row) return null;

    var rows = Array.from(document.querySelectorAll('tbody tr')).filter(function (tr) {
      return tr.querySelector('.recordlist-detail-gaia');
    });

    var rowIndex = rows.indexOf(row);

    console.log('[karte-list-modal] rowIndex:', rowIndex, 'records:', latestIndexRecords.length);

    if (rowIndex < 0) return null;

    return latestIndexRecords[rowIndex] || null;
  }

  function getRecordId(record) {
    if (!record) return null;

    if (record.$id && record.$id.value) {
      return record.$id.value;
    }

    if (record.レコード番号 && record.レコード番号.value) {
      return record.レコード番号.value;
    }

    if (record.recordId && record.recordId.value) {
      return record.recordId.value;
    }

    return null;
  }

  async function openKarteModalByRecordId(recordId) {
    openKarteModalLoading();

    try {
      var resp = await kintone.api(
        kintone.api.url('/k/v1/record.json', true),
        'GET',
        {
          app: TARGET_APP_ID,
          id: recordId
        }
      );

      openKarteModalByRecord(resp.record);
    } catch (error) {
      console.error('[karte-list-modal] record fetch error:', error);
      openKarteModalError('レコード取得時にエラーが発生しました。Consoleを確認してください。');
    }
  }

  function openKarteModalByRecord(record) {
    closeKarteModal();

    var html = buildKarteHtmlForModal(record);

    var overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'karte-list-modal-overlay';
    overlay.innerHTML =
      '<div class="karte-list-modal">' +
        '<div class="karte-list-modal-header">' +
          '<button type="button" class="karte-list-modal-close" aria-label="閉じる">×</button>' +
        '</div>' +
        '<div class="karte-list-modal-body">' +
          html +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    bindModalCloseEvents(overlay);
  }

  function openKarteModalLoading() {
    closeKarteModal();

    var overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'karte-list-modal-overlay';
    overlay.innerHTML =
      '<div class="karte-list-modal">' +
        '<div class="karte-list-modal-header">' +
          '<button type="button" class="karte-list-modal-close" aria-label="閉じる">×</button>' +
        '</div>' +
        '<div class="karte-list-modal-body">' +
          '<div class="karte-render-loading">カルテを読み込み中です...</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    bindModalCloseEvents(overlay);
  }

  function openKarteModalError(message) {
    closeKarteModal();

    var overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'karte-list-modal-overlay';
    overlay.innerHTML =
      '<div class="karte-list-modal">' +
        '<div class="karte-list-modal-header">' +
          '<button type="button" class="karte-list-modal-close" aria-label="閉じる">×</button>' +
        '</div>' +
        '<div class="karte-list-modal-body">' +
          '<div class="karte-render-error">' + escapeHtml(message) + '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(overlay);
    bindModalCloseEvents(overlay);
  }

  function closeKarteModal() {
    var current = document.getElementById(MODAL_ID);
    if (current) current.remove();
  }

  function bindModalCloseEvents(overlay) {
    var closeButton = overlay.querySelector('.karte-list-modal-close');
    if (closeButton) {
      closeButton.addEventListener('click', closeKarteModal);
    }

    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) {
        closeKarteModal();
      }
    });
  }

  function buildKarteHtmlForModal(record) {
    if (
      window.KarteDetailRenderer &&
      typeof window.KarteDetailRenderer.render === 'function'
    ) {
      return window.KarteDetailRenderer.render(record);
    }

    return (
      '<div class="karte-render-error">' +
        '<p>カルテHTML生成関数が見つかりません。</p>' +
        '<p>pc-detail.js 側で window.KarteDetailRenderer.render(record) を定義してください。</p>' +
      '</div>'
    );
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
})();
