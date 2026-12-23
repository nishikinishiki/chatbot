// ============================================================================
// 共通設定
// ============================================================================
const UTM_RULES = {
    hideKeywords: ["/tob/salesforce", "/tob/google", "/tob/docusign"],

    // 進呈条件
    giftTerms: {
        default: null,
        campaigns: {}
    }
};

const STEP_VALIDATION = {
    singleChoice: "選択してください。",
    appointment: "ご希望の日時を選択してください。",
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
    enabled: false,
    link_text_prefix: "進呈条件の詳細は",
    link_text_clickable: "こちら",
    dialog_label: "進呈条件の詳細",
    error_text: "進呈条件を読み込めませんでした。以下のリンクからご確認ください。",
    fallback_link_text: "進呈条件を別ページで開く"
};

// ============================================================================
// URLパス別の質問設定
// ============================================================================
// steps: 質問IDをステップ単位で指定。省略時は STEPS_DEFAULT の構成。
// questions: 質問IDごとに質問文・選択肢・表示設定等を上書き。
const STEPS_CAMPAIGN = {
    '/tob/salesforce': {
        steps: [
            ['status'],
            ['annual_income'],
            ['age_group'],
            ['name_kanji', 'email_address', 'phone_number', 'assets']
        ],
        questions: {
            status: {
                item: "関心",
                question: "あなたの資産に対する関心に最も近いものを1つお選びください",
                answer_method: "single-choice",
                columns: 1,
                options: [
                    { label: "自身の信用力を活かした\n資産運用・税対策を検討したい" },
                    { label: "節税の仕組みが\n分からないので学びたい" },
                    { label: "金利上昇時代での\n不動産投資の有効性を知りたい" },
                    { label: "不動産投資を\n検討中/行っている" }
                ]
            }
        }
    },
    '/tob/google': {
        steps: [
            ['status'],
            ['annual_income'],
            ['age_group'],
            ['name_kanji', 'email_address', 'phone_number', 'assets']
        ],
        questions: {
            status: {
                item: "関心",
                question: "あなたの資産に対する関心に最も近いものを1つお選びください",
                answer_method: "single-choice",
                columns: 1,
                options: [
                    { label: "自身の信用力を活かした\n資産運用・税対策を検討したい" },
                    { label: "節税の仕組みが\n分からないので学びたい" },
                    { label: "金利上昇時代での\n不動産投資の有効性を知りたい" },
                    { label: "不動産投資を\n検討中/行っている" }
                ]
            }
        }
    },
    '/tob/docusign': {
        steps: [
            ['status'],
            ['annual_income'],
            ['age_group'],
            ['name_kanji', 'email_address', 'phone_number', 'assets']
        ],
        questions: {
            status: {
                item: "関心",
                question: "あなたの資産に対する関心に最も近いものを1つお選びください",
                answer_method: "single-choice",
                columns: 1,
                options: [
                    { label: "自身の信用力を活かした\n資産運用・税対策を検討したい" },
                    { label: "節税の仕組みが\n分からないので学びたい" },
                    { label: "金利上昇時代での\n不動産投資の有効性を知りたい" },
                    { label: "不動産投資を\n検討中/行っている" }
                ]
            }
        }
    }
};

