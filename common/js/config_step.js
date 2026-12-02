// 質問の内容は question_step.js に定義する。
// 同じ配列に含まれる質問IDを、定義順のまま一つのステップにまとめる。
// 未指定の質問IDは独立したステップとして自動追加する。
const STEP_GROUPS = {
    initial: [
        ['occupation'],
        ['annual_income'],
        ['age_group'],
        ['name_kanji', 'name_kana', 'phone_number', 'email_address', 'digital_gift_choice'],
        ['final_consent']
    ],
    additional: [
        ['first_choice_date', 'first_choice_time_other'],
        ['second_choice_date', 'second_choice_time_other'],
        ['referral_source']
    ]
};

// zz と同様、最初の単一選択ステップは選択すると自動で次へ進む。
const STEP_AUTO_ADVANCE_FIRST = true;
