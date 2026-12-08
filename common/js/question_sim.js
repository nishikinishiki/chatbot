// 診断フォーム専用設定。既存のconfig.js / question_step.jsは読み込まない。
// 専用GASのURLを設定するまでデモ動作。実データを既存フォームのGASに送らない。
const SIM_CONFIG = {
    gasUrl: "",
    gtmId: "",
    model: {
        version: "sample-2026-v1",
        repaymentRatio: 0.30, // 年収に対する年間返済額の仮定（審査基準ではない）
        annualInterest: 0.025,
        maxYears: 35,
        finalAge: 80,
        taxLossYen: 500000, // 損益通算可能と仮定する年間不動産所得の赤字
        socialInsuranceRatio: 0.12, // 概算
        residentBasicDeduction: 430000,
        residentRate: 0.10
    }
};

const SIM_COPY = {
    banner: {
        image: "", // 実画像に差し替える場合はURLを指定
        eyebrow: "あなたの信用力を見える化",
        title: "休眠信用資産・節税シミュレーション",
        subtitle: "年収やライフステージから、不動産投資に活用できる信用力と税負担の変化を試算。",
        compact: "休眠信用資産・節税診断"
    },
    disclaimer: {
        title: "免責事項",
        text: "本シミュレーションは入力情報と仮定に基づく参考試算です。融資の可否・借入可能額・節税効果・投資成果を保証するものではありません。物件・収支例は架空の参考例であり、実際の販売物件ではありません。空室、賃料変動、金利上昇、修繕等により収支が悪化する可能性があります。"
    },
    next: "次へ",
    back: "戻る",
    calculate: "診断結果を見る",
    required: "必須",
    optional: "任意",
    invalid: "入力内容をご確認ください。",
    noDebt: "借入なし",
    approximateDebt: "おおよその金額で構いません。",
    sending: "送信中です…",
    sendError: "送信結果を確認できませんでした。通信状況をご確認のうえ、再度お試しください。",
    result: {
        eyebrow: "SIMULATION RESULT",
        title: "あなたの診断結果",
        description: "入力条件に基づく参考試算です。信用力は現金や保有資産ではなく、新たに借入できる金額の目安です。",
        creditTitle: "休眠信用資産（追加借入枠の試算）",
        taxTitle: "年間の節税可能額（仮定による試算）",
        creditDescription: "既存ローンの返済負担を差し引いた返済余力から、元利均等返済で借入元本を逆算。",
        taxDescription: "不動産所得に損益通算できる赤字が生じ、給与所得等と相殺できた場合に、年間の所得税・住民税がどの程度減るかを試算します。",
        creditChartTitle: "月々の返済余力",
        creditShare: "返済余力の割合",
        creditShareUnavailable: "算出対象外",
        creditOther: "既存返済・期間制約等",
        creditChartLimit: "返済負担率から算出した月額上限",
        creditChartNote: "年収と仮定の返済負担率から算出した月額上限に対する追加返済余力の割合です。融資の承認率ではありません。",
        taxChartTitle: "年間の税負担を比較",
        taxChartNote: "不動産所得の税務上の赤字{loss}を給与所得等から差し引けると仮定した比較です。現金収支の赤字とは異なります。",
        taxReductionRate: "年間税負担の減少率",
        taxChartSaving: "年間税負担の減少額",
        taxIncome: "所得税等",
        taxResident: "住民税所得割",
        taxMonthlySaving: "月平均の税負担減少額",
        balanceTitle: "借入残高の推移（参考試算）",
        balanceNote: "試算した追加借入枠を全額借り入れ、固定金利・元利均等返済・繰上返済なしと仮定した残高の推移です。実際の借入・返済計画ではありません。",
        balanceStart: "借入時",
        balanceMiddle: "返済期間の中間（{year}年後）",
        balanceEnd: "完済時",
        balancePayment: "月々の想定返済額",
        balanceInterest: "総支払利息（概算）",
        balanceEmpty: "追加借入枠がないため残高推移は表示されません。",
        yearsLater: "{year}年後",
        repayment: "月々の追加返済余力",
        existing: "既存ローンの月々の返済額",
        period: "想定借入期間",
        taxBefore: "投資なし（比較基準）",
        taxAfter: "投資あり（赤字を通算した場合）",
        detailTitle: "試算条件と注意事項",
        profile: "今回の入力内容",
        incomeBasis: "所得区分の仮定",
        salaryBasis: "給与所得",
        businessBasis: "事業所得（経費控除後）",
        creditShort: "追加借入枠",
        taxShort: "節税試算",
        assumptionCredit: "追加借入枠：返済負担率{ratio}%、年利{interest}%、最長{years}年、完済年齢{age}歳を仮定。既存借入は月々の返済額で反映し、物件収入・自己資金・金融機関固有の審査基準は未反映。",
        assumptionTax: "節税額：2026年分の所得税の概算（給与所得控除、基礎控除、累進税率、復興特別所得税）と住民税所得割の概算。社会保険料等は年収の{insurance}%と仮定。扶養・住宅ローン控除・他の所得や税額控除などは未反映。住民税の均等割・調整控除等は除外。",
        assumptionLoss: "損益通算できる赤字が生じることを仮定した比較です。土地取得の借入利息等、通算対象外の損失は含みません。節税額は投資利益ではなく、赤字を仮定した税額差です。",
        assumptionProfile: "職業により給与所得または事業所得を仮定しています。その他は給与所得と仮定。賞与の内訳・貯金額・退職金額・投資額・勤務先・勤続年数は個別診断の参考情報であり、今回の数値への加算・補正は行っていません。",
        taxSource: "国税庁：不動産所得の損益通算",
        taxSourceUrl: "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1391.htm",
        ctaTitle: "ご自身の条件で、さらに詳しく知りたい方へ",
        ctaDescription: "実際の融資条件・物件ごとの収支・税務上の取扱いについて、コンサルタントとの面談をご希望の方は日時をお選びください。",
        cta: "無料相談の希望日時を選ぶ",
        notice: "診断結果は融資審査・借入可能額・節税効果を保証するものではありません。実際の融資は金融機関の審査によります。不動産所得が黒字となる場合や損益通算できない場合、税負担は減少しないことがあります。投資の収支・リスクも別途確認が必要です。"
    },
    contact: {
        stepTitle: "お客様情報",
        title: "診断結果をご覧いただけます",
        description: "お客様情報をご入力いただくと、入力条件に基づく診断結果を確認できます。",
        previewLabel: "診断結果の表示イメージ",
        previewTitle: "あなたの診断結果",
        previewDescription: "追加借入枠・節税可能額・借入残高の推移など",
        previewUnlock: "お客様情報を入力して結果を見る",
        privacyText: "個人情報のお取り扱い",
        privacyUrl: "/privacypolicy.html",
        consent: "をご確認のうえ、診断結果の表示および当社からの不動産投資に関するご案内のためにお客様情報を送信することに同意してお進みください。"
    },
    appointment: {
        title: "無料相談のご希望日時",
        description: "コンサルタントとの面談希望日時をご入力ください。",
        profileTitle: "より詳しいご状況（任意）",
        profileDescription: "ご状況に合わせたシミュレーションに役立ちます。分からない項目は空欄で構いません。",
        ownedTitle: "持ち家について",
        rentedTitle: "賃貸住宅について"
    },
    thanks: {
        title: "面談希望日時を承りました",
        description: "面談日時は仮予約です。担当者からのご連絡をもって確定となります。",
        demoTitle: "入力が完了しました",
        demoDescription: "ご入力ありがとうございました。",
        details: "ご希望の面談日時"
    },
    footer: { company: "J.P.RETURNS株式会社", copyright: "©J.P.RETURNS. All rights reserved." }
};

