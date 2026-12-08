/* Form fields for investment only. */
window.investmentQuestions = [
  {name:"income", label:"昨年の給与収入", type:"radio", options:["〜500万円","500万円〜","700万円〜","1,000万円〜","1,500万円〜","2,000万円〜","3,000万円〜","5,000万円〜"],required:true},
  {name:"name", label:"お名前", type:"name", required:true, fields:[
    {name:"lastName",placeholder:"山田",autocomplete:"family-name",label:"姓"},
    {name:"firstName",placeholder:"太郎",autocomplete:"given-name",label:"名"}
  ]},
  {name:"phone", label:"電話番号", type:"tel", placeholder:"09012345678", autocomplete:"tel",required:true},
  {name:"email", label:"メールアドレス", type:"email", placeholder:"example@example.com",autocomplete:"email",required:true}
];