// ============================================================================
// 共通設定
// ============================================================================
const UTM_RULES = {
    // 共通
    hideKeywords: [
        "ALA_gift_",
        "BKR_gift_",
        "GMO_gift_",
        "CRS_gift_",
        "fbtrg_",
        "google",
        "yahoo"
    ],
    // 60歳
    hideAgeKeywords_60: [
        "ALA_gift_",
        "BKR_gift_",
        "GMO_gift_",
        "CRS_gift_",
        "fbtrg_anax",
        "google",
        "yahoo"
    ]
};

const STEP_VALIDATION = {
    singleChoice: "選択してください。",
    appointment: "ご希望の日時を選択してください。",
    otherTime: "希望時間を入力してください。",
    fallback: "入力内容をご確認ください。"
};

const STEP_EBOOK = {
    buttonText: "電子書籍を閲覧する",
    url: "https://library.jpreturns.com/"
};

const STEP_SENDING = {
    text: "送信中です…"
};

const STEP_SEND_ERROR = "エラーが発生し、データを送信できませんでした。お手数ですが、時間をおいて再度お試しください。";

// ============================================================================
// 前半フォーム：進呈条件・質問・同意
// ============================================================================
const GIFT_TERMS_CONFIG = {
    link_text_prefix: "進呈条件の詳細は",
    link_text_clickable: "こちら",
    dialog_label: "進呈条件の詳細",
    close_text: "閉じる",
    error_text: "進呈条件を読み込めませんでした。以下のリンクからご確認ください。",
    fallback_link_text: "進呈条件を別ページで開く"
};