// 物件・収支例。実物件に差し替える際は名称・写真・数値・説明を一緒に更新する。
// 金額は円、面積は㎡、期間は年。現在は全件架空の参考例。
const SIM_PROPERTY_COPY = {
    eyebrow: "PROPERTY & CASH FLOW",
    title: "物件情報と収支シミュレーション",
    description: "不動産投資を始めた場合の物件・毎月の収支イメージをご確認いただけます。",
    sample: "※架空の物件・条件による参考例です。販売実績や販売中の物件、個別の融資提案ではありません。",
    exterior: "外観写真",
    entrance: "エントランス写真",
    interior: "室内写真",
    floorPlan: "間取り図",
    area: "専有面積",
    built: "築年月",
    layout: "間取り",
    point: "POINT",
    cashFlow: "収支イメージを見る",
    cashTitle: "運用中とローン完済後の収支例",
    initial: "初期費用・頭金",
    rent: "想定月額賃料",
    yield: "表面利回り",
    monthly: "運用中の月間収支",
    after: "ローン完済後の月間収支",
    loan: "借入金額",
    repayment: "月々のローン返済額",
    expenses: "月々の運営費等",
    vacancy: "空室等による賃料減少の仮定",
    period: "融資期間",
    interest: "想定金利",
    conditions: "試算条件",
    tax: "税引前・概算",
    note: "元利均等返済・金利一定で試算。運営費等は管理費・修繕積立金・賃貸管理費・固定資産税等の概算、空室等の影響は想定賃料から控除。大規模修繕、突発的支出、取得・売却時の税務等は別途考慮が必要です。完済後も同じ賃料・費用を仮定しており、将来の収支や物件価値を保証しません。",
    perMonth: " / 月",
    years: "年"
};

