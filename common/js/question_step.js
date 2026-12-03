// ステップ構成・質問表示設定
const STEP_GROUPS = {
    initial: [
        ['has_investment'],
        ['annual_income'],
        ['assets', 'occupation'],
        ['age_group'],
        ['name_kanji', 'email_address', 'phone_number', 'digital_gift_choice']
    ],
    additional: [
        ['first_choice_date', 'first_choice_time_other', 'second_choice_date', 'second_choice_time_other']
    ]
};

// 最初の単一選択ステップは選択すると自動で次へ進む。
const STEP_AUTO_ADVANCE_FIRST = true;

// 後半フロー
const STEP_APPOINTMENT = {
    title: "ご相談希望日時をお選びください",
    instruction: "表から希望日時を2つ選択してください。選択済みの日時をもう一度押すと解除できます。",
    legend: "○：選択可能　1：第1希望　2：第2希望　―：選択不可",
    summaryTitle: "選択した希望日時",
    unselected: "未選択",
    missingTime: "希望時間を入力してください",
    limitMessage: "希望日時は2つまでです。変更する場合は選択済みの日時を解除してください。",
    duplicateMessage: "第1希望と第2希望は異なる日時をお選びください。",
    otherTimeLabel: "のご希望時間",
    tableLabel: "ご相談希望日時",
    timeLabel: "時間",
    previousWeekLabel: "前の7日間",
    nextWeekLabel: "次の7日間",
    unavailableLabel: "選択不可",
    cancelLabel: "選択済み・押すと解除",

    submitButtonText: "面談を申し込む",
    preferences: [
        { dateId: 'first_choice_date', otherId: 'first_choice_time_other', label: '第1希望' },
        { dateId: 'second_choice_date', otherId: 'second_choice_time_other', label: '第2希望' }
    ]
};

// 初回の最終ステップに表示する同意・送信設定
const STEP_CONSENT = {
    id: 'final_consent',
    item: "最終確認",
    key: "final_consent_given",
    privacy_policy_link_text: "個人情報のお取り扱い",
    privacy_policy_url: "/privacypolicy.html",
    submit_button_text: "資料請求する"
};

// --- UTM条件定義 ---
const UTM_RULES = {
  //共通
  hideKeywords: [
    'ALA_gift_',
    'BKR_gift_',
    'GMO_gift_',
    'CRS_gift_',
    'fbtrg_',
    'google',
    'yahoo'
  ],
  //60歳
  hideAgeKeywords_60: [
    'ALA_gift_',
    'BKR_gift_',
    'GMO_gift_',
    'CRS_gift_',
    'fbtrg_anax',
    'google',
    'yahoo'
  ]
};

// --- システムメッセージ定義 ---
const SYSTEM_MESSAGES = {
  // 前半フロー完了メッセージ
  initial_complete: [
    { text: "送信が完了しました", isHeading: true },
    { text: "不動産投資をはじめとした資産形成の情報や弊社物件の特徴、オーナー様の声を分かりやすくまとめた、オリジナルの電子書籍を閲覧いただけます。", isHtml: true },
    { text: "電子書籍を閲覧する", isHtml: false, isEbookBtn: true }
  ],
  // エラーメッセージ
  error: [
    { text: "エラーが発生し、データを送信できませんでした。お手数ですが、時間をおいて再度お試しください。", isHtml: false, isError: true }
  ]
};

// Thanksページの文言・表示設定
const STEP_THANKS = {
    title: "お申し込みを承りました",
    introduction: "この度はお申し込みいただき、<br>誠にありがとうございます。",
    flow: {
        title: "面談までの3ステップ",
        description: "お申し込みいただいた面談日程は、現時点では仮予約となっております。お電話での事前確認をもって、面談予約の確定とさせていただきます。",
        image: "/common/images/thanks_3steps.png",
        imageAlt: "1. WEBで面談予約（済） 2. 事前確認のお電話（現在） 3. オンライン面談（オフライン面談も可能）",
        callTitle: "事前確認のお電話について",
        callMessages: [
            "お電話にて「マンション投資に期待すること」「ご希望の運用方法」「ご年収やお借入れ、ご資産状況」などを確認させていただきます。事前のご準備は特にございませんので、どうぞお気軽にお話しください。",
            "※事前確認の内容により、ご面談をご案内できない場合がございます。あらかじめご了承ください"
        ]
    },
    answers: {
        title: "お申し込み内容",
        appointmentTitle: "ご相談希望日時",
        detailsTitle: "ご入力内容"
    },
    library: {
        title: "電子書籍のご案内",
        description: "資産形成に役立つ弊社オリジナルの電子書籍をぜひご覧ください。",
        buttonText: "電子書籍を閲覧する",
        url: "https://library.jpreturns.com/"
    },
    contact: {
        title: "お問い合わせ先",
        phone: "0120-147-104",
        hours: "営業時間 10:00～22:00（お盆・年末年始除く）"
    }
};

