(function () {
    'use strict';

    // ==================================================
    // アプリID
    // ==================================================

    const CURRENT_APP_ID = 341;   // 連絡帳
    const CUSTOMER_APP_ID = 342;  // 顧客情報
    const SURVEY_APP_ID = 354;    // 現地調査
    const ESTIMATE_APP_ID = 349;  // 見積もり


    // ==================================================
    // フィールドコード
    // ==================================================

    const TYPE_FIELD = '取引区分';
    const CALL_ITEM_FIELD = '通話項目';
    const PHONE_STATUS_FIELD = '電話ステータス';
    const REPORT_PHONE_STATUS_FIELD = '報告時電話ステータス';
    const RESPONSE_CONTENT_FIELD = '対応内容';
    const CUSTOMER_ID_FIELD = '顧客ID';

    // 自動反映ボタンのスペースID
    const COPY_BUTTON_SPACE = 'auto_copy';


    // ==================================================
    // 電話ステータス
    // ==================================================

    const STATUS_UNPROCESSED = '未処理';
    const STATUS_PROCESSING = '処理中';
    const STATUS_SURVEY = '現地調査アプリへ';
    const STATUS_ESTIMATE = '見積もりアプリへ';
    const STATUS_PHONE_COMPLETE = '電話対応のみ（完了）';
    const STATUS_CONFIRMED = '確認済み（完了）';


    // ==================================================
    // 通話項目
    // ==================================================

    const CALL_ITEM_REPORT = '報告';


    // ==================================================
    // BtoBフィールド
    // ==================================================

    const BTOB_FIELDS = [
        '工務店名',
        '工務店担当者',
        '工務店ふりがな',
        '工務店住所',
        '工務店電話番号',
        'FAX'
    ];


    // ==================================================
    // BtoCフィールド
    // ==================================================

    const BTOC_FIELDS = [
        '連絡者氏名',
        '連絡者ふりがな',
        '連絡者住所',
        '連絡者電話番号'
    ];


    // ==================================================
    // 詳細画面で空欄なら非表示にする共通フィールド
    // ==================================================

    const COMMON_FIELDS = [
        '現場名',
        '現場ふりがな',
        '現場住所',
        '電話番号',
        '電話番号_予備',
        '通話日時',
        '通話項目',
        '通話内容',
        '電話ステータス',
        '報告時電話ステータス',
        '対応内容',
        '顧客ID',
        '事務担当者',
        '営業担当者'
    ];


    // ==================================================
    // BtoB → 共通項目
    // ==================================================

    const BTOB_COPY_FIELDS = [
        {
            from: '工務店名',
            to: '現場名'
        },
        {
            from: '工務店ふりがな',
            to: '現場ふりがな'
        },
        {
            from: '工務店住所',
            to: '現場住所'
        },
        {
            from: '工務店電話番号',
            to: '電話番号'
        }
    ];


    // ==================================================
    // BtoC → 共通項目
    // ==================================================

    const BTOC_COPY_FIELDS = [
        {
            from: '連絡者氏名',
            to: '現場名'
        },
        {
            from: '連絡者ふりがな',
            to: '現場ふりがな'
        },
        {
            from: '連絡者住所',
            to: '現場住所'
        },
        {
            from: '連絡者電話番号',
            to: '電話番号'
        }
    ];


    // ==================================================
    // 一覧画面の色
    // ==================================================

    const STATUS_COLORS = {
        [STATUS_UNPROCESSED]: '#ffd6e0',
        [STATUS_PROCESSING]: '#fff4cc',
        [STATUS_SURVEY]: '#d9f2d9',
        [STATUS_ESTIMATE]: '#d9f2ee',
        [STATUS_PHONE_COMPLETE]: '#b7e1cd',
        [STATUS_CONFIRMED]: '#b7e1cd'
    };


    // ==================================================
    // 編集開始時の電話ステータス
    // ==================================================

    let originalPhoneStatus = '';


    // ==================================================
    // 保存時に確定した移動先
    // ==================================================

    let pendingDestination = null;


    // ==================================================
    // フィールド値取得
    // ==================================================

    function getValue(record, fieldCode) {

        if (!record) {
            return '';
        }

        if (!record[fieldCode]) {
            return '';
        }

        const value = record[fieldCode].value;

        if (value === null || value === undefined) {
            return '';
        }

        return String(value);
    }


    // ==================================================
    // 空欄判定
    // ==================================================

    function isEmpty(value) {

        if (value === null || value === undefined) {
            return true;
        }

        if (Array.isArray(value)) {
            return value.length === 0;
        }

        return String(value).trim() === '';
    }


    // ==================================================
    // フィールド表示・非表示
    // ==================================================

    function showField(fieldCode, shown) {

        try {

            kintone.app.record.setFieldShown(
                fieldCode,
                shown
            );

        } catch (error) {

            console.warn(
                'フィールド表示切替エラー:',
                fieldCode,
                error
            );
        }
    }


    // ==================================================
    // BtoB / BtoCフィールド表示切替
    // ==================================================

    function updateTradeTypeFields(event) {

        if (!event || !event.record) {
            return event;
        }

        const record = event.record;

        const type = getValue(
            record,
            TYPE_FIELD
        );


        // --------------------------------------------------
        // BtoB
        // --------------------------------------------------

        BTOB_FIELDS.forEach(function (fieldCode) {

            showField(
                fieldCode,
                type === 'BtoB'
            );

        });


        // --------------------------------------------------
        // BtoC
        // --------------------------------------------------

        BTOC_FIELDS.forEach(function (fieldCode) {

            showField(
                fieldCode,
                type === 'BtoC'
            );

        });


        return event;
    }


    // ==================================================
    // 通話項目による電話ステータス表示切替
    // ==================================================

    function updateReportStatusField(event) {

        if (!event || !event.record) {
            return event;
        }

        const callItem = getValue(
            event.record,
            CALL_ITEM_FIELD
        );


        if (callItem === CALL_ITEM_REPORT) {

            // 「報告」の場合
            showField(
                PHONE_STATUS_FIELD,
                false
            );

            showField(
                REPORT_PHONE_STATUS_FIELD,
                true
            );

        } else {

            // 「報告」以外
            showField(
                PHONE_STATUS_FIELD,
                true
            );

            showField(
                REPORT_PHONE_STATUS_FIELD,
                false
            );
        }


        return event;
    }


    // ==================================================
    // 対応内容表示切替
    // ==================================================

    function updateResponseContentField(event) {

        if (!event || !event.record) {
            return event;
        }

        const status = getValue(
            event.record,
            PHONE_STATUS_FIELD
        );

        showField(
            RESPONSE_CONTENT_FIELD,
            status === STATUS_PHONE_COMPLETE
        );

        return event;
    }


    // ==================================================
    // 報告時電話ステータス
    // → 電話ステータスへ反映
    // ==================================================

    function syncReportPhoneStatus(event) {

        if (!event || !event.record) {
            return event;
        }

        const record = event.record;

        const callItem = getValue(
            record,
            CALL_ITEM_FIELD
        );

        if (callItem !== CALL_ITEM_REPORT) {
            return event;
        }

        const reportStatus = getValue(
            record,
            REPORT_PHONE_STATUS_FIELD
        );

        if (record[PHONE_STATUS_FIELD]) {

            record[PHONE_STATUS_FIELD].value =
                reportStatus;
        }

        return event;
    }


    // ==================================================
    // 移動先判定
    //
    // 移動する条件
    //
    // 新規作成
    //   → 現地調査アプリへ
    //   → 見積もりアプリへ
    //
    // 編集
    //   未処理 → 現地調査アプリへ
    //   処理中 → 現地調査アプリへ
    //
    //   未処理 → 見積もりアプリへ
    //   処理中 → 見積もりアプリへ
    //
    // それ以外は移動しない
    // ==================================================

    function getDestination(
        previousStatus,
        currentStatus
    ) {

        // --------------------------------------------------
        // 現地調査アプリ
        // --------------------------------------------------

        if (currentStatus === STATUS_SURVEY) {

            if (
                previousStatus === '' ||
                previousStatus === STATUS_UNPROCESSED ||
                previousStatus === STATUS_PROCESSING
            ) {

                return {
                    type: 'survey',
                    appId: SURVEY_APP_ID,
                    name: '現地調査アプリ'
                };
            }

            return null;
        }


        // --------------------------------------------------
        // 見積もりアプリ
        // --------------------------------------------------

        if (currentStatus === STATUS_ESTIMATE) {

            if (
                previousStatus === '' ||
                previousStatus === STATUS_UNPROCESSED ||
                previousStatus === STATUS_PROCESSING
            ) {

                return {
                    type: 'estimate',
                    appId: ESTIMATE_APP_ID,
                    name: '見積もりアプリ'
                };
            }

            return null;
        }


        return null;
    }


    // ==================================================
    // 顧客検索用データ取得
    // ==================================================

    function getCustomerSearchData(record) {

        const type = getValue(
            record,
            TYPE_FIELD
        );


        // --------------------------------------------------
        // BtoB
        // --------------------------------------------------

        if (type === 'BtoB') {

            return {
                name: getValue(
                    record,
                    '工務店名'
                ),

                address: getValue(
                    record,
                    '工務店住所'
                ),

                phone: getValue(
                    record,
                    '工務店電話番号'
                )
            };
        }


        // --------------------------------------------------
        // BtoC
        // --------------------------------------------------

        if (type === 'BtoC') {

            return {
                name: getValue(
                    record,
                    '連絡者氏名'
                ),

                address: getValue(
                    record,
                    '連絡者住所'
                ),

                phone: getValue(
                    record,
                    '連絡者電話番号'
                )
            };
        }


        return {
            name: '',
            address: '',
            phone: ''
        };
    }


    // ==================================================
    // 文字列正規化
    // ==================================================

    function normalizeValue(value) {

        if (
            value === null ||
            value === undefined
        ) {
            return '';
        }

        return String(value)
            .replace(/　/g, ' ')
            .trim();
    }


    // ==================================================
    // 電話番号正規化
    // ==================================================

    function normalizePhone(value) {

        if (
            value === null ||
            value === undefined
        ) {
            return '';
        }

        return String(value)
            .replace(/-/g, '')
            .replace(/\s/g, '')
            .replace(
                /[０-９]/g,
                function (s) {

                    return String.fromCharCode(
                        s.charCodeAt(0) - 0xfee0
                    );
                }
            )
            .trim();
    }


    // ==================================================
    // 顧客情報アプリ検索
    // ==================================================

    async function findCustomerId(record) {

        const data =
            getCustomerSearchData(record);


        if (
            !data.name ||
            !data.address ||
            !data.phone
        ) {

            console.log(
                '顧客検索に必要な情報が不足しています。'
            );

            return null;
        }


        const escapedName =
            normalizeValue(data.name)
                .replace(/\\/g, '\\\\')
                .replace(/"/g, '\\"');


        const query =
            '顧客名 = "' +
            escapedName +
            '"';


        console.log(
            '顧客情報検索:',
            query
        );


        try {

            const response =
                await kintone.api(
                    kintone.api.url(
                        '/k/v1/records',
                        true
                    ),
                    'GET',
                    {
                        app: CUSTOMER_APP_ID,
                        query: query,
                        fields: [
                            '顧客ID',
                            '顧客名',
                            '住所',
                            '電話番号',
                            '$id'
                        ]
                    }
                );


            console.log(
                '顧客情報検索結果:',
                response.records
            );


            const matched =
                response.records.find(
                    function (customer) {

                        const customerAddress =
                            getValue(
                                customer,
                                '住所'
                            );

                        const customerPhone =
                            getValue(
                                customer,
                                '電話番号'
                            );


                        return (
                            normalizeValue(
                                customerAddress
                            ) ===
                            normalizeValue(
                                data.address
                            )
                        ) &&
                        (
                            normalizePhone(
                                customerPhone
                            ) ===
                            normalizePhone(
                                data.phone
                            )
                        );
                    }
                );


            if (!matched) {

                console.log(
                    '一致する顧客情報がありません。'
                );

                return null;
            }


            let customerId =
                getValue(
                    matched,
                    '顧客ID'
                );


            // 顧客IDが空の場合はレコード番号を使用
            if (!customerId) {

                customerId =
                    getValue(
                        matched,
                        '$id'
                    );
            }


            console.log(
                '既存顧客を発見:',
                customerId
            );


            return customerId || null;


        } catch (error) {

            console.error(
                '顧客情報検索エラー:',
                error
            );

            throw error;
        }
    }


    // ==================================================
    // 顧客情報アプリへ新規登録
    // ==================================================

    async function createCustomerRecord(record) {

        const data =
            getCustomerSearchData(record);


        if (!data.name) {
            throw new Error(
                '顧客名が入力されていないため、顧客情報を登録できません。'
            );
        }

        if (!data.address) {
            throw new Error(
                '住所が入力されていないため、顧客情報を登録できません。'
            );
        }

        if (!data.phone) {
            throw new Error(
                '電話番号が入力されていないため、顧客情報を登録できません。'
            );
        }


        const registrationData = {

            '顧客名': {
                value: normalizeValue(
                    data.name
                )
            },

            '住所': {
                value: normalizeValue(
                    data.address
                )
            },

            '電話番号': {
                value: normalizePhone(
                    data.phone
                )
            }
        };


        console.log(
            '======================================'
        );

        console.log(
            '顧客情報アプリへ新規登録'
        );

        console.log(
            '登録データ:',
            registrationData
        );

        console.log(
            '======================================'
        );


        try {

            const response =
                await kintone.api(
                    kintone.api.url(
                        '/k/v1/record',
                        true
                    ),
                    'POST',
                    {
                        app: CUSTOMER_APP_ID,
                        record: registrationData
                    }
                );


            console.log(
                '顧客情報アプリ登録成功:',
                response
            );


            let customerId =
                response.id;


            // --------------------------------------------------
            // 作成した顧客情報を取得
            // --------------------------------------------------

            try {

                const created =
                    await kintone.api(
                        kintone.api.url(
                            '/k/v1/record',
                            true
                        ),
                        'GET',
                        {
                            app: CUSTOMER_APP_ID,
                            id: response.id
                        }
                    );


                const masterCustomerId =
                    getValue(
                        created.record,
                        '顧客ID'
                    );


                if (masterCustomerId) {

                    customerId =
                        masterCustomerId;
                }


            } catch (error) {

                console.warn(
                    '作成した顧客情報の再取得に失敗しました。レコード番号を顧客IDとして使用します。',
                    error
                );
            }


            console.log(
                '使用する顧客ID:',
                customerId
            );


            return customerId;


        } catch (error) {

            console.error(
                '顧客情報アプリ登録エラー:',
                error
            );

            console.error(
                'error.code:',
                error.code
            );

            console.error(
                'error.message:',
                error.message
            );

            console.error(
                'error.errors:',
                error.errors
            );


            throw new Error(
                '顧客情報アプリへの登録に失敗しました。\n' +
                (error.message || '')
            );
        }
    }


    // ==================================================
    // 顧客ID取得
    //
    // ①連絡帳に顧客IDあり
    //     ↓
    //   そのIDを使用
    //
    // ②顧客情報に既存顧客あり
    //     ↓
    //   その顧客IDを使用
    //
    // ③どちらもなし
    //     ↓
    //   顧客情報アプリへ新規登録
    // ==================================================

    async function getOrCreateCustomerId(record) {

        const existingCustomerId =
            getValue(
                record,
                CUSTOMER_ID_FIELD
            );


        if (existingCustomerId) {

            console.log(
                '連絡帳に既存の顧客IDがあります:',
                existingCustomerId
            );

            return existingCustomerId;
        }


        const foundCustomerId =
            await findCustomerId(record);


        if (foundCustomerId) {

            console.log(
                '既存顧客を使用:',
                foundCustomerId
            );

            return foundCustomerId;
        }


        console.log(
            '既存顧客が見つからないため、新規登録します。'
        );


        return await createCustomerRecord(
            record
        );
    }


    // ==================================================
    // 連絡帳へ顧客IDを書き戻す
    //
    // ★重要
    // $idはrecordの中に入れない
    // APIのidにレコード番号を指定する
    // ==================================================

    async function updateContactCustomerId(
        recordId,
        customerId
    ) {

        if (!recordId || !customerId) {

            console.warn(
                '連絡帳への顧客ID書き戻しをスキップしました。',
                {
                    recordId: recordId,
                    customerId: customerId
                }
            );

            return;
        }


        const body = {

            app: CURRENT_APP_ID,

            id: Number(recordId),

            record: {

                [CUSTOMER_ID_FIELD]: {
                    value: String(customerId)
                }
            }
        };


        console.log(
            '連絡帳顧客ID更新データ:',
            body
        );


        try {

            const response =
                await kintone.api(
                    kintone.api.url(
                        '/k/v1/record',
                        true
                    ),
                    'PUT',
                    body
                );


            console.log(
                '連絡帳への顧客ID書き戻し成功:',
                response
            );


            return response;


        } catch (error) {

            console.error(
                '連絡帳への顧客ID書き戻しに失敗しました。',
                error
            );

            throw new Error(
                '連絡帳への顧客ID反映に失敗しました。\n' +
                (error.message || '不明なエラー')
            );
        }
    }


    // ==================================================
    // 現地調査アプリ登録データ
    // ==================================================

    function createSurveyRegistrationData(record) {

        const type =
            getValue(
                record,
                TYPE_FIELD
            );


        let customerName = '';
        let customerAddress = '';
        let phoneNumber = '';


        // --------------------------------------------------
        // BtoB
        // --------------------------------------------------

        if (type === 'BtoB') {

            customerName =
                getValue(
                    record,
                    '工務店名'
                );

            customerAddress =
                getValue(
                    record,
                    '工務店住所'
                );

            phoneNumber =
                getValue(
                    record,
                    '工務店電話番号'
                );
        }


        // --------------------------------------------------
        // BtoC
        // --------------------------------------------------

        else if (type === 'BtoC') {

            customerName =
                getValue(
                    record,
                    '連絡者氏名'
                );

            customerAddress =
                getValue(
                    record,
                    '連絡者住所'
                );

            phoneNumber =
                getValue(
                    record,
                    '連絡者電話番号'
                );
        }


        else {

            throw new Error(
                '取引区分がBtoBまたはBtoCではありません。'
            );
        }


        console.log(
            '===== 現地調査アプリ コピー元 ====='
        );

        console.log(
            '取引区分:',
            type
        );

        console.log(
            '顧客名:',
            customerName
        );

        console.log(
            '顧客住所:',
            customerAddress
        );

        console.log(
            '電話番号:',
            phoneNumber
        );


        // --------------------------------------------------
        // 必須チェック
        // --------------------------------------------------

        if (
            !customerName ||
            !customerAddress ||
            !phoneNumber
        ) {

            throw new Error(
                '現地調査アプリへコピーする顧客情報が不足しています。\n\n' +
                '顧客名：' + customerName + '\n' +
                '顧客住所：' + customerAddress + '\n' +
                '電話番号：' + phoneNumber
            );
        }


        const registrationData = {

            '顧客名': {
                value: customerName
            },

            '顧客住所': {
                value: customerAddress
            },

            '電話番号': {
                value: phoneNumber
            }
        };


        // 顧客ID
        const customerId =
            getValue(
                record,
                CUSTOMER_ID_FIELD
            );


        if (customerId) {

            registrationData[CUSTOMER_ID_FIELD] = {
                value: customerId
            };
        }


        console.log(
            '現地調査アプリ登録データ:',
            registrationData
        );


        return registrationData;
    }


    // ==================================================
    // 見積もりアプリ登録データ
    // ==================================================

    function createEstimateRegistrationData(record) {

        const type =
            getValue(
                record,
                TYPE_FIELD
            );


        const data = {

            // 連絡帳「現場名」
            '現場名': {
                value: getValue(
                    record,
                    '現場名'
                )
            },

            // 連絡帳「現場住所」
            // → 見積もり「現場場所」
            '現場場所': {
                value: getValue(
                    record,
                    '現場住所'
                )
            }
        };


        // --------------------------------------------------
        // BtoB
        // --------------------------------------------------

        if (type === 'BtoB') {

            data['顧客名_御中'] = {
                value: getValue(
                    record,
                    '工務店名'
                )
            };
        }


        // --------------------------------------------------
        // BtoC
        // --------------------------------------------------

        else if (type === 'BtoC') {

            data['顧客名_様'] = {
                value: getValue(
                    record,
                    '連絡者氏名'
                )
            };
        }


        // --------------------------------------------------
        // 顧客ID
        // --------------------------------------------------

        const customerId =
            getValue(
                record,
                CUSTOMER_ID_FIELD
            );


        if (customerId) {

            data[CUSTOMER_ID_FIELD] = {
                value: customerId
            };
        }


        console.log(
            '見積もりアプリ登録データ:',
            data
        );


        return data;
    }


    // ==================================================
    // 別アプリへ登録
    // ==================================================

    async function registerToApp(
        record,
        destination
    ) {

        let appId;
        let registrationData;


        // --------------------------------------------------
        // 現地調査
        // --------------------------------------------------

        if (destination === 'survey') {

            appId =
                SURVEY_APP_ID;

            registrationData =
                createSurveyRegistrationData(
                    record
                );
        }


        // --------------------------------------------------
        // 見積もり
        // --------------------------------------------------

        else if (destination === 'estimate') {

            appId =
                ESTIMATE_APP_ID;

            registrationData =
                createEstimateRegistrationData(
                    record
                );
        }


        else {

            throw new Error(
                '登録先が不正です。'
            );
        }


        console.log(
            '======================================'
        );

        console.log(
            '別アプリ登録開始'
        );

        console.log(
            '登録先アプリID:',
            appId
        );

        console.log(
            '送信データ:',
            registrationData
        );

        console.log(
            '======================================'
        );


        try {

            const response =
                await kintone.api(
                    kintone.api.url(
                        '/k/v1/record',
                        true
                    ),
                    'POST',
                    {
                        app: appId,
                        record: registrationData
                    }
                );


            if (
                !response ||
                !response.id
            ) {

                throw new Error(
                    '登録先レコードIDを取得できませんでした。'
                );
            }


            console.log(
                '別アプリ登録成功:',
                response
            );


            return response;


        } catch (error) {

            console.error(
                '別アプリ登録エラー:',
                error
            );

            console.error(
                'error.code:',
                error.code
            );

            console.error(
                'error.message:',
                error.message
            );

            console.error(
                'error.errors:',
                error.errors
            );


            throw new Error(
                '登録先アプリへのコピーに失敗しました。\n' +
                (error.message || '')
            );
        }
    }


    // ==================================================
    // 保存済み連絡帳レコード取得
    // ==================================================

    async function getSavedContactRecord(
        recordId
    ) {

        if (!recordId) {

            throw new Error(
                '連絡帳レコードIDを取得できませんでした。'
            );
        }


        try {

            const response =
                await kintone.api(
                    kintone.api.url(
                        '/k/v1/record',
                        true
                    ),
                    'GET',
                    {
                        app: CURRENT_APP_ID,
                        id: Number(recordId)
                    }
                );


            if (
                !response ||
                !response.record
            ) {

                throw new Error(
                    '保存済み連絡帳レコードを取得できませんでした。'
                );
            }


            return response.record;


        } catch (error) {

            console.error(
                '保存済み連絡帳取得エラー:',
                error
            );

            throw error;
        }
    }


    // ==================================================
    // 顧客情報自動処理
    // ==================================================

    async function processCustomerInformation(
        savedRecord,
        recordId
    ) {

        console.log(
            '======================================'
        );

        console.log(
            '顧客情報自動処理開始'
        );

        console.log(
            '======================================'
        );


        // --------------------------------------------------
        // 顧客ID取得または新規作成
        // --------------------------------------------------

        const customerId =
            await getOrCreateCustomerId(
                savedRecord
            );


        if (!customerId) {

            throw new Error(
                '顧客IDを取得できませんでした。'
            );
        }


        console.log(
            '使用する顧客ID:',
            customerId
        );


        // --------------------------------------------------
        // 連絡帳へ顧客IDを書き戻す
        // --------------------------------------------------

        const currentCustomerId =
            getValue(
                savedRecord,
                CUSTOMER_ID_FIELD
            );


        if (
            currentCustomerId !==
            String(customerId)
        ) {

            await updateContactCustomerId(
                recordId,
                customerId
            );
        }


        console.log(
            '顧客情報自動処理完了'
        );


        return customerId;
    }


    // ==================================================
    // 自動反映ボタン
    //
    // BtoB
    // 工務店情報 → 共通項目
    //
    // BtoC
    // 連絡者情報 → 共通項目
    //
    // さらに既存顧客を検索して顧客IDを反映
    // ==================================================

    function createCopyButton() {

        if (
            document.getElementById(
                'copy-btoc-button'
            )
        ) {
            return;
        }


        let space;


        try {

            space =
                kintone.app.record.getSpaceElement(
                    COPY_BUTTON_SPACE
                );

        } catch (error) {

            console.error(
                '自動反映スペース取得エラー:',
                error
            );

            return;
        }


        if (!space) {
            return;
        }


        const button =
            document.createElement('button');


        button.id =
            'copy-btoc-button';

        button.type =
            'button';

        button.textContent =
            '自動反映';


        Object.assign(
            button.style,
            {
                padding: '8px 20px',
                fontSize: '14px',
                cursor: 'pointer',
                margin: '5px',
                border: '1px solid #888',
                borderRadius: '4px',
                background: '#fff',
                color: '#333'
            }
        );


        button.addEventListener(
            'click',
            async function () {

                button.disabled = true;


                try {

                    const current =
                        kintone.app.record.get();


                    if (
                        !current ||
                        !current.record
                    ) {

                        throw new Error(
                            'レコードを取得できませんでした。'
                        );
                    }


                    const record =
                        current.record;


                    const type =
                        getValue(
                            record,
                            TYPE_FIELD
                        );


                    let copyFields;


                    if (type === 'BtoB') {

                        copyFields =
                            BTOB_COPY_FIELDS;

                    } else if (type === 'BtoC') {

                        copyFields =
                            BTOC_COPY_FIELDS;

                    } else {

                        alert(
                            '取引区分を選択してください。'
                        );

                        return;
                    }


                    // ------------------------------------------------
                    // 共通項目へコピー
                    // ------------------------------------------------

                    copyFields.forEach(
                        function (field) {

                            if (
                                record[field.from] &&
                                record[field.to]
                            ) {

                                record[field.to].value =
                                    record[field.from].value;
                            }
                        }
                    );


                    // ------------------------------------------------
                    // 顧客情報検索
                    // ------------------------------------------------

                    const customerId =
                        await findCustomerId(
                            record
                        );


                    if (
                        customerId &&
                        record[CUSTOMER_ID_FIELD]
                    ) {

                        record[
                            CUSTOMER_ID_FIELD
                        ].value =
                            customerId;
                    }


                    // ------------------------------------------------
                    // 画面へ反映
                    // ------------------------------------------------

                    kintone.app.record.set({
                        record: record
                    });


                } catch (error) {

                    console.error(
                        '自動反映エラー:',
                        error
                    );

                    alert(
                        '自動反映中にエラーが発生しました。\n\n' +
                        (error.message || '')
                    );

                } finally {

                    button.disabled = false;
                }
            }
        );


        space.appendChild(button);
    }


    // ==================================================
    // 入力画面初期化
    // ==================================================

    function initialize(event) {

        updateTradeTypeFields(event);

        updateReportStatusField(event);

        updateResponseContentField(event);

        setTimeout(
            function () {

                updateTradeTypeFields(event);

                updateReportStatusField(event);

                updateResponseContentField(event);

                createCopyButton();

            },
            300
        );

        return event;
    }


    // ==================================================
    // 新規作成画面
    // ==================================================

    kintone.events.on(
        'app.record.create.show',
        function (event) {

            originalPhoneStatus = '';

            pendingDestination = null;

            return initialize(event);
        }
    );


    // ==================================================
    // 編集画面
    // ==================================================

    kintone.events.on(
        'app.record.edit.show',
        function (event) {

            originalPhoneStatus =
                getValue(
                    event.record,
                    PHONE_STATUS_FIELD
                );

            pendingDestination = null;


            console.log(
                '編集開始時ステータス:',
                originalPhoneStatus
            );


            return initialize(event);
        }
    );


    // ==================================================
    // 取引区分変更
    // ==================================================

    kintone.events.on(
        [
            'app.record.create.change.取引区分',
            'app.record.edit.change.取引区分'
        ],
        function (event) {

            updateTradeTypeFields(event);

            return event;
        }
    );


    // ==================================================
    // 通話項目変更
    // ==================================================

    kintone.events.on(
        [
            'app.record.create.change.通話項目',
            'app.record.edit.change.通話項目'
        ],
        function (event) {

            updateReportStatusField(event);

            updateResponseContentField(event);

            return event;
        }
    );


    // ==================================================
    // 電話ステータス変更
    // ==================================================

    kintone.events.on(
        [
            'app.record.create.change.電話ステータス',
            'app.record.edit.change.電話ステータス'
        ],
        function (event) {

            updateResponseContentField(event);

            return event;
        }
    );


    // ==================================================
    // 報告時電話ステータス変更
    // ==================================================

    kintone.events.on(
        [
            'app.record.create.change.報告時電話ステータス',
            'app.record.edit.change.報告時電話ステータス'
        ],
        function (event) {

            syncReportPhoneStatus(event);

            updateResponseContentField(event);

            return event;
        }
    );


    // ==================================================
    // 保存直前
    // ==================================================

    kintone.events.on(
        [
            'app.record.create.submit',
            'app.record.edit.submit'
        ],
        function (event) {

            // --------------------------------------------------
            // 「報告」の場合
            // 報告時電話ステータス
            // ↓
            // 電話ステータス
            // --------------------------------------------------

            syncReportPhoneStatus(event);


            const currentStatus =
                getValue(
                    event.record,
                    PHONE_STATUS_FIELD
                );


            // --------------------------------------------------
            // 保存前に移動先を確定
            // --------------------------------------------------

            pendingDestination =
                getDestination(
                    originalPhoneStatus,
                    currentStatus
                );


            console.log(
                '======================================'
            );

            console.log(
                '保存直前'
            );

            console.log(
                '保存前ステータス:',
                originalPhoneStatus
            );

            console.log(
                '現在のステータス:',
                currentStatus
            );

            console.log(
                '確定した移動先:',
                pendingDestination
            );

            console.log(
                '======================================'
            );


            return event;
        }
    );


    // ==================================================
    // 保存成功
    // ==================================================

    kintone.events.on(
        [
            'app.record.create.submit.success',
            'app.record.edit.submit.success'
        ],
        async function (event) {

            const destination =
                pendingDestination;


            console.log(
                '======================================'
            );

            console.log(
                '保存成功'
            );

            console.log(
                '連絡帳レコードID:',
                event.recordId
            );

            console.log(
                '移動先:',
                destination
            );

            console.log(
                '======================================'
            );


            try {

                // ------------------------------------------------
                // 保存済み連絡帳を取得
                // ------------------------------------------------

                let savedRecord =
                    await getSavedContactRecord(
                        event.recordId
                    );


                // ------------------------------------------------
                // 顧客情報アプリへ自動処理
                // ------------------------------------------------

                await processCustomerInformation(
                    savedRecord,
                    event.recordId
                );


                // ------------------------------------------------
                // 顧客ID書き戻し後の最新レコード取得
                // ------------------------------------------------

                savedRecord =
                    await getSavedContactRecord(
                        event.recordId
                    );


                console.log(
                    '顧客ID反映後の連絡帳:',
                    savedRecord
                );


                // ------------------------------------------------
                // 移動不要の場合
                // ------------------------------------------------

                if (!destination) {

                    console.log(
                        '別アプリへの移動はありません。'
                    );

                    pendingDestination = null;

                    return event;
                }


                // ------------------------------------------------
                // 現地調査 / 見積もりへ登録
                // ------------------------------------------------

                const response =
                    await registerToApp(
                        savedRecord,
                        destination.type
                    );


                if (
                    !response ||
                    !response.id
                ) {

                    throw new Error(
                        destination.name +
                        'の登録レコードIDを取得できませんでした。'
                    );
                }


                // ------------------------------------------------
                // 移動先URL
                // ------------------------------------------------

                const targetUrl =
                    location.origin +
                    '/k/' +
                    destination.appId +
                    '/show#record=' +
                    response.id;


                console.log(
                    '登録先URL:',
                    targetUrl
                );


                // ------------------------------------------------
                // 別アプリへ移動
                // ------------------------------------------------

                pendingDestination = null;

                window.location.href =
                    targetUrl;


                return event;


            } catch (error) {

                console.error(
                    '======================================'
                );

                console.error(
                    '保存後の自動処理エラー'
                );

                console.error(
                    error
                );

                console.error(
                    'error.code:',
                    error.code
                );

                console.error(
                    'error.message:',
                    error.message
                );

                console.error(
                    'error.errors:',
                    error.errors
                );

                console.error(
                    '======================================'
                );


                pendingDestination = null;


                alert(
                    '自動コピー処理でエラーが発生しました。\n\n' +
                    (error.message || '') +
                    '\n\n' +
                    '連絡帳の保存自体は完了しています。\n' +
                    'F12 → Consoleで詳細を確認してください。'
                );


                return event;
            }
        }
    );


    // ==================================================
    // 詳細画面
    //
    // BtoB / BtoCをまとめて非表示にはしない
    //
    // 各フィールドを個別に確認して
    // 空欄なら非表示
    // 入力されていれば表示
    // ==================================================

    kintone.events.on(
        'app.record.detail.show',
        function (event) {

            const record =
                event.record;


            const fields = [
                ...BTOB_FIELDS,
                ...BTOC_FIELDS,
                ...COMMON_FIELDS
            ];


            fields.forEach(
                function (fieldCode) {

                    if (!record[fieldCode]) {
                        return;
                    }


                    const value =
                        record[fieldCode].value;


                    showField(
                        fieldCode,
                        !isEmpty(value)
                    );
                }
            );


            // 通話項目による表示
            updateReportStatusField(event);


            // 対応内容
            updateResponseContentField(event);


            return event;
        }
    );


    // ==================================================
    // 一覧画面
    //
    // 表示・非表示は変更しない
    // 電話ステータスによる色分けだけ行う
    // ==================================================

    kintone.events.on(
        'app.record.index.show',
        function (event) {

            const rows =
                document.querySelectorAll(
                    '.recordlist-row-gaia'
                );


            event.records.forEach(
                function (
                    record,
                    index
                ) {

                    const row =
                        rows[index];


                    if (!row) {
                        return;
                    }


                    const status =
                        getValue(
                            record,
                            PHONE_STATUS_FIELD
                        );


                    const color =
                        STATUS_COLORS[status];


                    if (color) {

                        row.style.backgroundColor =
                            color;
                    }
                }
            );


            return event;
        }
    );

})();