const SIM_PROPERTIES = [
    {
        id: "sample_1", name: "都心アクセス型マンション（参考例）",
        address: "東京都内（想定）", access: "最寄り駅 徒歩5分（想定）",
        area: 25.4, built: "2015年3月", layout: "1K",
        images: { exterior: "", entrance: "", interior: "", floorPlan: "" },
        point: "駅からの距離や都心へのアクセスを重視した単身者向けの想定例。賃貸需要や空室期間、管理状況などの確認が重要です。",
        priceYen: 28000000, rentYen: 105000, expensesYen: 22000,
        downPaymentYen: 1000000, initialCostsYen: 1000000,
        vacancyRate: 0.05, interest: 0.025, years: 35
    },
    {
        id: "sample_2", name: "住宅エリア型マンション（参考例）",
        address: "東京都内（想定）", access: "最寄り駅 徒歩8分（想定）",
        area: 22.8, built: "2010年9月", layout: "1K",
        images: { exterior: "", entrance: "", interior: "", floorPlan: "" },
        point: "購入金額を抑えた単身者向けの想定例。周辺の賃料相場や修繕計画を確認し、長期的な収支を検討することが重要です。",
        priceYen: 22000000, rentYen: 88000, expensesYen: 18000,
        downPaymentYen: 1000000, initialCostsYen: 800000,
        vacancyRate: 0.05, interest: 0.025, years: 35
    }
];

const SIM_EXPECTATIONS = {
    id: "investment_expectations", label: "不動産投資に期待すること", type: "multi", optional: true,
    hint: "複数選択可",
    options: ["年金対策", "家賃収入", "売却益", "節税", "保険効果", "リスク分散", "インフレ対策"]
};

const SIM_STEPS = [
    { title: "年収", layout: "numeric", questions: [
        { id: "annual_income", label: "現在のご年収をご入力ください", type: "number", unit: "万円", min: 0, max: 100000, placeholder: "1000", hint: "給与・役員報酬は賞与を含む税込年収、自営業の方は必要経費控除後の年間所得を入力してください。" },
        { id: "annual_bonus", label: "うち、年間ボーナス額", type: "number", unit: "万円", min: 0, max: 100000, maxFrom: "annual_income", maxMessage: "年間ボーナス額は年収以下で入力してください。", placeholder: "200", optional: true, hint: "年収に含まれる税込賞与の年間合計額。賞与がない場合は0、分からない場合は空欄で構いません。" }
    ] },
    { title: "年齢", layout: "numeric", questions: [
        { id: "age", label: "現在のご年齢をご入力ください", type: "number", unit: "歳", min: 18, max: 100, placeholder: "40", integer: true }
    ] },
    { title: "借入状況", questions: [
        { id: "housing_loan_monthly", label: "住宅ローンの月々の返済額", type: "number", unit: "万円 / 月", min: 0, max: 10000, zeroOption: true, placeholder: "10" },
        { id: "car_loan_monthly", label: "自動車ローンの月々の返済額", type: "number", unit: "万円 / 月", min: 0, max: 10000, zeroOption: true, placeholder: "3" },
        { id: "other_loan_monthly", label: "その他の借入の月々の返済額", type: "number", unit: "万円 / 月", min: 0, max: 10000, zeroOption: true, placeholder: "5", hint: "カードローン・教育ローンなど。" }
    ] },
    { title: "職業", questions: [
        { id: "occupation", label: "現在のご職業をご入力ください", type: "choice", options: [
            "会社員（上場企業）", "会社員（その他）", "公務員", "経営者・役員", "医師", "士業（弁護士、税理士等）", "その他"
        ] }
    ] },
    { title: "追加情報", description: "より精度の高い個別診断に役立つ情報です。分からない項目は空欄のまま進めます。", questions: [
        { id: "savings", label: "現在の貯金額", type: "number", unit: "万円", min: 0, max: 100000, placeholder: "500", optional: true },
        { id: "retirement_allowance", label: "退職金の見込額", type: "number", unit: "万円", min: 0, max: 100000, placeholder: "1500", optional: true },
        { id: "investment_amount", label: "現在の投資額", type: "number", unit: "万円", min: 0, max: 100000, placeholder: "300", optional: true },
        { id: "employer", label: "勤務先", type: "text", placeholder: "株式会社〇〇", optional: true, maxLength: 120 },
        { id: "years_employed", label: "勤続年数", type: "number", unit: "年", min: 0, max: 80, placeholder: "10", optional: true },
        SIM_EXPECTATIONS
    ] }
];

