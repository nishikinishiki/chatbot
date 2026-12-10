// Standalone form configuration. No shared script or production endpoint is loaded.
window.STORY_QUESTIONS = [
  {id:'has_investment',title:'現在、投資は行っていますか？',hint:'現在のご状況をお聞かせください。',options:['まだ投資をしていない','すでに投資をしている']},
  {id:'annual_income',title:'ご年収は？',hint:'賞与を含む税込年収をお選びください。',options:['500万円未満','500〜699万円','700〜899万円','900〜999万円','1,000〜1,499万円','1,500〜1,999万円','2,000〜2,999万円','3,000万円以上']},
  {id:'occupation',title:'ご職業は？',options:['会社員（上場企業）','会社員（その他）','公務員','経営者・役員','医師','その他の士業','その他']},
  {id:'age_group',title:'ご年齢は？',options:['20歳未満','20〜24歳','25〜29歳','30〜34歳','35〜39歳','40〜44歳','45〜49歳','50〜54歳','55〜59歳','60歳以上']},
  {id:'contact',title:'お客様情報をご入力ください。',hint:'ご相談に必要な情報を入力してください。',fields:[
    {key:'last_name',label:'姓',placeholder:'山田',autocomplete:'family-name',type:'text'},
    {key:'first_name',label:'名',placeholder:'太郎',autocomplete:'given-name',type:'text'},
    {key:'email_address',label:'メールアドレス',placeholder:'example@example.com',autocomplete:'email',type:'email'},
    {key:'phone_number',label:'電話番号',placeholder:'09012345678',autocomplete:'tel',type:'tel'}
  ]}
];
