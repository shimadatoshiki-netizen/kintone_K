(function () {
  'use strict';

  var SALES_ORG_CODES = ['営業部_dQNHpg', '営業部_q2wC6f'];
  var SALES_ORG_NAMES = ['営業', '営業部'];
  var CREATE_BLOCK_MESSAGE = '顧客情報アプリからの新規追加はできません。連絡帳から登録してください。';
  var EDIT_BLOCK_MESSAGE = '顧客情報の編集はできません。';
  var HIDE_SELECTORS = [
    '.gaia-argoui-app-menu-add',
    '.gaia-argoui-app-titlebar-add',
    '.gaia-argoui-app-index-toolbar-add',
    '.gaia-argoui-app-menu-edit',
    '.gaia-argoui-app-menu-remove',
    '.gaia-argoui-app-menu-copy',
    '.gaia-mobile-v2-app-index-addrecordbutton',
    '.gaia-mobile-v2-app-index-toolbar-add',
    '.gaia-mobile-v2-app-show-toolbar-edit',
    '.gaia-mobile-v2-app-show-toolbar-delete',
    'td.recordlist-editcell-gaia',
    '.recordlist-edit-gaia'
  ];
  var HEADER_HIDE_TEXT = {
    追加: true,
    レコードを追加: true,
    レコード追加: true,
    編集: true,
    Editrecord: true,
    削除: true,
    Deleterecord: true,
    再利用: true,
    レコードを再利用: true
  };
  var salesOrgCache = null;

  function getLoginUserCode() {
    try {
      var user = kintone.getLoginUser();
      return user && user.code ? user.code : '';
    } catch (e) {
      return '';
    }
  }

  function getAppId() {
    try {
      if (kintone.app && typeof kintone.app.getId === 'function') {
        var desktopId = kintone.app.getId();
        if (desktopId) return desktopId;
      }
    } catch (e) {}
    try {
      if (kintone.mobile && kintone.mobile.app && typeof kintone.mobile.app.getId === 'function') {
        return kintone.mobile.app.getId();
      }
    } catch (e) {}
    return null;
  }

  function isSalesOrganization(org) {
    if (!org) return false;
    if (SALES_ORG_CODES.indexOf(org.code) !== -1) return true;
    return SALES_ORG_NAMES.indexOf(org.name) !== -1;
  }

  function fetchIsSalesUser() {
    if (salesOrgCache) return salesOrgCache;
    var code = getLoginUserCode();
    if (!code) {
      salesOrgCache = Promise.resolve(false);
      return salesOrgCache;
    }
    salesOrgCache = kintone
      .api(kintone.api.url('/v1/user/organizations', true), 'GET', { code: code })
      .then(function (resp) {
        var titles = resp && resp.organizationTitles ? resp.organizationTitles : [];
        for (var i = 0; i < titles.length; i++) {
          if (isSalesOrganization(titles[i] && titles[i].organization)) return true;
        }
        return false;
      })
      .catch(function (error) {
        console.error('[351 block-direct-create] 組織の取得に失敗しました', error);
        salesOrgCache = null;
        return false;
      });
    return salesOrgCache;
  }

  function hideElement(el) {
    if (!el || el.dataset.customerBlockDirectCreate === '1') return;
    el.dataset.customerBlockDirectCreate = '1';
    el.style.setProperty('display', 'none', 'important');
  }

  function textOf(el) {
    return String((el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('title'))) || el.textContent || '')
      .replace(/\s+/g, '');
  }

  function inAppHeader(el) {
    return !!(
      el.closest &&
      el.closest(
        '.gaia-argoui-app-titlebar, .gaia-argoui-app-toolbar, .gaia-argoui-app-index-toolbar, .gaia-mobile-v2-app-index-toolbar, header'
      )
    );
  }

  function hideRestrictedButtons() {
    var i;
    for (i = 0; i < HIDE_SELECTORS.length; i++) {
      var found = document.querySelectorAll(HIDE_SELECTORS[i]);
      for (var j = 0; j < found.length; j++) hideElement(found[j]);
    }
    var candidates = document.querySelectorAll('a, button');
    for (i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (HEADER_HIDE_TEXT[textOf(el)] && inAppHeader(el)) hideElement(el);
    }
  }

  function startHidingRestrictedButtons() {
    document.body.classList.add('customer-sales-readonly');
    hideRestrictedButtons();
    if (document.body.dataset.customerBlockDirectCreateObserver === '1') return;
    document.body.dataset.customerBlockDirectCreateObserver = '1';
    var scheduled = false;
    var observer = new MutationObserver(function () {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(function () {
        scheduled = false;
        hideRestrictedButtons();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function redirectToIndex() {
    var appId = getAppId();
    if (appId) {
      location.replace('/k/' + appId + '/');
      return;
    }
    location.replace('/k/');
  }

  function redirectToDetail(event) {
    var appId = getAppId();
    var recordId = event && event.recordId;
    if (!recordId && event && event.record && event.record.$id && event.record.$id.value) {
      recordId = event.record.$id.value;
    }
    if (appId && recordId) {
      location.replace('/k/' + appId + '/show#record=' + recordId);
      return;
    }
    redirectToIndex();
  }

  function blockCreateScreen(event) {
    return fetchIsSalesUser().then(function (isSales) {
      if (!isSales) return event;
      window.alert(CREATE_BLOCK_MESSAGE);
      redirectToIndex();
      event.error = CREATE_BLOCK_MESSAGE;
      return event;
    });
  }

  function blockCreateSubmit(event) {
    return fetchIsSalesUser().then(function (isSales) {
      if (!isSales) return event;
      event.error = CREATE_BLOCK_MESSAGE;
      window.alert(CREATE_BLOCK_MESSAGE);
      return event;
    });
  }

  function blockEditScreen(event) {
    return fetchIsSalesUser().then(function (isSales) {
      if (!isSales) return event;
      window.alert(EDIT_BLOCK_MESSAGE);
      redirectToDetail(event);
      event.error = EDIT_BLOCK_MESSAGE;
      return event;
    });
  }

  function blockEditSubmit(event) {
    return fetchIsSalesUser().then(function (isSales) {
      if (!isSales) return event;
      event.error = EDIT_BLOCK_MESSAGE;
      window.alert(EDIT_BLOCK_MESSAGE);
      return event;
    });
  }

  function enableSalesReadonly(event) {
    fetchIsSalesUser().then(function (isSales) {
      if (isSales) startHidingRestrictedButtons();
    });
    return event;
  }

  kintone.events.on(['app.record.index.show', 'mobile.app.record.index.show'], enableSalesReadonly);
  kintone.events.on(['app.record.detail.show', 'mobile.app.record.detail.show'], enableSalesReadonly);

  kintone.events.on(['app.record.create.show', 'mobile.app.record.create.show'], blockCreateScreen);
  kintone.events.on(['app.record.create.submit', 'mobile.app.record.create.submit'], blockCreateSubmit);

  kintone.events.on(['app.record.edit.show', 'mobile.app.record.edit.show'], blockEditScreen);
  kintone.events.on(['app.record.edit.submit', 'mobile.app.record.edit.submit'], blockEditSubmit);
  kintone.events.on('app.record.index.edit.show', blockEditSubmit);
  kintone.events.on('app.record.index.edit.submit', blockEditSubmit);
})();