const STEPS_DEFAULT = [
    // STEP1：投資経験
    [
        {
            id: "has_investment", item: "現在の投資状況", question: "現在、投資は行っていますか？",
            answer_method: "single-choice", columns: 2, choiceStyle: "card",
            options: [
                { label: "まだ投資を\nしていない", value: "まだ投資をしていない", iconImage: "/common/images/investment_beginner.svg" },
                { label: "もうすでに\n投資をしている", value: "もうすでに投資をしている", iconImage: "/common/images/investment_experienced.svg" }
            ]
        }
    ],
    // STEP2：年収
    [
        {
            id: "annual_income", item: "年収", question: "現在のご年収は？",
            answer_method: "single-choice", columns: 2,
            options: [
                { label: "500万円～", value: "500～599万", hideFor: "hideKeywords" },
                { label: "600万円～", value: "600～699万", hideFor: "hideKeywords" },
                { label: "700万円～", value: "700～799万" },
                { label: "800万円～", value: "800～899万" },
                { label: "900万円～", value: "900～999万" },
                { label: "1000万円～", value: "1000～1099万" },
                { label: "1500万円～", value: "1500～1999万" },
                { label: "2000万円～", value: "2000～2499万" },
                { label: "3000万円～", value: "3000～3999万" },
                { label: "5000万円～", value: "5000万～1億未満" }
            ]
        }
    ],
    // STEP3：年齢
    [
        {
            id: "age_group", item: "年齢", question: "ご年齢は？",
            answer_method: "single-choice", columns: 2,
            options: [
                { label: "22～24歳", value: "20～24歳" },
                { label: "25～29歳" },
                { label: "30～34歳" },
                { label: "35～39歳" },
                { label: "40～44歳" },
                { label: "45～49歳" },
                { label: "50～54歳" },
                { label: "55～59歳" },
                { label: "60歳～", value: "60～64歳" }
            ]
        }
    ],
    // STEP4：個人情報・保有金融資産
    [
        {
            id: "name_kanji", item: "お名前", question: "お名前",
            answer_method: "text-pair", titleAlign: "left", columns: 2, 
            inputs: [
                { label: "姓", key: "last_name", placeholder: "山田", type: "text", autocomplete: "family-name" },
                { label: "名", key: "first_name", placeholder: "太郎", type: "text", autocomplete: "given-name" }
            ],
            errorMessage: "姓と名の両方を入力してください。"
        },
        {
            id: "email_address", item: "メールアドレス", question: "メールアドレス",
            answer_method: "text", titleAlign: "left",
            placeholder: "user@example.com", type: "email", autocomplete: "email",
            validation: (v) => {
                const email = v.trim();
                const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*(?:\.[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*)*\.[a-zA-Z]{2,}$/;
                return emailRegex.test(email) && !/@\./.test(email) && !/\.\./.test(email);
            },
            errorMessage: "有効なメールアドレスを入力してください。"
        },
        {
            id: "phone_number", item: "電話番号", question: "電話番号",
            answer_method: "text", titleAlign: "left",
            placeholder: "09012345678", type: "tel", autocomplete: "tel",
            validation: (v) => {
                const isValidLength = /^0\d{9,10}$/.test(v);
                const isNotRepeated = !/^(.)\1+$/.test(v);
                return isValidLength && isNotRepeated;
            },
            errorMessage: "有効な電話番号を入力してください。"
        },
        {
            id: "assets", item: "保有金融資産", question: "ご保有金融資産",
            answer_method: "single-choice", titleAlign: "left", columns: 2,
            options: [
                { label: "～99万円", value: "0～99万" },
                { label: "100万円～", value: "100～499万" },
                { label: "500万円〜", value: "500〜999万" },
                { label: "1000万円〜", value: "1000〜2999万" },
                { label: "3000万円〜", value: "3000〜4999万" },
                { label: "5000万円〜", value: "5000〜9999万" },
                { label: "1億円〜", value: "10000万〜" }
            ]
        }
    ]
];

const TOB_FORM_PATH = window.location.pathname
    .replace(/\/index\.html$/i, '')
    .replace(/\/+$/, '') || '/';

function resolveTobSteps(path) {
    const campaign = STEPS_CAMPAIGN[path] || {};
    const questions = new Map(STEPS_DEFAULT.flat().map(q => [q.id, q]));
    Object.entries(campaign.questions || {}).forEach(([id, override]) => {
        questions.set(id, { ...questions.get(id), ...override, id });
    });
    const layout = campaign.steps || STEPS_DEFAULT.map(step => step.map(q => q.id));
    const used = new Set();
    return layout.filter(step => step.length).map(step => step.map(id => {
        if (!questions.has(id)) throw new Error('未定義の質問ID: ' + id);
        if (used.has(id)) throw new Error('重複した質問ID: ' + id);
        used.add(id);
        return questions.get(id);
    }));
}

const STEPS = resolveTobSteps(TOB_FORM_PATH);

const PRIVACY_MODAL_CONFIG = {
    dialog_label: "個人情報のお取り扱い",
    error_text: "個人情報保護方針を読み込めませんでした。以下のリンクからご確認ください。",
    fallback_link_text: "個人情報保護方針を別ページで開く"
};

const STEP_CONSENT = {
    id: "final_consent", item: "最終確認",
    key: "final_consent_given",
    privacy_policy_link_text: "個人情報のお取り扱い",
    privacy_policy_url: "/privacypolicy.html",
    submit_button_text: "キャンペーンに申し込む"
};

// ============================================================================
// 前半Thanks：資料請求完了
// ============================================================================
const STEP_INITIAL_THANKS = {
    title: "お申し込みが完了しました",
    introduction: "お申し込みいただきありがとうございます。<br>以下のリンクから資産形成に関する電子書籍を無料でご覧いただけます。"
};

// ============================================================================
// 面談希望日時：無料相談・希望番号・時間帯・質問
// ============================================================================
const STEP_APPOINTMENT = {
    consultation: {
        title: "コンサルタントとの無料面談",
        image: "/common/images/step_consultation.gif",
        description: "弊社コンサルタントが、お客様のご年収や資産背景を踏まえ、資料では分からない、投資効果や物件情報をご説明いたします。"
    },
    title: "ご希望の日時をお選びください",
    preferences: [
        { label: "第一希望日時", key: "first_choice" },
        { label: "第二希望日時", key: "second_choice" }
    ],
    timeSlots: [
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
        { label: "20:00", value: "20：00 以降" }
    ],
    other: {
        label: "その他",
        value: "上記以外の時間",
        title: "ご希望のお時間をご入力ください",
        placeholder: "例）平日21時以降ならいつでも可",
        confirm: "入力を完了する"
    },
    legend: "○：選択可能　1：第一希望　2：第二希望　―：選択不可",
    unselected: "日時を選択",
    selectButtonText: "カレンダーから日時を選択",
    changeButtonText: "変更",
    missingTime: "希望時間を入力してください",
    duplicateMessage: "第一希望と第二希望は異なる日時をお選びください。",
    submitButtonText: "面談を申し込む"
};

// ============================================================================
// 最終Thanks
// ============================================================================
const STEP_THANKS_DEFAULT = {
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
        rows: [
            ["name_kanji"],
            ["phone_number", "email_address"],
            ["age_group", "annual_income"],
            ["has_investment", "assets"]
        ],
        appointmentLabelPrefix: "面談"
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
        address: "東京都千代田区丸の内2-6-1 丸の内パークビルディング23階",
        licenses: ["宅地建物取引業 国土交通大臣(1)第10826号", "賃貸住宅管理業者 国土交通大臣(02)第000889号"],
        copyright: "©J.P.RETURNS. All rights reserved."
    }
};

// ============================================================================
// ステップ構成・自動遷移
// ============================================================================
// 出し分けで除外された質問は最終Thanksにも出さず、追加質問は末尾に表示。
const tobActiveQuestionIds = STEPS.flat().map(q => q.id);
const tobActiveQuestionSet = new Set(tobActiveQuestionIds);
const tobThanksRows = STEP_THANKS_DEFAULT.answers.rows
    .map(row => row.filter(id => tobActiveQuestionSet.has(id)))
    .filter(row => row.length);
const tobThanksIncluded = new Set(tobThanksRows.flat());
const STEP_THANKS = {
    ...STEP_THANKS_DEFAULT,
    answers: {
        ...STEP_THANKS_DEFAULT.answers,
        rows: [
            ...tobThanksRows,
            ...tobActiveQuestionIds.filter(id => !tobThanksIncluded.has(id)).map(id => [id])
        ]
    }
};

const STEP_AUTO_ADVANCE_FIRST = true;
