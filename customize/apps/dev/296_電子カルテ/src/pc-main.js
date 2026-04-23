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