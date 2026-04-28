(function () {
  'use strict';

  const FIELD_CODE = {
    genkaCode: 'genka_code',
    genkaName: 'genka_name',
    lookupName: 'genka_lookup_name'
  };

  function buildLookupName(record) {
    const code = record[FIELD_CODE.genkaCode]?.value || '';
    const name = record[FIELD_CODE.genkaName]?.value || '';

    if (!record[FIELD_CODE.lookupName]) return;

    record[FIELD_CODE.lookupName].value =
      code && name ? `${code}｜${name}` : '';
  }

  kintone.events.on([
    'app.record.create.show',
    'app.record.edit.show',
    `app.record.create.change.${FIELD_CODE.genkaCode}`,
    `app.record.edit.change.${FIELD_CODE.genkaCode}`,
    `app.record.create.change.${FIELD_CODE.genkaName}`,
    `app.record.edit.change.${FIELD_CODE.genkaName}`,
    'app.record.create.submit',
    'app.record.edit.submit'
  ], function (event) {
    buildLookupName(event.record);
    return event;
  });
})();
