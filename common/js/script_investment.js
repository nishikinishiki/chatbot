(() => {
  "use strict";
  const root = document.querySelector(".inv-page");
  if (!root || !Array.isArray(window.investmentQuestions)) return;
  const form = root.querySelector("#inv-form");
  const fields = root.querySelector("#inv-fields");
  const error = root.querySelector("#inv-error");
  const complete = root.querySelector("#inv-complete");
  const request = root.querySelector("#request");
  const fixed = root.querySelector(".inv-fixed");
  const questions = window.investmentQuestions;
  function el(tag, attrs = {}, text = "") {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([name,value]) => {
      if (name === "className") node.className = value;
      else if (name in node && !name.startsWith("aria")) node[name] = value;
      else node.setAttribute(name,value);
    });
    if (text) node.textContent = text;
    return node;
  }
  function caption(q,tag) {
    const label = el(tag, tag === "label" ? {htmlFor:"inv-"+q.name} : {});
    if (q.required) label.append(el("span",{className:"inv-required"},"必須"));
    label.append(document.createTextNode(q.label));
    return label;
  }
  function input(q,type) {
    return el("input",{id:"inv-"+q.name,name:q.name,type,required:true,placeholder:q.placeholder||"",autocomplete:q.autocomplete||"off",maxLength:type==="email"?254:100,"aria-label":q.label||q.name});
  }
  for (const q of questions) {
    const group = q.type==="radio"||q.type==="name";
    const block = el(group?"fieldset":"div",{className:"inv-field"});
    block.append(caption(q,group?"legend":"label"));
    if (q.type==="radio") {
      const grid = el("div",{className:"inv-choice-grid"});
      q.options.forEach(option=>{
        const label=el("label",{className:"inv-choice"});
        label.append(el("input",{type:"radio",name:q.name,value:option,required:q.required}),el("span",{},option));
        grid.append(label);
      });
      block.append(grid);
    } else if(q.type==="name") {
      const grid = el("div",{className:"inv-name-grid"});
      q.fields.forEach(f=>grid.append(input(f,"text")));
      block.append(grid);
    } else block.append(input(q,q.type));
    fields.append(block);
  }
  function invalid(message,control) {
    error.textContent=message;
    error.hidden=false;
    if(control){control.setAttribute("aria-invalid","true");control.focus();}
  }
  form.addEventListener("input",e=>{error.hidden=true;e.target.removeAttribute("aria-invalid");});
  form.addEventListener("submit",e=>{
    e.preventDefault();
    const data=new FormData(form);
    const value=name=>String(data.get(name)||"").trim();
    if(!value("income"))return invalid("昨年の給与収入を選択してください。",form.querySelector('[name="income"]'));
    if(!value("lastName"))return invalid("姓をご入力ください。",form.elements.lastName);
    if(!value("firstName"))return invalid("名をご入力ください。",form.elements.firstName);
    const phone=value("phone").normalize("NFKC").replace(/[\s()\-]/g,"");
    if(!/^(?:0\d{9,10}|\+81[1-9]\d{8,9})$/.test(phone))return invalid("電話番号を正しい形式でご入力ください。",form.elements.phone);
    if(!value("email")||!form.elements.email.validity.valid)return invalid("メールアドレスを正しい形式でご入力ください。",form.elements.email);
    // This independent form does not transmit or persist personal data.
    form.reset();
    form.hidden=true;
    complete.hidden=false;
    complete.focus({preventScroll:true});
    complete.scrollIntoView({block:"center",behavior:"auto"});
  });
  root.querySelector("#inv-restart").addEventListener("click",()=>{
    complete.hidden=true;
    form.hidden=false;
    request.scrollIntoView({block:"start",behavior:"auto"});
    form.querySelector("input").focus({preventScroll:true});
  });
  if("IntersectionObserver" in window&&fixed&&request){
    new IntersectionObserver(entries=>fixed.classList.toggle("is-hidden",entries[0].isIntersecting),{threshold:0}).observe(request);
  }
})();