/* Investment LP: form labels, options and step order. No shared config. */
window.investmentQuestions = [
  { title: "投資について", fields: [
    { name: "experience", label: "不動産投資のご経験", type: "radio", required: true, options: ["未経験","現在運用している","過去に運用していた"] },
    { name: "purpose", label: "不動産投資の目的", type: "select", required: true, options: ["将来の資産形成","給与以外の収入源","税負担の見直し","資産の分散","まずは情報収集","その他"] },
    { name: "income", label: "現在のご年収", type: "select", required: true, options: ["500万円未満","500〜700万円未満","700〜1,000万円未満","1,000〜1,500万円未満","1,500〜2,000万円未満","2,000万円以上"] },
    { name: "occupation", label: "ご職業", type: "select", required: true, options: ["会社員（上場企業）","会社員（非上場企業）","公務員","医師・歯科医師","弁護士・会計士等","会社経営・役員","自営業・その他"] }
  ] },
  { title: "お客様情報", fields: [
    { name: "fullName", label: "お名前", type: "text", required: true, placeholder: "例）山田 太郎", autocomplete: "name" },
    { name: "age", label: "ご年齢", type: "select", required: true, options: ["20歳未満","20代","30代","40代","50代","60代","70歳以上"] },
    { name: "email", label: "メールアドレス", type: "email", required: true, placeholder: "example@example.com", autocomplete: "email" },
    { name: "phone", label: "電話番号", type: "tel", required: true, placeholder: "09012345678", autocomplete: "tel" }
  ] },
  { title: "入力内容の確認", fields: [] }
];