const SIM_CONTACT = [
    { id: "name_kanji", label: "お名前", type: "pair", inputs: [
        { id: "last_name", label: "姓", placeholder: "山田", autocomplete: "family-name" },
        { id: "first_name", label: "名", placeholder: "太郎", autocomplete: "given-name" }
    ] },
    { id: "email_address", label: "メールアドレス", type: "email", placeholder: "user@example.com", autocomplete: "email" },
    { id: "phone_number", label: "電話番号", type: "tel", placeholder: "09012345678", autocomplete: "tel" }
];

const SIM_APPOINTMENT_PROFILE = [
    { id: "family_structure", label: "家族構成", type: "choice", optional: true,
        options: ["独身", "夫婦のみ", "夫婦と子ども", "ひとり親と子ども", "その他"] },
    { id: "birth_date", label: "生年月日", type: "date", optional: true },
    { id: "housing_type", label: "現在のお住まい", type: "choice", optional: true,
        options: ["持ち家", "賃貸", "その他"] }
];

const SIM_HOUSING = {
    "持ち家": [
        { id: "home_purchase_date", label: "購入時期", type: "month", optional: true },
        { id: "home_purchase_price", label: "購入金額", type: "number", unit: "万円", min: 0, max: 100000, placeholder: "5000", optional: true },
        { id: "home_loan_balance", label: "住宅ローン残債", type: "number", unit: "万円", min: 0, max: 100000, placeholder: "3000", optional: true },
        { id: "home_loan_monthly", label: "月々の返済額", type: "number", unit: "万円 / 月", min: 0, max: 10000, placeholder: "10", optional: true }
    ],
    "賃貸": [
        { id: "rent_monthly", label: "月々の賃料", type: "number", unit: "万円 / 月", min: 0, max: 10000, placeholder: "15", optional: true },
        { id: "rent_allowance_monthly", label: "月々の家賃手当", type: "number", unit: "万円 / 月", min: 0, max: 10000, placeholder: "5", optional: true },
        { id: "rent_self_pay_monthly", label: "月々の自己負担額", type: "number", unit: "万円 / 月", min: 0, max: 10000, placeholder: "10", optional: true }
    ]
};

const SIM_APPOINTMENT = {
    "consultation": {
        "title": "診断結果をもとに、さらに詳しいシミュレーションを",
        "description": "実際の融資条件や物件情報、諸費用、将来の収支などをコンサルタントと確認できます。"
    },
    "title": "ご希望の日時をお選びください",
    "preferences": [
        {
            "label": "第一希望日時",
            "key": "first_choice"
        },
        {
            "label": "第二希望日時",
            "key": "second_choice"
        }
    ],
    "timeSlots": [
        {
            "label": "10:00",
            "value": "10：00～11：00"
        },
        {
            "label": "11:00",
            "value": "11：00～12：00"
        },
        {
            "label": "12:00",
            "value": "12：00～13：00"
        },
        {
            "label": "13:00",
            "value": "13：00～14：00"
        },
        {
            "label": "14:00",
            "value": "14：00～15：00"
        },
        {
            "label": "15:00",
            "value": "15：00～16：00"
        },
        {
            "label": "16:00",
            "value": "16：00～17：00"
        },
        {
            "label": "17:00",
            "value": "17：00～18：00"
        },
        {
            "label": "18:00",
            "value": "18：00～19：00"
        },
        {
            "label": "19:00",
            "value": "19：00～20：00"
        },
        {
            "label": "20:00",
            "value": "20：00 以降"
        }
    ],
    "other": {
        "label": "その他",
        "value": "上記以外の時間",
        "title": "ご希望のお時間をご入力ください",
        "placeholder": "例）平日21時以降ならいつでも可",
        "confirm": "入力を完了する"
    },
    "legend": "○：選択可能　1：第一希望　2：第二希望　―：選択不可",
    "unselected": "日時を選択",
    "missingTime": "希望時間を入力してください",
    "duplicateMessage": "第一希望と第二希望は異なる日時をお選びください。",
    "submitButtonText": "面談を申し込む"
};
