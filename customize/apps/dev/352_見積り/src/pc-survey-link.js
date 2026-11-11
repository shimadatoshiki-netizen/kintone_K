(function () {
  'use strict';

  var SURVEY_APP_ID = 347;
  var CONTACT_APP_ID = 350;
  var CUSTOMER_APP_ID = 351;
  var SURVEY_ID_FIELD = '現地調査レコード番号';
  var CONTACT_ID_FIELD = '連絡帳レコード番号';

  var SURVEY_DEFAULTS = {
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

  function text(record, code) {
    if (!record || !record[code] || record[code].value == null) return '';
    return String(record[code].value).trim();
  }

  function api(method, path, body) {
    return kintone.api(kintone.api.url(path, true), method, body);
  }

  function put(appId, id, record) {
    return api('PUT', '/k/v1/record', { app: appId, id: Number(id), record: record });
  }

  function escapeQuery(value) {
    return String(value || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function surveyName(record) {
    return text(record, '顧客名_様') || text(record, '現場名') || text(record, '顧客名');
  }

  function ensureCustomer(record) {
    var existing = text(record, '顧客ID');
    if (existing) return Promise.resolve(existing);
    var name = surveyName(record);
    var address = text(record, '現場場所');
    if (!name && !address) return Promise.reject(new Error('現場名または住所がないため、顧客情報を作成できません。'));
    var display = name || address.split(/\r?\n/)[0];
    if (!name) {
      return createCustomer(display, address);
    }
    return api('GET', '/k/v1/records', {
      app: CUSTOMER_APP_ID,
      query: '顧客名 = "' + escapeQuery(name) + '" limit 100',
      fields: ['顧客ID', '文字列__複数行__2']
    }).then(function (res) {
      var addressKey = address.replace(/\s/g, '');
      var matched = (res.records || []).find(function (customer) {
        return text(customer, '文字列__複数行__2').replace(/\s/g, '') === addressKey;
      });
      if (matched) return text(matched, '顧客ID');
      return createCustomer(display, address);
    });
  }

  function createCustomer(name, address) {
    var rec = { 顧客名: { value: name } };
    if (address) rec['文字列__複数行__2'] = { value: address };
    return api('POST', '/k/v1/record', { app: CUSTOMER_APP_ID, record: rec }).then(function (res) {
      return api('GET', '/k/v1/record', { app: CUSTOMER_APP_ID, id: res.id }).then(function (got) {
        return text(got.record, '顧客ID') || String(res.id);
      });
    });
  }

  function ensureContact(record, recordId, customerId, name, address) {
    var existing = text(record, CONTACT_ID_FIELD);
    if (existing) return Promise.resolve(existing);
    var rec = {
      取引区分: { value: 'BtoC' },
      通話項目: { value: '見積' },
      電話ステータス: { value: '処理中' },
      連絡者氏名: { value: name },
      現場名: { value: name },
      現場住所: { value: address },
      顧客ID: { value: customerId },
      見積レコード番号: { value: String(recordId) }
    };
    if (address) rec['連絡者住所'] = { value: address.split(/\r?\n/)[0] };
    return api('POST', '/k/v1/record', { app: CONTACT_APP_ID, record: rec }).then(function (res) {
      return String(res.id);
    });
  }

  function createSurvey(record, recordId) {
    var name = surveyName(record);
    var address = text(record, '現場場所');
    return ensureCustomer(record).then(function (customerId) {
      return ensureContact(record, recordId, customerId, name, address).then(function (contactId) {
        var survey = {
          顧客名: { value: name },
          顧客住所: { value: address },
          顧客ID: { value: customerId },
          連絡帳レコード番号: { value: contactId },
          見積レコード番号: { value: String(recordId) }
        };
        Object.keys(SURVEY_DEFAULTS).forEach(function (code) {
          survey[code] = { value: SURVEY_DEFAULTS[code] };
        });
        return api('POST', '/k/v1/record', { app: SURVEY_APP_ID, record: survey }).then(function (res) {
          var surveyId = String(res.id);
          var estimatePatch = {};
          estimatePatch[SURVEY_ID_FIELD] = { value: surveyId };
          estimatePatch[CONTACT_ID_FIELD] = { value: contactId };
          if (customerId) estimatePatch['顧客ID'] = { value: customerId };
          var contactPatch = {};
          contactPatch[SURVEY_ID_FIELD] = { value: surveyId };
          return Promise.all([
            put(kintone.app.getId(), recordId, estimatePatch),
            put(CONTACT_APP_ID, contactId, contactPatch)
          ]).then(function () {
            return surveyId;
          });
        });
      });
    });
  }

  function openSurvey(id) {
    window.open(location.origin + '/k/' + SURVEY_APP_ID + '/show#record=' + id, '_blank', 'noopener');
  }

  kintone.events.on('app.record.detail.show', function (event) {
    if (document.getElementById('js-create-survey-from-estimate')) return event;
    var toolbar = document.querySelector('.gaia-argoui-app-toolbar');
    if (!toolbar) return event;
    var surveyId = text(event.record, SURVEY_ID_FIELD);
    var button = document.createElement('button');
    button.type = 'button';
    button.id = 'js-create-survey-from-estimate';
    button.textContent = surveyId ? '現地調査を開く' : '現地調査を作成';
    button.style.marginLeft = '8px';
    button.style.height = '40px';
    button.addEventListener('click', function () {
      var currentId = button.getAttribute('data-survey-id') || surveyId;
      if (currentId) {
        openSurvey(currentId);
        return;
      }
      button.disabled = true;
      createSurvey(event.record, event.recordId).then(function (id) {
        button.disabled = false;
        button.textContent = '現地調査を開く';
        button.setAttribute('data-survey-id', id);
        openSurvey(id);
      }).catch(function (err) {
        button.disabled = false;
        console.error(err);
        alert('現地調査の作成に失敗しました。\n\n' + ((err && err.message) || ''));
      });
    });
    var statusMenu = toolbar.querySelector('.gaia-argoui-app-toolbar-statusmenu');
    if (statusMenu && statusMenu.parentNode) statusMenu.parentNode.insertBefore(button, statusMenu.nextSibling);
    else toolbar.appendChild(button);
    return event;
  });
})();
