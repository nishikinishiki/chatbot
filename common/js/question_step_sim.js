// Salesforce様限定・ステップ型診断専用設定
const STEP_SIM_CONFIG = {
    botIdentifier: 'salesforce',
    gasUrl: "https://script.google.com/macros/s/AKfycbxwhMNiNUatpOaP6Dtok9pYUBBQO0_HZc7GCERMhJN3pnYy7Cr66ju6dPmthd1jSSTw/exec",
    consultUrl: "https://calendar.google.com/calendar/appointments/schedules/AcZssZ0hveDzBAYfcVixNRX-JL7uInchOSY4CTaS17GXTh1EVh7zoilZEVaMM8QjdlVSb6jJaawNFsgy",
    videoUrl: "https://www.youtube.com/watch?v=eqBnS-vwwlE",
    campaignActive: true,
    autoAdvanceDelay: 1500, // 数値入力の最終編集から自動遷移までの時間（ms）
    banner: '/z_test/corp/salesforce/banner_sf.png',
    minAnnualSalary: 600,
    coreThreshold: 3000,
    hyperThreshold: 10000,
    minTaxBenefit: 100,
    disclaimer: '本診断は入力情報と一定の仮定に基づく参考試算です。信用力は現金や保有資産ではありません。融資の可否・借入可能額・節税効果・投資成果を保証するものではありません。実際の融資条件、税務上の取扱い、投資収支は個別にご確認ください。'
};

// 選択肢の文字列、分岐、スコア、送信キーは元の企業向けフォームと互換。
const STEP_SIM_QUESTIONS = {
    start: { label: 'あなたの現在の課題に最も近いものをお選びください', type: 'choice', options: [
        { text: 'A. 信用力・タックスコントロールを活用した資産拡大戦略を検討したい', next: 'Q1_age', score: 0 },
        { text: 'B. 節税の仕組みが分からないので学びたい', next: 'Q0_tax_approach', score: 0 },
        { text: 'C. 不動産相場が上がり過ぎて、買い時はもう遅いと感じている', next: 'Q0_bubble', score: 0 },
        { text: 'D. 不動産投資を他社で検討中、または既に所有している', next: 'Q0_status', score: 0 }
    ] },
    Q0_tax_approach: { label: '節税への取り組みについて、あなたの理想をお聞かせください', type: 'choice', options: [
        { text: '面倒なのは嫌なので、専門家に丸投げしたい', next: 'Q1_age', score: 0 },
        { text: '全部理解しないと気が済まないので、自分で学びたい', next: 'end_video', score: 0 }
    ] },
    Q0_bubble: { label: '相場よりまだ割安で手に入る物件があるとしたら、あなたの考えはどちらに近いですか？', type: 'choice', options: [
        { text: '相場より割安で手に入る物件なら検討する価値あるかも', next: 'Q1_age', score: 0 },
        { text: 'バブルは怖いから無理かも', next: 'end_video', score: 0 }
    ] },
    Q0_status: { label: '現在のご状況をお聞かせください', type: 'choice', options: [
        { text: '他社で具体的な物件提案を受け、比較検討中', next: 'Q1_age', score: 2500 },
        { text: '既に不動産を所有しており、運用・出口戦略を相談したい', next: 'Q1_age', score: 1000 }
    ] },
    Q1_age: { label: '年齢をご入力ください', type: 'number', key: 'age', unit: '歳', placeholder: '35', min: 0, max: 100, next: 'Q2_salary' },
    Q2_salary: { label: '現在の年収（税引前）をご入力ください', type: 'number', key: 'annualSalary', unit: '万円', placeholder: '1200', min: 0, max: 100000, next: 'Q3_loan' },
    Q3_loan: { label: '現在の借入残債（合計）をご入力ください', hint: '住宅ローン、投資物件ローン、車、その他本人名義の借入残高の概算。', type: 'number', key: 'loanRemaining', unit: '万円', placeholder: '200', min: 0, max: 1000000, zeroOption: true, next: 'Q4_experience' },
    Q4_experience: { label: '過去に不動産投資を検討し、具体的な物件選定やシミュレーションまで進めた経験はありますか？', type: 'choice', options: [
        { text: 'はい', next: 'Q5_barrier', score: 500 },
        { text: 'いいえ', next: 'Q5_barrier', score: 0 }
    ] },
    Q5_barrier: { label: '現在の検討状況で、解消できていない明確な課題はありますか？', type: 'choice', options: [
        { text: 'はい', next: 'result', score: 500 },
        { text: 'いいえ', next: 'result', score: 250 }
    ] }
};
const STEP_SIM_COPY = {
    next: '次へ', back: '戻る', calculate: '診断結果を見る', required: '必須',
    filled: '入力済み', noDebt: '借入なし', invalid: '入力内容をご確認ください。',
    campaign: '社内福利厚生キャンペーン対象',
    videoTitle: 'まずは動画で不動産投資を学ぶ',
    videoDescription: '高年収者の資産形成に役立つタックスコントロールの基礎動画を無料で公開しています。',
    footer: {
        company: 'J.P.RETURNS株式会社',
        address: '東京都千代田区丸の内2-6-1 丸の内パークビルディング23階',
        licenses: ['宅地建物取引業 国土交通大臣(1)第10826号', '賃貸住宅管理業者 国土交通大臣(02)第000889号'],
        copyright: '©J.P.RETURNS. All rights reserved.'
    }
};
