/**
 * 担当者マスタ(302) → 工事報告(294) テーブル_15「作業者」選択肢の自動同期
 *
 * 担当者の追加・更新・削除後に、294 の複数選択オプションを最新化する。
 */
(function () {
  'use strict';

  var WORK_REPORT_APP_ID = 294;
  var MASTER_APP_ID = Number(kintone.app.getId());
  var SUBTABLE_CODE = 'テーブル_15';
  var FIELD_CODE = '作業者_実績';
  var FIELD_LABEL = '作業者';
  var MASTER_NAME_FIELD = '文字列__1行_';
  var syncing = false;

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
          if (name) {
            names.push(name);
          }
        });
        if (records.length < limit) {
          return names;
        }
        offset += limit;
        return fetchPage();
      });
    }

    return fetchPage().then(function () {
      var seen = {};
      return names.filter(function (name) {
        if (seen[name]) {
          return false;
        }
        seen[name] = true;
        return true;
      });
    });
  }

  function buildOptions(names) {
    var options = {};
    names.forEach(function (name, index) {
      options[name] = {
        label: name,
        index: String(index)
      };
    });
    return options;
  }

  function optionKeys(options) {
    return Object.keys(options || {}).sort();
  }

  function optionsEqual(a, b) {
    var ka = optionKeys(a);
    var kb = optionKeys(b);
    if (ka.length !== kb.length) {
      return false;
    }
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
          if (status === 'SUCCESS') {
            resolve();
            return;
          }
          if (status === 'FAIL' || status === 'CANCEL') {
            reject(new Error('294 deploy failed: ' + status));
            return;
          }
          if (tries >= 40) {
            reject(new Error('294 deploy timeout'));
            return;
          }
          setTimeout(poll, 1500);
        }).catch(reject);
      }
      poll();
    });
  }

  /**
   * 302 の担当者名一覧で 294 作業者選択肢を更新する
   *
   * @returns {Promise<{updated: boolean}>}
   */
  function syncWorkerOptionsToWorkReport() {
    if (syncing) {
      return Promise.resolve({ updated: false, reason: 'busy' });
    }
    syncing = true;

    return fetchAllWorkerNames()
      .then(function (names) {
        if (!names.length) {
          return { updated: false, reason: 'empty' };
        }
        var nextOptions = buildOptions(names);

        return kintone.api(
          kintone.api.url('/k/v1/preview/app/form/fields.json', true),
          'GET',
          { app: WORK_REPORT_APP_ID }
        ).then(function (form) {
          var subtable = form.properties && form.properties[SUBTABLE_CODE];
          var field = subtable && subtable.fields && subtable.fields[FIELD_CODE];
          if (!field) {
            return { updated: false, reason: 'field-missing' };
          }
          if (optionsEqual(field.options, nextOptions)) {
            return { updated: false, reason: 'same' };
          }

          return kintone.api(
            kintone.api.url('/k/v1/preview/app/form/fields.json', true),
            'PUT',
            {
              app: WORK_REPORT_APP_ID,
              properties: {
                テーブル_15: {
                  type: 'SUBTABLE',
                  code: SUBTABLE_CODE,
                  label: (subtable && subtable.label) || '工事実績',
                  fields: {
                    作業者_実績: {
                      type: 'MULTI_SELECT',
                      code: FIELD_CODE,
                      label: FIELD_LABEL,
                      noLabel: false,
                      required: false,
                      options: nextOptions,
                      defaultValue: field.defaultValue || []
                    }
                  }
                }
              }
            }
          ).then(function () {
            return kintone.api(
              kintone.api.url('/k/v1/preview/app/deploy.json', true),
              'POST',
              { apps: [{ app: WORK_REPORT_APP_ID }] }
            );
          }).then(function () {
            return waitDeploy();
          }).then(function () {
            console.info('[302→294] 作業者選択肢を更新しました', names.length + '件');
            return { updated: true };
          });
        });
      })
      .catch(function (error) {
        console.warn('[302→294] 作業者選択肢の同期に失敗しました', error);
        return { updated: false, reason: 'error', error: error };
      })
      .then(function (result) {
        syncing = false;
        return result;
      });
  }

  // 追加・編集保存後に同期
  kintone.events.on([
    'app.record.create.submit.success',
    'app.record.edit.submit.success'
  ], function (event) {
    syncWorkerOptionsToWorkReport();
    return event;
  });

  // 削除後に同期（削除完了を少し待つ）
  kintone.events.on('app.record.detail.delete.submit', function (event) {
    setTimeout(function () {
      syncWorkerOptionsToWorkReport();
    }, 1500);
    return event;
  });

  window.__syncWorkerOptionsToWorkReport = syncWorkerOptionsToWorkReport;
})();