// 進呈条件本文は config.js で指定するHTMLを参照する。
const GIFT_TERMS_CONFIG = {
    link_text_prefix: "※進呈条件の詳細は",
    link_text_clickable: "こちら",
    dialog_label: "進呈条件の詳細",
    close_text: "閉じる",
    loading_text: "進呈条件を読み込み中です…",
    error_text: "進呈条件を読み込めませんでした。以下のリンクからご確認ください。",
    fallback_link_text: "進呈条件を別ページで開く"
};

const PRIVACY_MODAL_CONFIG = {
    dialog_label: "個人情報のお取り扱い",
    close_text: "閉じる",
    loading_text: "個人情報保護方針を読み込み中です…",
    error_text: "個人情報保護方針を読み込めませんでした。以下のリンクからご確認ください。",
    fallback_link_text: "個人情報保護方針を別ページで開く"
};

const initialQuestions = [
  {
    id: 'has_investment', item: "現在の投資状況", question: "現在、投資は行っていますか？", answer_method: "single-choice",
    columns: 2, choiceStyle: "card",
    options: [
      { label: "まだ投資をしていない", value: "まだ投資をしていない", icon: "<svg viewBox=\"0 0 32 32\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M16 7C12 3 5 2 5 8v12c0 4 6 7 11 10V7Z\" fill=\"#f4d638\"/><path d=\"M16 7c4-4 11-5 11 1v12c0 4-6 7-11 10V7Z\" fill=\"#38a65a\"/><path d=\"M16 7C12 3 5 2 5 8v12c0 4 6 7 11 10 5-3 11-6 11-10V8c0-6-7-5-11-1Z\" stroke=\"#435249\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/><path d=\"M16 7v22\" stroke=\"#435249\" stroke-width=\"1.2\"/></svg>" },
      { label: "既に投資を始めている", value: "既に投資を始めている", icon: "<svg viewBox=\"0 0 32 32\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" xmlns=\"http://www.w3.org/2000/svg\"><circle cx=\"20\" cy=\"9\" r=\"6.5\"/><path d=\"m17.5 6 2.5 3 2.5-3M20 9v3.5m-2.5-2.5h5m-5 1.8h5\"/><path d=\"M3 19h4v10H3zM7 20l5-4h5.4a2.4 2.4 0 0 1 0 4.8H14m3.4 0 7-3.7a2.5 2.5 0 0 1 3 4l-8.8 6.2a4.5 4.5 0 0 1-2.6.8H7\"/></svg>" }
    ],
    key: "has_investment", validation: (v) => !!v, errorMessage: "選択してください。"
  },
  {
    id: 'annual_income', item: "年収", question: "ご年収は？", answer_method: "single-choice",
    options: [
      {
        label: "500万円未満", value: "0～399万",
        isVisible: (utmParams) => {
          const source = utmParams?.utm_source || '';
          return !UTM_RULES.hideKeywords.some(keyword => source.includes(keyword));
        }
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
    key: "annual_income", validation: (v) => !!v, errorMessage: "選択してください。"
  },
  {
    id: 'assets', item: "保有金融資産", question: "ご保有金融資産は？", answer_method: "single-choice",
    columns: 2,
    options: [
      { label: "100万円未満", value: "0～99万" },
      { label: "100万円～", value: "100～499万" },
      { label: "500万円〜", value: "500〜999万" },
      { label: "1000万円〜", value: "1000〜2999万" },
      { label: "3000万円〜", value: "3000〜4999万" },
      { label: "5000万円〜", value: "5000〜9999万" }
    ],
    key: "assets", validation: (v) => !!v, errorMessage: "選択してください。"
  },
  {
    id: 'occupation', item: "職業", question: "ご職業は？", answer_method: "single-choice",
    options: [
      { label: "会社員 (日経上場)", value: "会社員（日経上場）" },
      { label: "会社員 (外資上場)", value: "会社員（外資上場）" },
      { label: "会社員 (その他)", value: "会社員（その他）" },
      { label: "公務員", value: "公務員" },
      { label: "経営者、役員", value: "経営者" },
      { label: "医師", value: "医師" },
      { label: "士業 (弁護士、税理士等)", value: "士業（弁護士、税理士等）" },
      {
        label: "その他", value: "その他",
        isVisible: (utmParams) => {
          const source = utmParams?.utm_source || '';
          return !UTM_RULES.hideKeywords.some(keyword => source.includes(keyword));
        }
      }
    ],
    key: "occupation", validation: (v) => !!v, errorMessage: "選択してください。"
  },
  {
    id: 'age_group', item: "年齢", question: "ご年齢は？", answer_method: "single-choice",
    options: [
      {
        label: "20歳未満", value: "20歳未満",
        isVisible: (utmParams) => {
          const source = utmParams?.utm_source || '';
          return !UTM_RULES.hideKeywords.some(keyword => source.includes(keyword));
        }
      },
      {
        label: "20～24歳", value: "20～24歳",
        isVisible: (utmParams) => {
          const source = utmParams?.utm_source || '';
          return !UTM_RULES.hideKeywords.some(keyword => source.includes(keyword));
        }
      },
      { label: "25～29歳", value: "25～29歳" },
      { label: "30～34歳", value: "30～34歳" },
      { label: "35～39歳", value: "35～39歳" },
      { label: "40～44歳", value: "40～44歳" },
      { label: "45～49歳", value: "45～49歳" },
      { label: "50～54歳", value: "50～54歳" },
      { label: "55～59歳", value: "55～59歳" },
      {
        label: "60歳～", value: "60～64歳",
        isVisible: (utmParams) => {
          const source = utmParams?.utm_source || '';
          return !UTM_RULES.hideAgeKeywords_60.some(keyword => source.includes(keyword));
        }
      }
    ],
    key: "age_group", validation: (v) => !!v, errorMessage: "選択してください。"
  },
  {
    id: 'name_kanji', item: "お名前", answer_method: "text-pair",
    question: "お名前",
    showInputLabels: false,
    inputs: [
      { label: "姓", key: "last_name", placeholder: "山田", type: "text", autocomplete: "family-name" },
      { label: "名", key: "first_name", placeholder: "太郎", type: "text", autocomplete: "given-name" }
    ],
    combinedValidation: (v1, v2) => (v1 && v1.trim().length > 0) && (v2 && v2.trim().length > 0),
    combinedErrorMessage: "姓と名の両方を入力してください。",
    key_group: "name_details"
  },
  {
    id: 'email_address',
    item: "メールアドレス",
    question: "メールアドレス",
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
    id: 'phone_number',
    item: "電話番号",
    question: "電話番号",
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
    errorMessage: "有効な電話番号をハイフンなし半角数字で入力してください。"
  },
  {
    id: 'digital_gift_choice',
    item: "希望デジタルギフト",
    question: "ご希望のデジタルギフトの種類",
    answer_method: "single-choice",
    columns: 2,
    options: [
      { label: "Amazonギフトカード", value: "Amazonギフトカード" },
      { label: "PayPayマネーライト", value: "PayPayマネーライト" },
      { label: "楽天ポイント", value: "楽天ポイント" }
    ],
    key: "digital_gift_choice",
    validation: (v) => !!v,
    errorMessage: "選択してください。"
  }
];

const TIME_SLOTS = [
  { label: "10:00~", value: "10：00～11：00" },
  { label: "11:00~", value: "11：00～12：00" },
  { label: "12:00~", value: "12：00～13：00" },
  { label: "13:00~", value: "13：00～14：00" },
  { label: "14:00~", value: "14：00～15：00" },
  { label: "15:00~", value: "15：00～16：00" },
  { label: "16:00~", value: "16：00～17：00" },
  { label: "17:00~", value: "17：00～18：00" },
  { label: "18:00~", value: "18：00～19：00" },
  { label: "19:00~", value: "19：00～20：00" },
  { label: "20:00~", value: "20：00 以降" },
  { label: "その他", value: "その他の時間" }
];
const additionalQuestions = [
  {
    id: 'first_choice_date',
    item: "面談希望日時（第一希望）",
    summaryLabel: "日時 第1希望",
    
    pre_message: "面談を受けていただくと、進呈条件を満たした方はえらべるデジタルギフトプレゼントの対象となります！",
    question: "【第1希望】<br>ご相談希望日時をお選びください。",
    isHtmlQuestion: true,
    answer_method: "time-table",
    keys: { date: 'first_choice_date', time: 'first_choice_time' },
    timeSlots: TIME_SLOTS,
    validation: (v) => !!v,
    errorMessage: "ご希望の日時を選択してください。"
  },
  {
    id: 'first_choice_time_other',
    item: "面談希望時間（第一希望その他）",
    summaryLabel: "その他時間",
    question: "【第1希望】<br>ご相談希望時間を入力ください。",
    placeholder: "例）平日21時以降ならいつでも可", 
    isHtmlQuestion: true,
    answer_method: "text",
    type: "text",
    key: "first_choice_time_other",
    condition: { key: "first_choice_time", value: "その他の時間" },
    validation: (v) => v && v.trim().length > 0,
    errorMessage: "希望時間を入力してください。"
  },
  {
    id: 'second_choice_date',
    item: "面談希望日時（第二希望）",
    summaryLabel: "日時 第2希望",
    question: "【第2希望】<br>ご相談希望日時をお選びください。",
    isHtmlQuestion: true,
    answer_method: "time-table",
    keys: { date: 'second_choice_date', time: 'second_choice_time' },
    timeSlots: TIME_SLOTS,
    validation: (v) => !!v,
    errorMessage: "ご希望の日時を選択してください。"
  },
  {
    id: 'second_choice_time_other',
    item: "面談希望時間（第二希望その他）",
    summaryLabel: "その他時間",
    question: "【第2希望】<br>ご相談希望時間を入力ください。",
    placeholder: "例）平日21時以降ならいつでも可", 
    isHtmlQuestion: true,
    answer_method: "text",
    type: "text",
    key: "second_choice_time_other",
    condition: { key: "second_choice_time", value: "その他の時間" },
    validation: (v) => v && v.trim().length > 0,
    errorMessage: "希望時間を入力してください。"
  }
];
