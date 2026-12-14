(function () {
  'use strict';

  var SURVEY_APP_ID = 347;
  var ESTIMATE_APP_ID = 352;

  var SURVEY_REQUIRED_DEFAULTS = {
    カビ: '中',
    換気: '普',
    害虫: '無',
    被害有無: '無',
    レコード種別: '報告書',
    水漏れ: '無',
    動物: '無',
    消毒歴: '無',
    現場詳細記載: '記載する',
    床下: 'コンクリート',
    井戸: '無',
    池: '無',
    ねがらみ: '無',
    土壌の湿気: '中',
    はつり: '無'
  };

  var TYPE_FIELD = '取引区分';
  var CALL_ITEM_FIELD = '通話項目';
  var PHONE_STATUS_FIELD = '電話ステータス';
  var REPORT_PHONE_STATUS_FIELD = '報告時電話ステータス';
  var RESPONSE_CONTENT_FIELD = '対応内容';
  var CUSTOMER_APP_ID = 351;
  var CUSTOMER_ID_FIELD = '顧客ID';
  var CUSTOMER_NAME_FIELD = '顧客名';
  var CUSTOMER_ADDRESS_FIELD = '文字列__複数行__2';
  var CUSTOMER_PHONE_FIELD = '電話番号';
  var CUSTOMER_KANA_FIELD = 'ﾌﾘｶﾞﾅ';

  var CALL_ITEM_REPORT = '報告';
  var STATUS_UNPROCESSED = '未処理';
  var STATUS_PROCESSING = '処理中';
  var STATUS_SURVEY = '現地調査アプリへ';
  var STATUS_ESTIMATE = '見積りアプリへ';
  var STATUS_PHONE_COMPLETE = '電話対応のみ（完了）';
  var STATUS_CONFIRMED = '確認済み（完了）';

  var MAIN_STATUS_VALUES = [
    STATUS_UNPROCESSED,
    STATUS_PROCESSING,
    STATUS_SURVEY,
    STATUS_ESTIMATE,
    STATUS_PHONE_COMPLETE
  ];

  var STATUS_COLORS = {};
  STATUS_COLORS[STATUS_UNPROCESSED] = '#ffd6e0';
  STATUS_COLORS[STATUS_PROCESSING] = '#fff4cc';

  var KNOWN_STATUSES = {};
  KNOWN_STATUSES[STATUS_UNPROCESSED] = true;
  KNOWN_STATUSES[STATUS_PROCESSING] = true;
  KNOWN_STATUSES[STATUS_SURVEY] = true;
  KNOWN_STATUSES[STATUS_ESTIMATE] = true;
  KNOWN_STATUSES[STATUS_PHONE_COMPLETE] = true;
  KNOWN_STATUSES[STATUS_CONFIRMED] = true;
  KNOWN_STATUSES['完了'] = true;

  var originalPhoneStatus = '';
  var pendingDestination = null;

  function getValue(record, fieldCode) {
    if (!record || !record[fieldCode] || record[fieldCode].value == null) {
      return '';
    }
    return String(record[fieldCode].value);
  }

  function normalizeValue(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/　/g, ' ').trim();
  }

  function normalizePhone(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/-/g, '')
      .replace(/\s/g, '')
      .replace(/[０-９]/g, function (s) {
        return String.fromCharCode(s.charCodeAt(0) - 0xfee0);
      })
      .trim();
  }

  function hasAnyContact(data) {
    return !!(
      normalizeValue(data && data.name) ||
      normalizeValue(data && data.address) ||
      normalizePhone(data && data.phone)
    );
  }

  function customerDisplayName(data) {
    return (
      normalizeValue(data.name) ||
      normalizePhone(data.phone) ||
      normalizeValue(data.address).split(/\r?\n/)[0]
    );
  }

  function getCustomerSearchData(record) {
    var type = getValue(record, TYPE_FIELD);
    if (type === 'BtoB') {
      return {
        name: getValue(record, '工務店名'),
        address: getValue(record, '工務店住所'),
        phone: getValue(record, '工務店電話番号_0'),
        kana: ''
      };
    }
    if (type === 'BtoC') {
      return {
        name: getValue(record, '連絡者氏名'),
        address: getValue(record, '連絡者住所'),
        phone: getValue(record, '連絡者電話番号'),
        kana: getValue(record, '連絡者ふりがな')
      };
    }
    return { name: '', address: '', phone: '', kana: '' };
  }

  function shouldProcessCustomer(destination, status) {
    return status === STATUS_PHONE_COMPLETE;
  }

  function findCustomerId(record) {
    var data = getCustomerSearchData(record);
    if (!hasAnyContact(data) || !normalizeValue(data.name)) return Promise.resolve(null);
    var escapedName = normalizeValue(data.name).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
      app: CUSTOMER_APP_ID,
      query: CUSTOMER_NAME_FIELD + ' = "' + escapedName + '"',
      fields: ['顧客ID', CUSTOMER_NAME_FIELD, CUSTOMER_ADDRESS_FIELD, CUSTOMER_PHONE_FIELD, '$id']
    }).then(function (response) {
      var matched = (response.records || []).find(function (customer) {
        return (
          normalizeValue(getValue(customer, CUSTOMER_ADDRESS_FIELD)) === normalizeValue(data.address) &&
          normalizePhone(getValue(customer, CUSTOMER_PHONE_FIELD)) === normalizePhone(data.phone)
        );
      });
      if (!matched) return null;
      return getValue(matched, '顧客ID') || getValue(matched, '$id') || null;
    });
  }

  function createCustomerRecord(record) {
    var data = getCustomerSearchData(record);
    if (!hasAnyContact(data)) {
      return Promise.reject(new Error('氏名・住所・電話番号のいずれかが入力されていないため、顧客情報を登録できません。'));
    }
    var registrationData = {};
    registrationData[CUSTOMER_NAME_FIELD] = { value: customerDisplayName(data) };
    if (normalizeValue(data.address)) {
      registrationData[CUSTOMER_ADDRESS_FIELD] = { value: normalizeValue(data.address) };
    }
    if (normalizePhone(data.phone)) {
      registrationData[CUSTOMER_PHONE_FIELD] = { value: normalizePhone(data.phone) };
    }
    if (data.kana) {
      registrationData[CUSTOMER_KANA_FIELD] = { value: data.kana };
    }
    return kintone.api(kintone.api.url('/k/v1/record', true), 'POST', {
      app: CUSTOMER_APP_ID,
      record: registrationData
    }).then(function (response) {
      if (!response || !response.id) {
        throw new Error('顧客情報のレコードIDを取得できませんでした。');
      }
      return kintone.api(kintone.api.url('/k/v1/record', true), 'GET', {
        app: CUSTOMER_APP_ID,
        id: response.id
      }).then(function (created) {
        return getValue(created.record, '顧客ID') || response.id;
      }).catch(function () {
        return response.id;
      });
    }).catch(function (error) {
      console.error('[350 status] 顧客情報登録エラー', error);
      throw new Error(
        '顧客情報アプリへの登録に失敗しました。\n' +
        ((error && error.message) || '')
      );
    });
  }

  function getOrCreateCustomerId(record) {
    var existing = getValue(record, CUSTOMER_ID_FIELD);
    if (existing) return Promise.resolve(existing);
    return findCustomerId(record).then(function (found) {
      if (found) return found;
      return createCustomerRecord(record);
    });
  }

  function updateContactCustomerId(recordId, customerId) {
    if (!recordId || !customerId) return Promise.resolve();
    var rec = {};
    rec[CUSTOMER_ID_FIELD] = { value: String(customerId) };
    return kintone.api(kintone.api.url('/k/v1/record', true), 'PUT', {
      app: kintone.app.getId(),
      id: Number(recordId),
      record: rec
    });
  }

  function getSavedContactRecord(recordId) {
    return kintone.api(kintone.api.url('/k/v1/record', true), 'GET', {
      app: kintone.app.getId(),
      id: recordId
    }).then(function (response) {
      return response.record;
    });
  }

  function processCustomerInformation(savedRecord, recordId) {
    return getOrCreateCustomerId(savedRecord).then(function (customerId) {
      if (!customerId) throw new Error('顧客IDを取得できませんでした。');
      if (getValue(savedRecord, CUSTOMER_ID_FIELD) === String(customerId)) {
        return customerId;
      }
      return updateContactCustomerId(recordId, customerId).then(function () {
        return customerId;
      });
    });
  }

  function showField(fieldCode, shown) {
    try {
      kintone.app.record.setFieldShown(fieldCode, shown);
    } catch (error) {
      console.warn('[350 status] setFieldShown failed', fieldCode, error);
    }
  }

  function hideStatusSortField() {
    showField('電話ステータス順', false);
  }

  function updateReportStatusField(record) {
    var isReport = getValue(record, CALL_ITEM_FIELD) === CALL_ITEM_REPORT;
    showField(PHONE_STATUS_FIELD, !isReport);
    showField(REPORT_PHONE_STATUS_FIELD, isReport);
  }

  function updateResponseContentField(record) {
    var callItem = getValue(record, CALL_ITEM_FIELD);
    var status = getValue(record, PHONE_STATUS_FIELD);
    var shown = callItem !== CALL_ITEM_REPORT && status === STATUS_PHONE_COMPLETE;
    showField(RESPONSE_CONTENT_FIELD, shown);
  }

  function syncReportPhoneStatus(record) {
    if (getValue(record, CALL_ITEM_FIELD) !== CALL_ITEM_REPORT) return;
    var reportStatus = getValue(record, REPORT_PHONE_STATUS_FIELD);
    if (!record[PHONE_STATUS_FIELD] || !reportStatus) return;
    if (MAIN_STATUS_VALUES.indexOf(reportStatus) !== -1) {
      record[PHONE_STATUS_FIELD].value = reportStatus;
    }
  }

  function getDestination(previousStatus, currentStatus, record) {
    var fromNewOrOpen =
      previousStatus === '' ||
      previousStatus === STATUS_UNPROCESSED ||
      previousStatus === STATUS_PROCESSING;

    if (currentStatus === STATUS_SURVEY && fromNewOrOpen && !getValue(record, '現地調査レコード番号')) {
      return { type: 'survey', appId: SURVEY_APP_ID, name: '現地調査アプリ' };
    }
    if (currentStatus === STATUS_ESTIMATE && fromNewOrOpen && !getValue(record, '見積レコード番号')) {
      return { type: 'estimate', appId: ESTIMATE_APP_ID, name: '見積りアプリ' };
    }
    return null;
  }

  function getTransferContactData(record) {
    var type = getValue(record, TYPE_FIELD);
    if (type === 'BtoB') {
      return {
        name: getValue(record, '現場名'),
        address: getValue(record, '現場住所'),
        phone:
          getValue(record, '電話番号') ||
          getValue(record, '電話番号_予備') ||
          getValue(record, '工務店電話番号_0')
      };
    }
    return {
      name: getValue(record, '連絡者氏名'),
      address: getValue(record, '連絡者住所'),
      phone:
        getValue(record, '電話番号') ||
        getValue(record, '電話番号_予備') ||
        getValue(record, '連絡者電話番号')
    };
  }

  function missingTransferContactMessage() {
    return '現地調査アプリへ／見積りアプリへ にするには、氏名・住所・電話番号のいずれかを入力してください。';
  }

  var SURVEY_BTOB_FIELDS = ['工務店名', '工務店担当者', '工務店住所', '工務店電話番号_0', 'FAX'];
  var SURVEY_BTOC_FIELDS = ['連絡者氏名', '連絡者ふりがな', '連絡者住所', '連絡者電話番号'];

  function copySurveyText(record, data, code) {
    if (!record || !record[code]) return;
    data[code] = { value: getValue(record, code) };
  }

  function createSurveyRegistrationData(record) {
    var type = getValue(record, TYPE_FIELD);
    var contact = getTransferContactData(record);
    var customerName = type === 'BtoB'
      ? getValue(record, '工務店担当者')
      : (type === 'BtoC' ? getValue(record, '連絡者氏名') : contact.name);
    if (!normalizeValue(customerName)) customerName = contact.name;
    var customerAddress = contact.address;
    var phoneNumber = contact.phone;

    if (!hasAnyContact(contact)) {
      throw new Error(missingTransferContactMessage());
    }

    var data = {
      顧客名: { value: customerName },
      顧客住所: { value: customerAddress },
      現場住所: { value: customerAddress },
      電話番号: { value: phoneNumber }
    };
    if (type === 'BtoB' || type === 'BtoC') data[TYPE_FIELD] = { value: type };
    copySurveyText(record, data, '現場名');
    (type === 'BtoB' ? SURVEY_BTOB_FIELDS : (type === 'BtoC' ? SURVEY_BTOC_FIELDS : [])).forEach(function (code) {
      copySurveyText(record, data, code);
    });
    var customerId = getValue(record, CUSTOMER_ID_FIELD);
    if (customerId) {
      data[CUSTOMER_ID_FIELD] = { value: customerId };
    }
    if (record && record.$id && record.$id.value) {
      data['連絡帳レコード番号'] = { value: record.$id.value };
    }
    Object.keys(SURVEY_REQUIRED_DEFAULTS).forEach(function (code) {
      data[code] = { value: SURVEY_REQUIRED_DEFAULTS[code] };
    });
    return data;
  }

  function createEstimateRegistrationData(record) {
    var type = getValue(record, TYPE_FIELD);
    var data = {
      現場名: { value: getValue(record, '現場名') },
      現場場所: { value: getValue(record, '現場住所') }
    };
    if (type === 'BtoB') {
      data['顧客名_御中'] = { value: getValue(record, '工務店名') };
      data['顧客名_様'] = { value: getValue(record, '工務店担当者') };
    } else     if (type === 'BtoC') {
      data['顧客名_様'] = { value: getValue(record, '連絡者氏名') };
    }
    var customerId = getValue(record, CUSTOMER_ID_FIELD);
    if (customerId) {
      data[CUSTOMER_ID_FIELD] = { value: customerId };
    }
    if (record && record.$id && record.$id.value) {
      data['連絡帳レコード番号'] = { value: record.$id.value };
    }
    return data;
  }

  function registerToApp(record, destinationType, contactRecordId) {
    var appId;
    var registrationData;
    if (destinationType === 'survey') {
      appId = SURVEY_APP_ID;
      registrationData = createSurveyRegistrationData(record);
    } else if (destinationType === 'estimate') {
      appId = ESTIMATE_APP_ID;
      registrationData = createEstimateRegistrationData(record);
    } else {
      throw new Error('登録先が不正です。');
    }
    if (contactRecordId) {
      registrationData['連絡帳レコード番号'] = { value: String(contactRecordId) };
    }

    return kintone.api(kintone.api.url('/k/v1/record', true), 'POST', {
      app: appId,
      record: registrationData
    }).then(function (response) {
      if (!response || !response.id) {
        throw new Error('登録先レコードIDを取得できませんでした。');
      }
      return response;
    }).catch(function (error) {
      console.error('[350 status] 別アプリ登録エラー', error);
      throw new Error(
        '登録先アプリへのコピーに失敗しました。\n' +
        ((error && error.message) || '')
      );
    });
  }

  function openBlankTab() {
    try {
      return window.open('about:blank', '_blank');
    } catch (e) {
      return null;
    }
  }

  function closePopup(popup) {
    if (popup && !popup.closed) {
      try { popup.close(); } catch (e) {}
    }
  }

  function navigatePopup(popup, url) {
    if (popup && !popup.closed) {
      popup.location.replace(url);
      try { popup.opener = null; } catch (e) {}
      return true;
    }
    try {
      var opened = window.open(url, '_blank');
      if (opened) {
        try { opened.opener = null; } catch (e) {}
        return true;
      }
    } catch (e) {}
    var anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return false;
  }

  function initialize(event) {
    updateReportStatusField(event.record);
    updateResponseContentField(event.record);
    hideStatusSortField();
    setTimeout(function () {
      updateReportStatusField(event.record);
      updateResponseContentField(event.record);
      hideStatusSortField();
    }, 300);
    return event;
  }

  function listRowNodes() {
    var classic = document.querySelectorAll('.recordlist-row-gaia');
    if (classic.length) return classic;
    return document.querySelectorAll(
      '.gaia-argoui-app-index-recordlist tbody tr, table.recordlist-gaia tbody tr'
    );
  }

  function statusForColor(record) {
    if (getValue(record, CALL_ITEM_FIELD) === CALL_ITEM_REPORT) {
      return getValue(record, REPORT_PHONE_STATUS_FIELD) || getValue(record, PHONE_STATUS_FIELD);
    }
    return getValue(record, PHONE_STATUS_FIELD);
  }

  function listPhoneStatusColumnIndex() {
    var table = document.querySelector('table.recordlist-gaia');
    if (!table) return -1;
    var headers = table.querySelectorAll('thead th');
    for (var i = 0; i < headers.length; i++) {
      var label = String(headers[i].textContent || '').replace(/\s+/g, '');
      if (label.indexOf('電話ステータス') !== -1) return i;
    }
    return -1;
  }

  function setListCellText(cell, status) {
    if (!cell || !status) return;
    var inner = cell.querySelector('div');
    if (inner) {
      inner.textContent = status;
    } else {
      cell.textContent = status;
    }
  }

  function applyListStatusDisplay(row, record) {
    var status = statusForColor(record);
    var color = STATUS_COLORS[status];
    row.style.backgroundColor = color || '';
    if (!status) return;
    var col = listPhoneStatusColumnIndex();
    var cells = row.querySelectorAll('td');
    if (col >= 0 && cells[col]) {
      setListCellText(cells[col], status);
      return;
    }
    Array.prototype.forEach.call(
      row.querySelectorAll('td.recordlist-single_select-gaia'),
      function (cell) {
        var text = String(cell.textContent || '').replace(/\s+/g, '');
        if (KNOWN_STATUSES[text] && text !== status) {
          setListCellText(cell, status);
        }
      }
    );
  }

  kintone.events.on('app.record.create.show', function (event) {
    originalPhoneStatus = '';
    pendingDestination = null;
    return initialize(event);
  });

  kintone.events.on('app.record.edit.show', function (event) {
    originalPhoneStatus = getValue(event.record, PHONE_STATUS_FIELD);
    pendingDestination = null;
    return initialize(event);
  });

  kintone.events.on([
    'app.record.create.change.' + CALL_ITEM_FIELD,
    'app.record.edit.change.' + CALL_ITEM_FIELD
  ], function (event) {
    updateReportStatusField(event.record);
    updateResponseContentField(event.record);
    return event;
  });

  kintone.events.on([
    'app.record.create.change.' + PHONE_STATUS_FIELD,
    'app.record.edit.change.' + PHONE_STATUS_FIELD
  ], function (event) {
    updateResponseContentField(event.record);
    return event;
  });

  kintone.events.on([
    'app.record.create.change.' + REPORT_PHONE_STATUS_FIELD,
    'app.record.edit.change.' + REPORT_PHONE_STATUS_FIELD
  ], function (event) {
    syncReportPhoneStatus(event.record);
    updateResponseContentField(event.record);
    return event;
  });

  kintone.events.on([
    'app.record.create.submit',
    'app.record.edit.submit'
  ], function (event) {
    syncReportPhoneStatus(event.record);
    pendingDestination = getDestination(
      originalPhoneStatus,
      getValue(event.record, PHONE_STATUS_FIELD),
      event.record
    );
    if (pendingDestination && !hasAnyContact(getTransferContactData(event.record))) {
      pendingDestination = null;
      event.error = missingTransferContactMessage();
      alert(event.error);
      return event;
    }
    return event;
  });

  kintone.events.on([
    'app.record.create.submit.success',
    'app.record.edit.submit.success'
  ], function (event) {
    var destination = pendingDestination;
    pendingDestination = null;
    var status = getValue(event.record, PHONE_STATUS_FIELD);
    var recordId = event.recordId;
    var work = Promise.resolve(event.record);

    if (shouldProcessCustomer(destination, status)) {
      work = processCustomerInformation(event.record, recordId).then(function () {
        return getSavedContactRecord(recordId);
      });
    }

    if (!destination) {
      return work.then(function () {
        return event;
      }).catch(function (error) {
        console.error('[350 status] 保存後の自動処理エラー', error);
        alert(
          '顧客情報への転記でエラーが発生しました。\n\n' +
          ((error && error.message) || '') +
          '\n\n連絡帳の保存自体は完了しています。'
        );
        return event;
      });
    }

    var popup = openBlankTab();
    return work.then(function (savedRecord) {
      return registerToApp(savedRecord || event.record, destination.type, recordId);
    }).then(function (response) {
      var link = {};
      link[destination.type === 'survey' ? '現地調査レコード番号' : '見積レコード番号'] = { value: response.id };
      var url =
        location.origin + '/k/' + destination.appId + '/show#record=' + response.id;
      return kintone.api(kintone.api.url('/k/v1/record', true), 'PUT', {
        app: kintone.app.getId(),
        id: Number(recordId),
        record: link
      }).catch(function (error) {
        console.error('[350 status] レコード番号の書き戻しに失敗', error);
      }).then(function () {
        navigatePopup(popup, url);
        return event;
      });
    }).catch(function (error) {
      closePopup(popup);
      console.error('[350 status] 保存後の自動処理エラー', error);
      alert(
        '自動コピー処理でエラーが発生しました。\n\n' +
        ((error && error.message) || '') +
        '\n\n連絡帳の保存自体は完了しています。'
      );
      return event;
    });
  });

  kintone.events.on('app.record.detail.show', function (event) {
    updateReportStatusField(event.record);
    updateResponseContentField(event.record);
    hideStatusSortField();
    return event;
  });

  kintone.events.on('app.record.index.show', function (event) {
    var rows = listRowNodes();
    event.records.forEach(function (record, index) {
      var row = rows[index];
      if (!row) return;
      applyListStatusDisplay(row, record);
    });
    return event;
  });
})();
