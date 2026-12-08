(() => {
  "use strict";
  const root = document.querySelector(".inv-page");
  if (!root) return;
  const steps = window.investmentQuestions;
  const form = root.querySelector("#inv-form");
  if (!Array.isArray(steps) || !form) return;
  const fields = root.querySelector("#inv-fields");
  const progress = root.querySelector("#inv-steps");
  const prev = root.querySelector("#inv-prev");
  const next = root.querySelector("#inv-next");
  const error = root.querySelector("#inv-error");
  const view = root.querySelector("#inv-form-view");
  const complete = root.querySelector("#inv-complete");
  const restart = root.querySelector("#inv-restart");
  const panel = root.querySelector(".inv-form-panel");
  const request = root.querySelector("#request");
  const cta = root.querySelector(".inv-mobile-cta");
  const data = Object.create(null);
  let step = 0;
  let consent = false;
  const last = steps.length - 1;
  // Inputs are intentionally never sent or persisted. Integrate a dedicated endpoint only after approval.
  function el(tag, props = {}, content = "") {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([key, value]) => {
      if (key === "className") node.className = value;
      else if (key in node && key !== "ariaLabel") node[key] = value;
      else node.setAttribute(key, value);
    });
    if (content) node.textContent = content;
    return node;
  }
  function labelFor(q, tag) {
    const label = el(tag, tag === "label" ? { htmlFor: "inv-" + q.name } : {}, q.label);
    if (q.required) label.append(el("span", {className:"inv-required"}, "必須"));
    return label;
  }
  function createField(q) {
    const block = el(q.type === "radio" ? "fieldset" : "div", {className:"inv-field"});
    block.append(labelFor(q, q.type === "radio" ? "legend" : "label"));
    if (q.type === "radio") {
      const choices = el("div", {className:"inv-choices"});
      q.options.forEach((option, i) => {
        const label = el("label", {className:"inv-choice"});
        const input = el("input", {type:"radio", name:q.name, id:"inv-"+q.name+"-"+i, value:option, required:q.required, checked:data[q.name] === option});
        label.append(input, el("span", {}, option));
        choices.append(label);
      });
      block.append(choices);
    } else {
      const control = el(q.type === "select" ? "select" : "input", {id:"inv-"+q.name,name:q.name,required:q.required});
      if (q.type === "select") {
        control.append(el("option", {value:"",disabled:true}, "選択してください"));
        q.options.forEach(option => control.append(el("option", {value:option}, option)));
      } else {
        control.type = q.type;
        control.placeholder = q.placeholder || "";
        control.autocomplete = q.autocomplete || "off";
        control.maxLength = q.type === "email" ? 254 : 100;
        if (q.type === "tel") control.inputMode = "tel";
      }
      control.value = data[q.name] || "";
      block.append(control);
    }
    return block;
  }
  function render() {
    error.hidden = true;
    fields.replaceChildren();
    progress.replaceChildren();
    steps.forEach((item, i) => {
      const li = el("li", {className:i === step ? "is-active" : i < step ? "is-done" : ""});
      if (i === step) li.setAttribute("aria-current", "step");
      li.append(el("span", {}, i < step ? "✓ STEP " + (i+1) : "STEP " + (i+1)), document.createTextNode(item.title));
      progress.append(li);
    });
    if (step !== last) {
      steps[step].fields.forEach(q => fields.append(createField(q)));
    } else {
      const review = el("dl", {className:"inv-review"});
      steps.flatMap(s => s.fields).forEach(q => {
        const row = el("div");
        row.append(el("dt", {}, q.label), el("dd", {}, data[q.name] || "—"));
        review.append(row);
      });
      const label = el("label", {className:"inv-consent"});
      const input = el("input", {type:"checkbox",name:"consent",required:true,checked:consent});
      const text = el("span");
      const policy = el("a", {href:"../privacypolicy.html",target:"_blank",rel:"noopener noreferrer"}, "個人情報の取り扱い");
      text.append(policy, document.createTextNode("に同意する"));
      label.append(input,text);
      fields.append(review,label);
    }
    prev.hidden = step === 0;
    next.replaceChildren(document.createTextNode(step === last ? "入力内容を確定する" : step === last - 1 ? "入力内容を確認する" : "次へ進む"), el("span", {"aria-hidden":"true"}, "→"));
  }
  function save() {
    const values = new FormData(form);
    if (step === last) {
      consent = values.has("consent");
    } else {
      steps[step].fields.forEach(q => { data[q.name] = String(values.get(q.name) || "").trim(); });
    }
  }
  function showError(message, control) {
    error.textContent = message;
    error.hidden = false;
    if (control) {
      control.setAttribute("aria-invalid", "true");
      control.focus();
    }
  }
  function valid() {
    if (step === last) {
      if (!consent) { showError("個人情報の取り扱いへの同意をご確認ください。", form.elements.namedItem("consent")); return false; }
      return true;
    }
    for (const q of steps[step].fields) {
      const control = form.querySelector('[name="' + q.name + '"]');
      if (q.required && !data[q.name]) { showError(q.label + "をご入力・選択ください。", control); return false; }
      if (q.type === "email" && !control.validity.valid) { showError("メールアドレスを正しい形式でご入力ください。", control); return false; }
      if (q.type === "tel") {
        const normalized = data[q.name].normalize("NFKC").replace(/[\s()\-]/g,"");
        if (!/^(?:0\d{9,10}|\+81[1-9]\d{8,9})$/.test(normalized)) { showError("電話番号を正しい形式でご入力ください。", control); return false; }
      }
    }
    return true;
  }
  function focusStep() {
    panel.scrollIntoView({block:"start",behavior:"auto"});
    const first = fields.querySelector("input,select");
    if (first) first.focus({preventScroll:true});
  }
  form.addEventListener("input", event => {
    error.hidden = true;
    event.target.removeAttribute("aria-invalid");
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    save();
    if (!valid()) return;
    if (step < last) {
      step++;
      render();
      focusStep();
    } else {
      // Never report a real request as sent; this is a local input-confirmation flow.
      Object.keys(data).forEach(key => delete data[key]);
      consent = false;
      fields.replaceChildren();
      view.hidden = true;
      complete.hidden = false;
      complete.focus({preventScroll:true});
      panel.scrollIntoView({block:"center",behavior:"auto"});
    }
  });
  prev.addEventListener("click", () => {
    if (step === 0) return;
    save();
    step--;
    render();
    focusStep();
  });
  restart.addEventListener("click", () => {
    step = 0;
    complete.hidden = true;
    view.hidden = false;
    render();
    focusStep();
  });
  if ("IntersectionObserver" in window && cta && request) {
    const observer = new IntersectionObserver(entries => {
      cta.classList.toggle("is-hidden", entries[0].isIntersecting);
    }, {threshold:0});
    observer.observe(request);
  }
  render();
})();