const initialQuestions = [
    // STEP1：投資経験
    {
        id: "has_investment",
        item: "現在の投資状況",
        question: "現在、投資は行っていますか？",
        answer_method: "single-choice",
        columns: 2,
        choiceStyle: "card",
        options: [
            { label: "まだ投資を\nしていない", value: "まだ投資をしていない", iconImage: "/common/images/investment_beginner.svg" },
            { label: "もうすでに\n投資をしている", value: "もうすでに投資をしている", iconImage: "/common/images/investment_experienced.svg" }
        ],
        key: "has_investment"
    },
    // STEP2：年収
    {
        id: "annual_income",
        item: "年収",
        question: "ご年収は？",
        answer_method: "single-choice",
        columns: 2,
        options: [
            {
                label: "500万円未満",
                value: "0～399万",
                hideFor: "hideKeywords"
            },
            { label: "500万円～", value: "500～599万" },
            { label: "700万円～", value: "700～799万" },
            { label: "800万円～", value: "800～899万" },
            { label: "900万円～", value: "900～999万" },
            { label: "1000万円～", value: "1000～1099万" },
            { label: "1500万円～", value: "1500～1999万" },
            { label: "2000万円～", value: "2000～2499万" },
            { label: "3000万円～", value: "3000～3999万" },
            { label: "5000万円～", value: "5000万～1億未満" }
        ],
        key: "annual_income"
    },
    // STEP3：保有金融資産・職業
    {
        id: "assets",
        item: "保有金融資産",
        question: "ご保有金融資産は？",
        answer_method: "single-choice",
        columns: 2,
        options: [
            { label: "100万円未満", value: "0～99万" },
            { label: "100万円～", value: "100～499万" },
            { label: "500万円〜", value: "500〜999万" },
            { label: "1000万円〜", value: "1000〜2999万" },
            { label: "3000万円〜", value: "3000〜4999万" },
            { label: "5000万円〜", value: "5000〜9999万" }
        ],
        key: "assets"
    },
    {
        id: "occupation",
        item: "職業",
        question: "ご職業は？",
        answer_method: "single-choice",
        columns: 2,
        options: [
            { label: "会社員 (上場企業)", value: "会社員（上場企業）" },
            { label: "会社員 (その他)", value: "会社員（その他）" },
            { label: "公務員", value: "公務員" },
            { label: "経営者、役員", value: "経営者" },
            { label: "医師", value: "士業（医師、看護師、弁護士、税護士など）" },
            { label: "士業 (弁護士、税理士等)", value: "士業（医師、看護師、弁護士、税護士など）" },
            {
                label: "その他",
                value: "その他",
                hideFor: "hideKeywords"
            }
        ],
        key: "occupation"
    },
    // STEP4：年齢
    {
        id: "age_group",
        item: "年齢",
        question: "ご年齢は？",
        answer_method: "single-choice",
        columns: 2,
        options: [
            {
                label: "20歳未満",
                value: "20歳未満",
                hideFor: "hideKeywords"
            },
            {
                label: "20～24歳",
                value: "20～24歳",
                hideFor: "hideKeywords"
            },
            { label: "25～29歳", value: "25～29歳" },
            { label: "30～34歳", value: "30～34歳" },
            { label: "35～39歳", value: "35～39歳" },
            { label: "40～44歳", value: "40～44歳" },
            { label: "45～49歳", value: "45～49歳" },
            { label: "50～54歳", value: "50～54歳" },
            { label: "55～59歳", value: "55～59歳" },
            {
                label: "60歳～",
                value: "60～64歳",
                hideFor: "hideAgeKeywords_60"
            }
        ],
        key: "age_group"
    },
    // STEP5：個人情報・ギフト
    {
        id: "name_kanji",
        item: "お名前",
        answer_method: "text-pair",
        columns: 2,
        question: "お名前",
        titleAlign: "left",
        inputs: [
            { label: "姓", key: "last_name", placeholder: "山田", type: "text", autocomplete: "family-name" },
            { label: "名", key: "first_name", placeholder: "太郎", type: "text", autocomplete: "given-name" }
        ],
        combinedValidation: (v1, v2) => (v1 && v1.trim().length > 0) && (v2 && v2.trim().length > 0),
        combinedErrorMessage: "姓と名の両方を入力してください。"
    },
    {
        id: "email_address",
        item: "メールアドレス",
        question: "メールアドレス",
        titleAlign: "left",
        placeholder: "user@example.com",
        answer_method: "text",
        type: "email",
        autocomplete: "email",
        key: "email_address",
        validation: (v) => {
            const email = v.trim();
            const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*(?:\.[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*)*\.[a-zA-Z]{2,}$/;
            return emailRegex.test(email) && !/@\./.test(email) && !/\.\./.test(email);
        },
        errorMessage: "有効なメールアドレスを入力してください。"
    },
    {
        id: "phone_number",
        item: "電話番号",
        question: "電話番号",
        titleAlign: "left",
        placeholder: "09012345678",
        answer_method: "text",
        type: "tel",
        autocomplete: "tel",
        key: "phone_number",
        validation: (v) => {
            const isValidLength = /^0\d{9,10}$/.test(v);
            const isNotRepeated = !/^(.)\1+$/.test(v);
            return isValidLength && isNotRepeated;
        },
        errorMessage: "有効な電話番号を入力してください。"
    },
    {
        id: "digital_gift_choice",
        item: "希望デジタルギフト",
        question: "ご希望のデジタルギフトの種類",
        titleAlign: "left",
        answer_method: "single-choice",
        columns: 2,
        options: [
            { label: "Amazonギフトカード", value: "Amazonギフトカード" },
            { label: "PayPayマネーライト", value: "PayPayマネーライト" },
            { label: "楽天ポイント", value: "楽天ポイント" }
        ],
        key: "digital_gift_choice"
    }
];

const PRIVACY_MODAL_CONFIG = {
    dialog_label: "個人情報のお取り扱い",
    close_text: "閉じる",
    error_text: "個人情報保護方針を読み込めませんでした。以下のリンクからご確認ください。",
    fallback_link_text: "個人情報保護方針を別ページで開く"
};

const STEP_CONSENT = {
    id: "final_consent",
    item: "最終確認",
    key: "final_consent_given",
    privacy_policy_link_text: "個人情報のお取り扱い",
    privacy_policy_url: "/privacypolicy.html",
    submit_button_text: "資料請求する"
};

// ============================================================================
// 前半Thanks：資料請求完了
// ============================================================================
const STEP_INITIAL_THANKS = {
    title: "資料請求が完了しました",
    introduction: "お申込みありがとうございます。<br>ご請求いただいた資料は<br>こちらからご覧いただけます。"
};

// ============================================================================
// 面談希望日時：無料相談・希望番号・時間帯・質問
// ============================================================================
const APPOINTMENT_PREFERENCES = [
    { label: "第一希望", dateId: "first_choice_date", timeKey: "first_choice_time", otherId: "first_choice_time_other" },
    { label: "第二希望", dateId: "second_choice_date", timeKey: "second_choice_time", otherId: "second_choice_time_other" }
];

const OTHER_TIME = "上記以外の時間";

const STEP_APPOINTMENT = {
    consultation: {
        title: "コンサルタントに無料相談",
        image: "/common/images/step_consultation.gif",
        imageAlt: "コンサルタントに無料相談",
        description: "弊社コンサルタントが、お客様のご年収や資産背景を踏まえ、資料では分からない、投資効果や物件情報をご説明いたします。"
    },
    title: "ご希望の日時をお選びください",
    legend: "○：選択可能　1：第一希望　2：第二希望　―：選択不可",
    unselected: "日時を選択",
    closeDialogLabel: "閉じる",
    confirmOtherLabel: "この日時を選択する",
    missingTime: "希望時間を入力してください",
    duplicateMessage: "第一希望と第二希望は異なる日時をお選びください。",
    otherTimeLabel: "ご希望時間をご入力ください",
    tableLabel: "ご相談希望日時",
    timeLabel: "時間",
    previousWeekLabel: "前の7日間",
    nextWeekLabel: "次の7日間",
    unavailableLabel: "選択不可",
    cancelLabel: "選択済み",

    submitButtonText: "面談を申し込む",
    preferences: APPOINTMENT_PREFERENCES
};

const TIME_SLOTS = [
    { label: "10:00", value: "10：00～11：00" },
    { label: "11:00", value: "11：00～12：00" },
    { label: "12:00", value: "12：00～13：00" },
    { label: "13:00", value: "13：00～14：00" },
    { label: "14:00", value: "14：00～15：00" },
    { label: "15:00", value: "15：00～16：00" },
    { label: "16:00", value: "16：00～17：00" },
    { label: "17:00", value: "17：00～18：00" },
    { label: "18:00", value: "18：00～19：00" },
    { label: "19:00", value: "19：00～20：00" },
    { label: "20:00", value: "20：00 以降" },
    { label: "その他", value: OTHER_TIME }
];
// 第一・第二希望の共通質問定義

const additionalQuestions = APPOINTMENT_PREFERENCES.flatMap(pref => [
    {
        id: pref.dateId,
        item: "面談希望日時（" + pref.label + "）",
        answer_method: "time-table",
        keys: { date: pref.dateId, time: pref.timeKey },
        timeSlots: TIME_SLOTS
    },
    {
        id: pref.otherId,
        item: "面談希望時間（" + pref.label + "その他）",
        placeholder: "例）平日21時以降ならいつでも可",
        answer_method: "text",
        type: "text",
        key: pref.otherId,
        condition: { key: pref.timeKey, value: OTHER_TIME },
        validation: v => v.trim().length > 0,
        errorMessage: STEP_VALIDATION.otherTime
    }
]);

// ============================================================================
// 最終Thanks
// ============================================================================
const STEP_THANKS = {
    title: "ご面談希望日を承りました",
    introduction: "この度はお申し込みいただき、誠にありがとうございます。",
    flow: {
        title: "面談までの3ステップ",
        description: "お申し込みいただいた面談日程は、現時点では仮予約となっております。お電話での事前確認をもって、面談予約の確定とさせていただきます。",
        image: "/common/images/thanks_3steps.png",
        imageAlt: "1. WEBで面談予約（済） 2. 事前確認のお電話（現在） 3. オンライン面談（オフライン面談も可能）",
        callTitle: "事前確認のお電話について",
        callMessages: [
            "お電話にて「マンション投資に期待すること」「ご希望の運用方法」「ご年収やお借入れ、ご資産状況」などを確認させていただきます。",
            "事前のご準備は特にございませんので、どうぞお気軽にお話しください。",
            "※事前確認の内容により、ご面談をご案内できない場合がございます。あらかじめご了承ください。"
        ]
    },
    answers: {
        title: "お申し込み情報",
        appointmentLabelPrefix: "面談希望日"
    },
    library: {
        title: "電子書籍のご案内",
        description: "資産形成に役立つ弊社オリジナルの電子書籍をぜひご覧ください。"
    },
    contact: {
        title: "お問い合わせ先",
        phone: "0120-147-104",
        phoneIcon: "/common/images/freedial.svg",
        hours: ["受付：10：00～22：00", "（日・祝/長期休業期間を除く）"]
    },
    footer: {
        company: "J.P.RETURNS株式会社",
        address: ["東京都千代田区丸の内2-6-1 丸の内パークビルディング23階"],
        licenses: ["宅地建物取引業 国土交通大臣(1)第10826号", "賃貸住宅管理業者 国土交通大臣(02)第000889号"],
        copyright: "©J.P.RETURNS. All rights reserved."
    }
};

// ============================================================================
// ステップ構成・自動遷移
// ============================================================================
const STEP_GROUPS = {
    initial: [
        ["has_investment"],
        ["annual_income"],
        ["assets", "occupation"],
        ["age_group"],
        ["name_kanji", "email_address", "phone_number", "digital_gift_choice"]
    ],
    additional: [APPOINTMENT_PREFERENCES.flatMap(pref => [pref.dateId, pref.otherId])]
};

const STEP_AUTO_ADVANCE_FIRST = true;
