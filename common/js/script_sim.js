// sim専用。step・既存チャットボットの状態、CSS、送信先を共有しない。
(() => {
    'use strict';
    const copy = SIM_COPY, config = SIM_CONFIG, model = config.model;
    const appointment = SIM_APPOINTMENT;
    const timeSlots = [...appointment.timeSlots, appointment.other];
    const params = new URLSearchParams(location.search);
    const preview = params.has('preview');
    // 比較用テーマは preview 時のみ適用し、通常の公開ページは固定する。
    const theme = params.get('theme');
    if (preview && ['mist', 'mauve', 'stone'].includes(theme)) document.documentElement.dataset.theme = theme;
    const demo = preview || !config.gasUrl.trim();
    const state = {
        screen: 'diagnosis', index: 0, answers: {}, result: null,
        sessionId: Date.now().toString(36) + Math.random().toString(36).slice(2),
        appointments: appointment.preferences.map(() => ({ date: '', time: '', other: '' }))
    };
    let busy = false;
    const completed = new Set();
    const byId = id => document.getElementById(id);
    const form = byId('investment-form'), fields = byId('step-fields'), content = byId('sim-content');
    const next = byId('btn-next'), prev = byId('btn-prev'), submitError = byId('submit-error');
    const diagnosisQuestions = SIM_STEPS.flatMap(s => s.questions);
    const contactQuestions = [...SIM_CONTACT, ...diagnosisQuestions, SIM_EXPECTATIONS];
    const diagnosisIds = new Set(diagnosisQuestions.map(q => q.id));
    const disclaimer = byId('sim-disclaimer');
    const housingQuestions = () => SIM_HOUSING[state.answers.housing_type] || [];
    const appointmentProfileQuestions = () => [...SIM_APPOINTMENT_PROFILE, ...housingQuestions()];

    // DOM部品・計測
    function node(tag, cls = '', text) {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text !== undefined) el.textContent = text;
        return el;
    }
    function button(cls, text) {
        const el = node('button', cls, text);
        el.type = 'button';
        return el;
    }
    function createError(cls = 'error-text-message') {
        const el = node('p', cls);
        el.setAttribute('role', 'alert');
        el.hidden = true;
        return el;
    }
    function showError(el, message = '') { el.textContent = message; el.hidden = !message; }
    function decorativeIcon(cls, paths) {
        const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
        icon.setAttribute('class','decorative-icon ' + cls);
        icon.setAttribute('aria-hidden','true');
        icon.setAttribute('viewBox','0 0 24 24');
        icon.innerHTML = paths; // 固定のSVG文字列のみ
        return icon;
    }
    function formStep() { return state.screen === 'diagnosis' ? 'step' + (state.index + 1) : state.screen; }
    function track(event, ids = {}) {
        if (demo || !config.gtmId || !window.dataLayer) return;
        window.dataLayer.push({ event, form_variant: location.pathname, form_step: formStep(),
            question_id: null, button_id: null, link_id: null, ...ids });
    }
    function trackButton(id, questionId = null) { track('button_click', { button_id: id, question_id: questionId }); }
    function trackComplete(id) {
        if (completed.has(id)) return;
        completed.add(id);
        track('question_complete', { question_id: id });
    }
    function initTracking() {
        if (demo || !/^GTM-[A-Z0-9]+$/.test(config.gtmId)) return;
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
        const tag = node('script');
        tag.async = true;
        tag.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(config.gtmId);
        document.head.append(tag);
    }

    // 回答・入力整形
    function normalized(value, type) {
        let v = String(value ?? '').trim();
        if (['number','email','tel'].includes(type)) v = v.normalize('NFKC');
        if (type === 'number') v = v.replace(/[,，\s]/g,'');
        if (type === 'tel') {
            v = v.replace(/[ー－‐\-\s]/g,'');
            if (v.startsWith('+81')) v = '0' + v.slice(3);
        }
        return v;
    }
    function numericMax(q) {
        const source = q.maxFrom ? normalized(state.answers[q.maxFrom], 'number') : '';
        return source !== '' && Number.isFinite(Number(source)) ? Math.min(q.max, Number(source)) : q.max;
    }
    function validationMessage(q) {
        return q.maxMessage && Number(normalized(state.answers[q.id], 'number')) > numericMax(q) ? q.maxMessage : copy.invalid;
    }
    function valid(q) {
        if (q.type === 'pair') return q.inputs.every(input => !!normalized(state.answers[input.id], 'text'));
        if (q.type === 'multi') {
            const values = state.answers[q.id] || [];
            return Array.isArray(values) && (q.optional || values.length > 0) && values.every(v => q.options.includes(v));
        }
        const v = normalized(state.answers[q.id], q.type);
        if (!v) return !!q.optional;
        if (q.type === 'choice') return q.options.includes(v);
        if (q.type === 'date') return !!parseAppointmentDate(v) && v >= '1900-01-01' && v <= dayString(appointmentToday());
        if (q.type === 'month') return /^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v >= '1900-01' && v <= dayString(appointmentToday()).slice(0,7);
        if (q.type === 'number') return /^\d+(?:\.\d+)?$/.test(v) &&
            Number.isFinite(Number(v)) && Number(v) >= q.min && Number(v) <= numericMax(q) &&
            (!q.integer || Number.isInteger(Number(v)));
        if (q.type === 'email') return /^[^\s@]+@(?:[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*\.)+[A-Za-z]{2,}$/.test(v) && !v.includes('..');
        if (q.type === 'tel') return /^0\d{9,10}$/.test(v) && !/^(.)\1+$/.test(v);
        return v.length <= (q.maxLength || 120);
    }
    function answered(q) {
        return valid(q) && (q.type === 'pair' || (q.type === 'multi' ? !!state.answers[q.id]?.length : !!normalized(state.answers[q.id], q.type)));
    }
    function currentQuestions() {
        if (state.screen === 'contact') return contactQuestions;
        if (state.screen === 'appointment') return appointmentProfileQuestions();
        return SIM_STEPS[state.index].questions;
    }
    function canAdvance() {
        return currentQuestions().every(valid) && (state.screen !== 'appointment' || validAppointments());
    }
    function refreshButton() {
        next.disabled = busy || !canAdvance();
        prev.disabled = busy;
    }
    function updateAnswer(q, id, value) {
        state.answers[id] = value;
        if (answered(q)) trackComplete(q.id);
        if (state.screen === 'contact' && diagnosisIds.has(q.id)) updateContactResult();
        // 年収を変更した際は、入力済みの賞与も再検証する。
        diagnosisQuestions.filter(item => item.maxFrom === id).forEach(item => {
            const input = byId('answer-' + item.id), error = byId('error-' + item.id);
            if (!input || !error) return;
            const invalid = !valid(item);
            input.classList.toggle('is-error', invalid);
            input.classList.toggle('is-filled', answered(item));
            input.setAttribute('aria-invalid', String(invalid));
            showError(error, invalid ? validationMessage(item) : '');
        });
        showError(submitError);
        refreshButton();
    }
    function inputControl(q, spec, error) {
        const id = spec.id, type = q.type === 'pair' ? 'text' : q.type;
        const wrap = node('div','input-wrap'+(q.unit?' input-wrap--unit':'')), input = node('input');
        input.id = 'answer-' + id;
        input.name = id;
        input.type = type === 'number' ? 'text' : type;
        if (type === 'number') input.inputMode = q.integer ? 'numeric' : 'decimal';
        if (type === 'date' || type === 'month') {
            input.min = type === 'date' ? '1900-01-01' : '1900-01';
            input.max = type === 'date' ? dayString(appointmentToday()) : dayString(appointmentToday()).slice(0,7);
        }
        input.autocomplete = spec.autocomplete || q.autocomplete || 'off';
        input.placeholder = spec.placeholder || q.placeholder || '';
        input.maxLength = type === 'number' ? 14 : spec.maxLength || q.maxLength || 120;
        input.required = !q.optional;
        input.setAttribute('aria-label', (spec.label || q.label) + (q.unit ? '（' + q.unit + '）' : ''));
        input.setAttribute('aria-describedby', error.id);
        if (type === 'email') { input.autocapitalize = 'none'; input.spellcheck = false; }
        input.value = state.answers[id] ?? '';
        let composing = false;
        const zero = q.zeroOption ? button('debt-zero-option', copy.noDebt) : null;
        function syncZero() {
            if (!zero) return;
            const value = normalized(input.value, type);
            const selected = value !== '' && Number(value) === 0 && valid(q);
            zero.classList.toggle('is-selected', selected);
            zero.setAttribute('aria-pressed', String(selected));
        }
        function filled() {
            const ok = q.type === 'pair' ? !!input.value.trim() : answered(q);
            input.classList.toggle('is-filled', ok);
            syncZero();
            return ok;
        }
        function update(finish = false) {
            if (finish) input.value = normalized(input.value, type);
            updateAnswer(q, id, input.value);
            const ok = filled();
            const invalid = finish && !valid(q) && (q.type !== 'pair' || !ok);
            input.classList.toggle('is-error', invalid);
            input.setAttribute('aria-invalid', String(invalid));
            if (finish) showError(error, valid(q) ? '' : validationMessage(q));
            else if (valid(q)) showError(error);
        }
        filled();
        input.addEventListener('compositionstart', () => { composing = true; });
        input.addEventListener('compositionend', () => { composing = false; update(document.activeElement !== input); });
        input.addEventListener('input', () => { if (!composing) update(); });
        input.addEventListener('change', () => { if (!composing) update(); });
        input.addEventListener('blur', () => { composing = false; update(true); });
        input.addEventListener('keydown', e => {
            if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            const all = [...fields.querySelectorAll('input')], i = all.indexOf(input);
            input.blur();
            if (all[i+1]) all[i+1].focus();
            else if (!next.disabled) next.focus();
        });
        wrap.append(input);
        if (q.unit) wrap.append(node('span','input-unit',q.unit));
        if (!zero) return wrap;
        zero.setAttribute('aria-label', q.label + '：' + copy.noDebt);
        zero.onclick = () => {
            if (busy) return;
            trackButton('no_debt', q.id);
            input.value = '0';
            update(true);
        };
        const row = node('div', 'debt-answer-row');
        row.append(wrap, zero);
        return row;
    }
    function drawQuestion(q) {
        const group = node('section','question');
        group.dataset.questionId = q.id;
        const title = node('h2','question-title',q.label);
        title.append(node('span','field-badge' + (q.optional ? ' optional' : ''),q.optional ? copy.optional : copy.required));
        group.append(title);
        if (q.hint || q.zeroOption) group.append(node('p','field-hint', [q.hint, q.zeroOption ? copy.approximateDebt : ''].filter(Boolean).join(' ')));
        const error = createError();
        error.id = 'error-' + q.id;
        if (q.type === 'choice' || q.type === 'multi') {
            const grid = node('div','answer-grid');
            const multi = q.type === 'multi';
            grid.setAttribute('role','group');
            grid.setAttribute('aria-label',q.label);
            const options = q.options.map(value => {
                const el = button('choice',value);
                const select = () => {
                    const selected = multi ? (state.answers[q.id] || []).includes(value) : state.answers[q.id] === value;
                    el.classList.toggle('is-selected',selected);
                    el.setAttribute('aria-pressed',String(selected));
                };
                el.onclick = () => {
                    if (busy) return;
                    trackButton('answer',q.id);
                    const selected = multi ? (state.answers[q.id] || []) : [];
                    const answer = multi ? (selected.includes(value) ? selected.filter(v=>v!==value) : [...selected,value])
                        : q.optional && state.answers[q.id] === value ? '' : value;
                    updateAnswer(q,q.id,answer);
                    options.forEach(o => o.select());
                    if (q.id === 'housing_type') renderHousingQuestions();
                };
                select(); grid.append(el); return { select };
            });
            group.append(grid);
        } else if (q.type === 'pair') {
            const grid = node('div','answer-grid');
            q.inputs.forEach(spec => grid.append(inputControl(q,spec,error)));
            group.append(grid);
        } else group.append(inputControl(q,q,error));
        group.append(error);
        return group;
    }

    // 参考試算（万円入力を円に変換）。実際の金融機関の審査基準ではない。
    function salaryDeduction(yen) {
        if (yen <= 2200000) return Math.min(yen,740000);
        if (yen <= 3600000) return yen * .3 + 80000;
        if (yen <= 6600000) return yen * .2 + 440000;
        if (yen <= 8500000) return yen * .1 + 1100000;
        return 1950000;
    }
    function basicDeduction(income) {
        if (income <= 4890000) return 1040000;
        if (income <= 6550000) return 670000;
        if (income <= 23500000) return 620000;
        if (income <= 24000000) return 480000;
        if (income <= 24500000) return 320000;
        if (income <= 25000000) return 160000;
        return 0;
    }
    function incomeTax(taxable) {
        const base = Math.floor(Math.max(0,taxable)/1000)*1000;
        const brackets = [[40000000,.45,4796000],[18000000,.40,2796000],[9000000,.33,1536000],
            [6950000,.23,636000],[3300000,.20,427500],[1950000,.10,97500],[0,.05,0]];
        const [,rate,deduction] = brackets.find(([min]) => base >= min);
        return Math.round(Math.max(0,base*rate-deduction)*1.021);
    }
    const answerYen = (answers, id) => Number(normalized(answers[id], 'number') || 0) * 10000;
    const monthlyRepaymentLimit = answers => answerYen(answers, 'annual_income') * model.repaymentRatio / 12;
    function taxBreakdown(answers, loss = 0) {
        const income = answerYen(answers, 'annual_income');
        const salary = !['開業医','士業（独立）','自営業・フリーランス'].includes(answers.occupation);
        const incomeBase = Math.max(0, income - (salary ? salaryDeduction(income) : 0));
        const insurance = income * model.socialInsuranceRatio;
        const total = Math.max(0, incomeBase - loss);
        const incomeTaxYen = incomeTax(total - insurance - basicDeduction(total));
        const residentDeduction = total > 25000000 ? 0 : total > 24500000 ? 150000 : total > 24000000 ? 290000 : model.residentBasicDeduction;
        const residentTaxYen = Math.round(Math.max(0, total - insurance - residentDeduction) * model.residentRate);
        return { income: incomeTaxYen, resident: residentTaxYen, total: incomeTaxYen + residentTaxYen,
            incomeType: salary ? copy.result.salaryBasis : copy.result.businessBasis };
    }
    function calculate(answers) {
        const existing = ['housing_loan_monthly','car_loan_monthly','other_loan_monthly'].reduce((sum,id)=>sum+answerYen(answers,id),0);
        const years = Math.max(0,Math.min(model.maxYears,model.finalAge-Number(answers.age)));
        const monthly = years > 0 ? Math.max(0,monthlyRepaymentLimit(answers)-existing) : 0;
        const rate = model.annualInterest/12, months = years*12;
        const credit = Math.floor((rate ? monthly*(1-Math.pow(1+rate,-months))/rate : monthly*months)/10000)*10000;
        const before = taxBreakdown(answers), after = taxBreakdown(answers, model.taxLossYen);
        return { credit_yen: Math.max(0,credit), tax_saving_yen: Math.max(0,before.total-after.total),
            tax_before_yen: before.total, tax_after_yen: after.total, monthly_capacity_yen: Math.round(monthly),
            existing_monthly_yen: Math.round(existing), years, income_type: before.incomeType };
    }
    const formatMoney = yen => (Math.round(yen/1000)/10).toLocaleString('ja-JP') + '万円';
    function moneyValue(yen, delay = 0) {
        const target = Math.round(yen/1000)/10;
        const format = value => value.toLocaleString('ja-JP', {maximumFractionDigits:1});
        const p = node('p','result-value');
        const number = node('span','result-number',format(target));
        number.setAttribute('aria-hidden','true');
        const unit = node('small','','万円');
        unit.setAttribute('aria-hidden','true');
        p.setAttribute('aria-label',format(target)+'万円');
        p.append(number,unit);
        if (target > 0 && typeof window.requestAnimationFrame === 'function' &&
            !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            number.textContent = '0';
            const duration = 620;
            let start;
            function frame(now) {
                if (!p.isConnected) return;
                if (start === undefined) start = now;
                const progress = Math.max(0,Math.min(1,(now-start-delay)/duration));
                const eased = 1-Math.pow(1-progress,3);
                number.textContent = format(Math.round(target*eased*10)/10);
                if (progress < 1) window.requestAnimationFrame(frame);
                else {
                    number.textContent = format(target);
                    p.classList.add('is-recorded');
                }
            }
            window.requestAnimationFrame(frame);
        }
        return p;
    }
    function detail(list,label,value) {
        const row = node('div','result-row');
        row.append(node('dt','',label),node('dd','',String(value)));
        list.append(row);
    }
    // ダッシュボードのチャートは試算済みの値だけを表示する。
    const percentOf = (value, total) => total > 0 ? Math.min(100, Math.max(0, value / total * 100)) : null;
    const formatPercent = value => value === null ? '—' : value.toLocaleString('ja-JP', { maximumFractionDigits: 1 }) + '%';

    function dashboardCard(title, cls = '') {
        const card = node('section', 'result-card ' + cls);
        card.append(node('h3', '', title));
        return card;
    }
    function resultMetric(title, value, description, cls, delay = 0) {
        const card = dashboardCard(title, 'metric-card ' + cls);
        card.append(moneyValue(value, delay), node('p', 'result-description', description));
        return card;
    }
    function chartLegend(rows) {
        const list = node('dl', 'chart-legend');
        rows.forEach(({ label, value, tone }) => {
            const row = node('div', 'chart-legend-row'), name = node('dt');
            const dot = node('span', 'chart-dot ' + tone);
            dot.setAttribute('aria-hidden', 'true');
            name.append(dot, document.createTextNode(label));
            row.append(name, node('dd', '', value));
            list.append(row);
        });
        return list;
    }
    function repaymentChart(r, text) {
        const limit = Math.max(0, monthlyRepaymentLimit(state.answers));
        const available = percentOf(r.monthly_capacity_yen, limit);
        const card = dashboardCard(text.creditChartTitle, 'chart-card repayment-card');
        const chart = node('div', 'donut-chart' + (available === null ? ' is-empty' : ''));
        chart.style.setProperty('--share', (available ?? 0) + '%');
        const center = node('div', 'donut-center');
        center.append(node('strong', '', formatPercent(available)),
            node('span', '', available === null ? text.creditShareUnavailable : text.creditShare));
        chart.append(center);
        card.append(chart, chartLegend([
            { label: text.repayment, value: formatMoney(r.monthly_capacity_yen) + '/月', tone: 'primary' },
            { label: text.creditOther, value: formatMoney(Math.max(0, limit - r.monthly_capacity_yen)) + '/月', tone: 'muted' }
        ]));
        const details = node('dl', 'result-details');
        detail(details, text.creditChartLimit, formatMoney(limit) + '/月');
        detail(details, text.existing, formatMoney(r.existing_monthly_yen) + '/月');
        detail(details, text.period, r.years + '年');
        card.append(details, node('p', 'chart-note', text.creditChartNote));
        return card;
    }
    function taxChart(r, text) {
        const card = dashboardCard(text.taxChartTitle, 'chart-card tax-card');
        const plot = node('div', 'tax-plot');
        const before = taxBreakdown(state.answers), after = taxBreakdown(state.answers, model.taxLossYen);
        const scale = Math.max(before.total, after.total);
        const rows = [
            { label: text.taxBefore, taxes: before },
            { label: text.taxAfter, taxes: after }
        ];
        rows.forEach(({ label, taxes }) => {
            const column = node('div', 'tax-column');
            const area = node('div', 'tax-column-area');
            const stack = node('div', 'tax-column-stack');
            stack.style.height = (scale > 0 ? taxes.total / scale * 100 : 0) + '%';
            const bar = node('div', 'tax-column-bar');
            bar.setAttribute('aria-hidden', 'true');
            [['income', 'primary'], ['resident', 'accent']].forEach(([key, tone]) => {
                const part = node('div', 'tax-segment ' + tone);
                part.style.height = (taxes.total ? taxes[key] / taxes.total * 100 : 0) + '%';
                bar.append(part);
            });
            stack.append(node('span', 'tax-column-value', formatMoney(taxes.total)), bar);
            area.append(stack);
            column.append(area, node('p', 'tax-column-label', label));
            plot.append(column);
        });
        const saving = node('div', 'tax-saving-summary');
        [[text.taxChartSaving, formatMoney(r.tax_saving_yen) + '/年'],
         [text.taxReductionRate, formatPercent(percentOf(r.tax_saving_yen, r.tax_before_yen))],
         [text.taxMonthlySaving, formatMoney(r.tax_saving_yen / 12) + '/月']].forEach(([label, value]) => {
            const box = node('div');
            box.append(node('span', '', label), node('strong', '', value));
            saving.append(box);
        });
        card.append(plot, chartLegend([
            {label: text.taxIncome, value: formatMoney(before.income) + ' → ' + formatMoney(after.income), tone: 'primary'},
            {label: text.taxResident, value: formatMoney(before.resident) + ' → ' + formatMoney(after.resident), tone: 'accent'}
        ]), saving, node('p', 'chart-note', fillTemplate(text.taxChartNote, {loss: formatMoney(model.taxLossYen) + '/年'})));
        const details = node('dl', 'result-details');
        detail(details, text.incomeBasis, r.income_type);
        card.append(details);
        return card;
    }

    // 借入枠を全額借り入れた仮定。月単位で元利均等返済の残高を算出する。
    function loanProjection(principal, years, annualRate) {
        const months = Math.round(years * 12), rate = annualRate / 12;
        if (principal <= 0 || months <= 0) return null;
        const payment = rate ? principal * rate / (1 - Math.pow(1 + rate, -months)) : principal / months;
        const balance = month => month >= months ? 0 : Math.max(0, rate ?
            principal * (1 - Math.pow(1 + rate, -(months - month))) / (1 - Math.pow(1 + rate, -months)) :
            principal * (1 - month / months));
        return { months, payment, balance, interest: Math.max(0, payment * months - principal) };
    }
    function svgElement(tag, attrs, text) {
        const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
        Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, String(value)));
        if (text !== undefined) el.textContent = text;
        return el;
    }
    function loanBalanceChart(r, text) {
        const card = dashboardCard(text.balanceTitle, 'chart-card balance-card');
        const projection = loanProjection(r.credit_yen, r.years, model.annualInterest);
        if (!projection) {
            card.append(node('p', 'chart-note', text.balanceEmpty));
            return card;
        }
        const { months, payment, balance, interest } = projection;
        const w = 420, h = 180, left = 65, right = 400, top = 16, bottom = 146;
        const x = month => left + (right - left) * month / months;
        const y = value => bottom - (bottom - top) * value / r.credit_yen;
        const svg = svgElement('svg', {viewBox: '0 0 ' + w + ' ' + h, class: 'balance-svg', 'aria-hidden': 'true', focusable: 'false'});
        const gradient = svgElement('linearGradient', {id: 'balance-fill', x1: '0%', y1: '0%', x2: '0%', y2: '100%'});
        gradient.append(svgElement('stop', {'offset': '0%', 'stop-color': 'var(--primary-color)', 'stop-opacity': '.28'}),
            svgElement('stop', {'offset': '100%', 'stop-color': 'var(--primary-color)', 'stop-opacity': '.03'}));
        const defs = svgElement('defs', {}); defs.append(gradient); svg.append(defs);
        [0, .5, 1].forEach(f => {
            const v = r.credit_yen * f, yy = y(v);
            svg.append(svgElement('line', {x1:left, x2:right, y1:yy, y2:yy, class:'balance-gridline'}),
                svgElement('text', {x:left-6, y:yy+4, 'text-anchor':'end', class:'balance-axis'}, formatMoney(v)));
        });
        const points = Array.from({length:months+1}, (_, m) => x(m).toFixed(2) + ',' + y(balance(m)).toFixed(2));
        svg.append(svgElement('polygon', {points: left+','+bottom+' '+points.join(' ')+' '+right+','+bottom, fill:'url(#balance-fill)'}),
            svgElement('polyline', {points:points.join(' '), class:'balance-line'}));
        const middle = Math.floor(r.years / 2) * 12;
        [...new Set([0, middle, months])].forEach(m => {
            svg.append(svgElement('circle', {cx:x(m), cy:y(balance(m)), r:4, class:'balance-point'}),
                svgElement('text', {x:x(m), y:bottom+21, 'text-anchor': m===0?'start':m===months?'end':'middle', class:'balance-axis'},
                    m===0?text.balanceStart:fillTemplate(text.yearsLater,{year:m/12})));
        });
        const details = node('dl', 'result-details balance-details');
        detail(details, text.balanceStart, formatMoney(r.credit_yen));
        if (middle > 0) detail(details, fillTemplate(text.balanceMiddle, {year:middle/12}), formatMoney(balance(middle)));
        detail(details, text.balanceEnd, formatMoney(0));
        detail(details, text.balancePayment, formatMoney(payment) + '/月');
        detail(details, text.balanceInterest, formatMoney(interest));
        card.append(svg, details, node('p','chart-note',text.balanceNote));
        return card;
    }
    const fillTemplate = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));
    function heading(title,description,eyebrow) {
        const el = node('div','screen-heading');
        if (eyebrow) el.append(node('p','eyebrow',eyebrow));
        el.append(node('h2','',title));
        if (description) el.append(node('p','',description));
        return el;
    }
    // 物件例は診断結果・借入枠とは独立した参考シナリオ。
    function propertyCashFlow(property) {
        const loan = Math.max(0, property.priceYen - property.downPaymentYen);
        const rate = property.interest / 12, months = property.years * 12;
        const repayment = months > 0 ? Math.round(rate ? loan * rate / (1 - Math.pow(1 + rate, -months)) : loan / months) : 0;
        const vacancy = Math.round(property.rentYen * property.vacancyRate);
        const after = property.rentYen - vacancy - property.expensesYen;
        return { loan, repayment, vacancy, after, monthly: after - repayment,
            initial: property.downPaymentYen + property.initialCostsYen,
            yield: property.priceYen > 0 ? property.rentYen * 12 / property.priceYen * 100 : 0 };
    }
    function propertyImage(src, label, cls = '') {
        const frame = node('div','property-image '+cls);
        const placeholder = node('span','property-placeholder',label);
        frame.append(placeholder);
        if (src) {
            const image = node('img');
            image.alt = label;
            image.loading = 'lazy';
            image.addEventListener('error',()=>{ image.hidden=true;placeholder.hidden=false; });
            image.addEventListener('load',()=>{ placeholder.hidden=true; });
            image.src = src;
            frame.append(image);
        }
        return frame;
    }
    function renderPropertyCard(property) {
        const text = SIM_PROPERTY_COPY, r = propertyCashFlow(property);
        const card = node('article','property-card');
        const photos = node('div','property-photos');
        photos.append(propertyImage(property.images.exterior,text.exterior,'property-image--exterior'),
            propertyImage(property.images.entrance,text.entrance),propertyImage(property.images.interior,text.interior));
        const info = node('div','property-info');
        info.append(node('h3','',property.name),node('p','property-price',formatMoney(property.priceYen)),
            node('p','property-location',property.address),node('p','property-location',property.access));
        const facts = node('dl','property-facts');
        [[text.area,property.area+'㎡'],[text.built,property.built],[text.layout,property.layout]].forEach(([label,value])=>{
            const item=node('div');item.append(node('dt','',label),node('dd','',value));facts.append(item);
        });
        const plan = node('div','property-plan');
        plan.append(node('h4','',text.floorPlan),propertyImage(property.images.floorPlan,text.floorPlan,'property-image--plan'));
        const point = node('div','property-point');
        point.append(node('span','property-point-label',text.point),node('p','',property.point));
        const cash = node('details','property-cash');
        cash.open = true;
        const summary = node('summary','',text.cashFlow);
        summary.onclick = ()=>trackButton('property_cash_flow',property.id);
        const panel = node('div','property-cash-panel');
        panel.append(node('h4','',text.cashTitle),node('p','property-tax-label',text.tax));
        const figures = node('dl','property-cash-figures');
        detail(figures,text.initial,formatMoney(r.initial));
        detail(figures,text.rent,formatMoney(property.rentYen)+text.perMonth);
        detail(figures,text.yield,r.yield.toFixed(2)+'%');
        panel.append(figures);
        const comparison = node('div','property-comparison');
        [[text.monthly,r.monthly],[text.after,r.after]].forEach(([label,value],i)=>{
            const box = node('div','property-cash-box'+(i?' after':''));
            box.append(node('p','',label),node('strong',value<0?'negative':'',formatMoney(value)),node('span','',text.perMonth.trim()));
            comparison.append(box);
        });
        panel.append(comparison);
        const conditions = node('details','property-conditions');
        const conditionList = node('dl','property-cash-figures');
        [[text.loan,formatMoney(r.loan)],[text.period,property.years+text.years],[text.interest,(property.interest*100).toFixed(2)+'%'],
            [text.repayment,formatMoney(r.repayment)+text.perMonth],[text.expenses,formatMoney(property.expensesYen)+text.perMonth],
            [text.vacancy,(property.vacancyRate*100).toFixed(1)+'%']].forEach(([label,value])=>detail(conditionList,label,value));
        conditions.append(node('summary','',text.conditions),conditionList);
        panel.append(conditions,node('p','property-note',text.note));
        cash.append(summary,panel);
        card.append(photos,info,facts,plan,point,cash);
        return card;
    }
    function renderProperties() {
        const text = SIM_PROPERTY_COPY, section = node('section','property-section');
        section.append(heading(text.title,text.description,text.eyebrow),node('p','property-sample-note',text.sample));
        const grid = node('div','property-grid');
        SIM_PROPERTIES.forEach(property=>grid.append(renderPropertyCard(property)));
        section.append(grid);
        return section;
    }

    function renderResult() {
        const r = state.result, text = copy.result;
        const grid = node('div','result-grid');
        grid.append(
            resultMetric(text.creditTitle, r.credit_yen, text.creditDescription, 'credit-metric'),
            repaymentChart(r, text),
            resultMetric(text.taxTitle, r.tax_saving_yen, text.taxDescription, 'tax-metric', 260),
            taxChart(r, text),
            loanBalanceChart(r, text)
        );
        const assumptions = node('details','result-assumptions');
        assumptions.append(node('summary','',text.detailTitle),
            node('p','',fillTemplate(text.assumptionCredit,{ratio:model.repaymentRatio*100,interest:model.annualInterest*100,years:model.maxYears,age:model.finalAge})),
            node('p','',fillTemplate(text.assumptionTax,{insurance:model.socialInsuranceRatio*100})),
            node('p','',text.assumptionLoss),node('p','',text.assumptionProfile));
        const source = node('p'); const a = node('a','',text.taxSource);
        a.href=text.taxSourceUrl;a.target='_blank';a.rel='noopener noreferrer';
        a.onclick=()=>track('link_click',{link_id:'tax_reference'});source.append(a);assumptions.append(source);
        const profile = node('details','result-assumptions');
        profile.append(node('summary','',text.profile)); const list = node('dl','result-details');
        diagnosisQuestions.forEach(q=>{
            const value=state.answers[q.id];
            if (value!==undefined && String(value).trim()!=='') detail(list,q.label,value+(q.unit?' '+q.unit:''));
        });
        profile.append(list);
        const cta = node('section','result-cta'), go = button('button button--primary',text.cta);
        go.onclick=()=>{trackButton('request_consultation'); state.screen='contact'; render();};
        cta.append(node('h3','',text.ctaTitle),node('p','',text.ctaDescription),go);
        content.append(heading(text.title,text.description,text.eyebrow),grid,assumptions,profile,node('p','result-notice',text.notice),renderProperties(),cta);
    }
    function updateContactResult() {
        const summary = byId('sim-contact-summary');
        if (!diagnosisQuestions.every(valid)) {
            if (summary) summary.hidden = true;
            return;
        }
        state.result = calculate(state.answers);
        if (!summary) return;
        const r = state.result;
        summary.hidden = false;
        summary.replaceChildren(node('span','',copy.result.creditShort+'：'+formatMoney(r.credit_yen)),
            node('strong','',copy.result.taxShort+'：'+formatMoney(r.tax_saving_yen)+'/年'));
    }

    function renderContact() {
        content.append(heading(copy.contact.title,copy.contact.description));
        const summary = node('div','contact-summary');
        summary.id = 'sim-contact-summary';
        content.append(summary);
        updateContactResult();
        SIM_CONTACT.forEach(q=>fields.append(drawQuestion(q)));
        const profile = node('section','extra-profile');
        profile.append(node('h2','extra-profile-title',copy.contact.profileTitle),
            node('p','optional-description',copy.contact.profileDescription));
        [...diagnosisQuestions,SIM_EXPECTATIONS].forEach(q=>profile.append(drawQuestion(q)));
        fields.append(profile);
        const consent=node('p','consent'), privacy=node('a','',copy.contact.privacyText);
        privacy.href=copy.contact.privacyUrl;privacy.target='_blank';privacy.rel='noopener noreferrer';
        privacy.onclick=()=>track('link_click',{link_id:'privacy_policy'});
        consent.append(privacy,document.createTextNode(copy.contact.consent));fields.append(consent);
    }

    function renderHousingQuestions() {
        const group = byId('sim-housing-fields');
        if (!group) return;
        const questions = housingQuestions();
        group.replaceChildren();
        group.hidden = !questions.length;
        if (questions.length) {
            group.append(node('h3','extra-profile-subtitle',state.answers.housing_type === '持ち家' ? copy.appointment.ownedTitle : copy.appointment.rentedTitle));
            questions.forEach(q=>group.append(drawQuestion(q)));
        }
        refreshButton();
    }

    function renderAppointmentProfile() {
        const profile = node('section','extra-profile');
        profile.append(node('h2','extra-profile-title',copy.appointment.profileTitle),
            node('p','optional-description',copy.appointment.profileDescription));
        SIM_APPOINTMENT_PROFILE.forEach(q=>profile.append(drawQuestion(q)));
        const housing = node('div','housing-fields');
        housing.id = 'sim-housing-fields';
        profile.append(housing);
        fields.append(profile);
        renderHousingQuestions();
    }

    function renderBanner() {
        const wrap=byId('sim-banner');
        wrap.replaceChildren();
        if (state.screen==='result'||state.screen==='thanks') return;
        const first=state.screen==='diagnosis'&&state.index===0;
        if (first&&copy.banner.image) {
            const image=node('img','banner-image');image.src=copy.banner.image;image.alt=copy.banner.title;
            wrap.append(image);return;
        }
        const banner=node('div','sim-banner'+(first?'':' compact'));
        if(first) banner.append(node('span','eyebrow',copy.banner.eyebrow));
        banner.append(node('h1','',first?copy.banner.title:copy.banner.compact));
        if(first) banner.append(node('p','',copy.banner.subtitle));
        wrap.append(banner);
    }
    function renderProgress() {
        const steps = byId('sim-steps');
        steps.hidden = state.screen !== 'diagnosis';
        steps.replaceChildren();
        if (steps.hidden) return;
        SIM_STEPS.forEach((step,i)=>{
            const li = node('li','step-item'+(i===state.index?' active':i<state.index?' completed':''));
            li.setAttribute('aria-label','STEP'+(i+1)+' '+step.title);
            if (i===state.index) li.setAttribute('aria-current','step');
            const circle = node('span','step-circle',i<state.index?'✓':'');
            circle.setAttribute('aria-hidden','true');
            li.append(node('span','step-label','STEP'+(i+1)),circle);
            steps.append(li);
        });
    }
    function renderThanks() {
        content.append(heading(demo?copy.thanks.demoTitle:copy.thanks.title,demo?copy.thanks.demoDescription:copy.thanks.description));
        const panel=node('section','panel'), list=node('dl','result-details');
        panel.append(node('h3','',copy.thanks.details));
        appointment.preferences.forEach((pref,i)=>detail(list,pref.label,formatAppointment(state.appointments[i],true)));
        panel.append(list);content.append(panel);
    }
    function render() {
        content.replaceChildren();fields.replaceChildren();showError(submitError);
        form.dataset.layout = state.screen === 'diagnosis' ? SIM_STEPS[state.index].layout || '' : '';
        byId('sim-main').dataset.screen = state.screen;
        disclaimer.hidden = state.screen !== 'diagnosis' || state.index !== 0;
        renderBanner();renderProgress();
        form.hidden=state.screen==='result'||state.screen==='thanks';
        prev.hidden=state.screen==='appointment'||(state.screen==='diagnosis'&&state.index===0);
        prev.textContent=copy.back;
        if(state.screen==='diagnosis') {
            const step=SIM_STEPS[state.index], last=state.index===SIM_STEPS.length-1;
            if(step.description) fields.append(node('p','optional-description',step.description));
            step.questions.forEach(q=>fields.append(drawQuestion(q)));
            next.textContent=last?copy.calculate:copy.next;
        } else if(state.screen==='result') renderResult();
        else if(state.screen==='contact') { renderContact();next.textContent=copy.contact.submit; }
        else if(state.screen==='appointment') {
            content.append(heading(copy.appointment.title,copy.appointment.description));
            drawAppointmentPicker(fields);renderAppointmentProfile();next.textContent=appointment.submitButtonText;
        } else renderThanks();
        if(!form.hidden) refreshButton();
        window.scrollTo({top:0,behavior:'instant'});
    }

    // 専用GASへの二段階送信。レスポンスのstatusを確認し、送信先未設定時はデモ動作。
    function questionPayload(questions) {
        const data = {};
        questions.forEach(q=>{
            if (q.inputs) q.inputs.forEach(input=>{data[input.id]=normalized(state.answers[input.id],'text');});
            else if (q.type === 'multi') data[q.id] = [...(state.answers[q.id] || [])];
            else {
                const value = normalized(state.answers[q.id],q.type);
                data[q.id] = value === '' ? '' : q.type === 'number' ? Number(value) : value;
            }
        });
        return data;
    }
    function leadPayload() {
        const utm = {};
        ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','yclid','fbclid'].forEach(key=>{
            if(params.has(key)) utm[key]=params.get(key);
        });
        state.result = calculate(state.answers);
        return {...questionPayload(contactQuestions),...state.result,...utm,simulation_model:model.version,final_consent_given:true};
    }
    function additionalPayload() {
        const data = {...appointmentPayload(),...questionPayload(appointmentProfileQuestions())};
        // 非表示になった住宅区分の回答は送信しない。過去に選択した区分は空欄で明示。
        Object.values(SIM_HOUSING).flat().forEach(q=>{if (!(q.id in data)) data[q.id]='';});
        return data;
    }
    async function submit(additional) {
        if(busy) return;
        busy=true; const label=next.textContent;
        next.textContent=copy.sending;fields.inert=true;refreshButton();showError(submitError);
        try {
            if(!demo) {
                const payload={...(additional?additionalPayload():leadPayload()),'Session ID':state.sessionId,form_variant:location.pathname};
                if(additional) payload.isAdditionalData=true;
                const response=await fetch(config.gasUrl,{method:'POST',mode:'cors',cache:'no-cache',
                    headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(payload)});
                const result=await response.json();
                if(!response.ok||result.status!=='success') throw new Error('Submission not confirmed');
            }
            state.screen=additional?'thanks':'appointment';
        } catch(e) {
            showError(submitError,copy.sendError);
            return;
        } finally {
            busy=false;fields.inert=false;next.textContent=label;refreshButton();
        }
        render();
    }
    next.addEventListener('click',()=>{
        if(busy||next.disabled||form.hidden) return;
        if(state.screen==='diagnosis') {
            if(!currentQuestions().every(valid)) return;
            const last=state.index===SIM_STEPS.length-1;
            trackButton(last?'calculate':'next');
            if(last) { state.result=calculate(state.answers);state.screen='result'; }
            else state.index++;
            render();
        } else if(state.screen==='contact'&&canAdvance()) {
            trackButton('request_material');return submit(false);
        } else if(state.screen==='appointment'&&canAdvance()) {
            trackButton('request_appointment');return submit(true);
        } else showError(submitError,copy.invalid);
    });
    prev.addEventListener('click',()=>{
        if(busy||prev.hidden) return;
        trackButton('back');
        if(state.screen==='contact') {
            if (!diagnosisQuestions.every(valid)) { state.screen='diagnosis'; state.index=SIM_STEPS.findIndex(step=>!step.questions.every(valid)); }
            else { state.result=calculate(state.answers);state.screen='result'; }
        }
        else if(state.screen==='diagnosis'&&state.index>0) state.index--;
        render();
    });
    form.addEventListener('submit',e=>e.preventDefault());

    // 共通モーダル・面談日時（既存stepのUIを独立実装として移植）
    function openModal(dialog,closeButton) { document.body.classList.add('modal-open');dialog.showModal();closeButton.focus({preventScroll:true}); }
    function closeModal(dialog,trigger) { if(!dialog.open)return;dialog.close();document.body.classList.remove('modal-open');trigger?.focus({preventScroll:true}); }
    function bindModal(dialog,closeButton,onClose,questionId=()=>null) {
        closeButton.setAttribute('aria-label','閉じる');
        closeButton.onclick=()=>{if(dialog.open){trackButton('close_modal',questionId());onClose();}};
        dialog.addEventListener('cancel',e=>{e.preventDefault();onClose();});
        dialog.addEventListener('click',e=>{if(e.target===dialog)onClose();});
    }
    function jstNow() {
        const utc = new Date(Date.now()+9*60*60*1000);
        return new Date(utc.getUTCFullYear(),utc.getUTCMonth(),utc.getUTCDate(),utc.getUTCHours(),utc.getUTCMinutes());
    }
    const weekdays = '日月火水木金土';

    function appointmentToday() {
        const d = jstNow();
        d.setHours(0, 0, 0, 0);
        return d;
    }

    function dayString(d) {
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function parseAppointmentDate(value) {
        const parts = String(value || '').split('-').map(Number);
        if (parts.length !== 3 || parts.some(n => !Number.isInteger(n))) return null;
        const date = new Date(parts[0], parts[1] - 1, parts[2]);
        return dayString(date) === value ? date : null;
    }

    function shortDate(date) {
        return (date.getMonth() + 1) + '月' + date.getDate() + '日';
    }

    function availableTime(date, time) {
        const today = appointmentToday();
        if (!date || date < today) return false;
        if (date > today || time === appointment.other.value) return true;
        const hour = parseInt(time, 10);
        return Number.isFinite(hour) && jstNow().getHours() < hour;
    }

    // 前半・最終Thanks共通の日時表記
    function formatAppointment(value, includeYear = false) {
        const date = parseAppointmentDate(value.date);
        if (!date) return appointment.unselected;
        const day = (includeYear ? date.getFullYear() + '年' : '') + shortDate(date) +
            '（' + weekdays[date.getDay()] + '）';
        if (!value.time) return day + ' ' + appointment.unselected;
        const slot = timeSlots.find(item => item.value === value.time);
        const time = value.time === appointment.other.value
            ? (includeYear ? value.other : value.other.trim() || appointment.missingTime)
            : slot?.label || value.time;
        return day + (includeYear ? '' : ' ') + time;
    }

    function duplicateAppointment(a, b) {
        if (!a.date || !a.time || a.date !== b.date || a.time !== b.time) return false;
        if (a.time !== appointment.other.value) return true;
        return !!a.other.trim() && !!b.other.trim() &&
            a.other.trim().normalize('NFKC') === b.other.trim().normalize('NFKC');
    }

    function validAppointments() {
        return state.appointments.every(value =>
            timeSlots.some(slot => slot.value === value.time) &&
            availableTime(parseAppointmentDate(value.date), value.time) &&
            (value.time !== appointment.other.value || !!value.other.trim())) &&
            !duplicateAppointment(...state.appointments);
    }

    // 送信時だけ既存GASのキーに変換する。
    function appointmentPayload() {
        const payload = {};
        appointment.preferences.forEach(({ key }, i) => {
            const { date, time, other } = state.appointments[i];
            payload[key + '_date'] = date;
            payload[key + '_time'] = time;
            if (time === appointment.other.value) payload[key + '_time_other'] = other;
        });
        return payload;
    }

    function drawAppointmentPicker(panel) {
        const prefs = appointment.preferences;
        let appointmentWeek = 0;
        let preferredIndex = null;
        let pendingOtherDate = '';
        let cells = [];
        const info = appointment.consultation;
        const consultation = node('section', 'appointment-consultation');
        consultation.append(node('h2', 'consultation-title', info.title),
            node('p', 'consultation-description', info.description));
        panel.append(consultation, node('h2', 'appointment-title', appointment.title));

        const summary = node('div', 'appointment-summary');
        const error = createError('error-text-message appointment-error');

        // ネイティブdialogで背景操作・フォーカス移動をブラウザに任せる。
        const dialog = node('dialog', 'modal modal--appointment');
        dialog.id = 'appointment-dialog';
        dialog.setAttribute('aria-label', appointment.title);
        const close = button('modal-close', '');
        const body = node('div', 'modal-body');
        const calendar = node('div', 'appointment-calendar');
        const scroller = node('div', 'appointment-table-scroll');
        const otherField = node('div', 'appointment-other');
        const otherLabel = node('label', 'appointment-subtitle', appointment.other.title);
        otherLabel.htmlFor = 'appointment-other-input';
        const otherInput = node('input');
        otherInput.id = 'appointment-other-input';
        otherInput.type = 'text';
        otherInput.autocomplete = 'off';
        otherInput.placeholder = appointment.other.placeholder;
        const otherError = createError();
        otherError.id = 'appointment-other-error';
        otherInput.setAttribute('aria-describedby', otherError.id);
        const confirm = button('button button--primary appointment-other-confirm', appointment.other.confirm);
        otherField.append(otherLabel, otherInput, otherError, confirm);
        otherField.hidden = true;
        body.append(calendar, otherField);
        dialog.append(close, body);
        panel.append(summary, error, dialog);

        const summaryRows = prefs.map((pref, index) => {
            const row = button('appointment-summary-row', '');
            row.setAttribute('aria-haspopup', 'dialog');
            row.setAttribute('aria-controls', dialog.id);
            const value = node('span', 'appointment-summary-value');
            row.append(node('span', 'appointment-summary-label', pref.label), value,
                decorativeIcon('appointment-summary-icon', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>'));
            row.onclick = () => openCalendar(index);
            summary.append(row);
            return { row, value };
        });

        function updateSummary() {
            state.appointments.forEach((selected, index) => {
                const { row, value } = summaryRows[index];
                value.textContent = formatAppointment(selected);
                row.classList.toggle('is-filled', !!selected.date && !!selected.time);
            });
            const duplicate = duplicateAppointment(...state.appointments);
            showError(error, duplicate ? appointment.duplicateMessage : '');
        }

        function cellState(date, time, index, blocked) {
            if (index >= 0 && index !== preferredIndex) return 'occupied';
            if (index === preferredIndex && !pendingOtherDate) return 'selected';
            if (pendingOtherDate === date && time === appointment.other.value) return 'pending';
            return blocked ? 'blocked' : 'available';
        }

        function updateSelectedCells() {
            cells.forEach(({ el, day, date, slot }) => {
                const index = state.appointments.findIndex(value => value.date === date && value.time === slot.value);
                const blocked = !availableTime(day, slot.value);
                const status = cellState(date, slot.value, index, blocked);
                const selected = status === 'selected' || status === 'pending';
                const occupied = status === 'occupied';
                let label = date + ' ' + slot.label;
                let mark = blocked ? '―' : '○';
                if (status === 'selected' || occupied) {
                    mark = String(index + 1);
                    label += '（' + prefs[index].label + '・選択済み）';
                } else {
                    if (status === 'pending') mark = String(preferredIndex + 1);
                    if (blocked) label += '（選択不可）';
                }
                el.textContent = mark;
                el.classList.toggle('is-selected', selected);
                el.classList.toggle('is-occupied', occupied);
                el.disabled = occupied || blocked;
                el.setAttribute('aria-pressed', String(selected));
                el.setAttribute('aria-label', label);
            });
        }

        const viewport = window.visualViewport;
        function updateViewport() {
            if (!dialog.open) return;
            if (viewport) {
                dialog.style.setProperty('--appointment-viewport-height', viewport.height + 'px');
                dialog.style.setProperty('--appointment-viewport-top', viewport.offsetTop + 'px');
            }
            if (document.activeElement === otherInput) {
                const rect = otherInput.getBoundingClientRect();
                const bounds = body.getBoundingClientRect();
                if (rect.bottom > bounds.bottom - 12 || rect.top < bounds.top + 12) {
                    body.scrollTop += (rect.top + rect.bottom - bounds.top - bounds.bottom) / 2;
                }
            }
        }

        function setOtherError(message = '') {
            showError(otherError, message);
            otherInput.classList.toggle('is-error', !!message);
        }

        function openCalendar(index) {
            if (busy || dialog.open) return;
            trackButton('open_calendar', prefs[index].key);
            preferredIndex = index;
            pendingOtherDate = '';
            otherField.hidden = true;
            otherInput.value = '';
            setOtherError();
            const selected = state.appointments[index];
            const date = parseAppointmentDate(selected.date);
            const today = appointmentToday();
            const days = date ? (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
                Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000 : 0;
            appointmentWeek = Math.max(0, Math.floor(days / 7));
            renderCalendar();
            openModal(dialog, close);
            viewport?.addEventListener('resize', updateViewport);
            viewport?.addEventListener('scroll', updateViewport);
            body.scrollTop = 0;
            updateViewport();
            // 開いた時点で選択済みの枠が見える位置に合わせる。
            const selectedCell = cells.find(({ el }) => el.classList.contains('is-selected'))?.el;
            if (selectedCell) {
                const rect = selectedCell.getBoundingClientRect();
                const bounds = body.getBoundingClientRect();
                if (rect.bottom > bounds.bottom || rect.top < bounds.top) {
                    body.scrollTop += (rect.top + rect.bottom - bounds.top - bounds.bottom) / 2;
                }
            }
        }

        function closeCalendar() {
            if (!dialog.open) return;
            const index = preferredIndex;
            preferredIndex = null;
            pendingOtherDate = '';
            viewport?.removeEventListener('resize', updateViewport);
            viewport?.removeEventListener('scroll', updateViewport);
            closeModal(dialog, summaryRows[index]?.row);
            dialog.style.removeProperty('--appointment-viewport-height');
            dialog.style.removeProperty('--appointment-viewport-top');
        }

        function saveSelection(date, time, other = '') {
            if (preferredIndex === null || busy) return;
            if (!availableTime(parseAppointmentDate(date), time)) {
                updateSelectedCells();
                return;
            }
            state.appointments[preferredIndex] = { date, time, other };
            trackComplete(prefs[preferredIndex].key);
            showError(submitError);
            updateSummary();
            closeCalendar();
            refreshButton();
        }

        function selectSlot(el, date, slot) {
            if (busy || el.disabled || preferredIndex === null) return;
            trackButton('answer', prefs[preferredIndex].key);
            if (slot.value !== appointment.other.value) {
                saveSelection(date, slot.value);
                return;
            }
            const selected = state.appointments[preferredIndex];
            if (pendingOtherDate !== date) {
                otherInput.value = selected.date === date && selected.time === appointment.other.value
                    ? selected.other : '';
            }
            pendingOtherDate = date;
            setOtherError();
            otherField.hidden = false;
            confirm.disabled = !otherInput.value.trim();
            updateSelectedCells();
            otherInput.focus({ preventScroll: true });
            body.scrollTop = body.scrollHeight;
            updateViewport();
        }

        otherInput.addEventListener('input', () => {
            confirm.disabled = !otherInput.value.trim();
            setOtherError();
        });
        confirm.onclick = () => {
            if (preferredIndex === null || !pendingOtherDate || confirm.disabled || busy) return;
            trackButton('confirm_other_time', prefs[preferredIndex].key);
            const value = otherInput.value.trim();
            if (!value) return;
            if (duplicateAppointment({ date: pendingOtherDate, time: appointment.other.value, other: value },
                state.appointments[1 - preferredIndex])) {
                setOtherError(appointment.duplicateMessage);
                return;
            }
            saveSelection(pendingOtherDate, appointment.other.value, value);
        };
        otherInput.addEventListener('keydown', e => {
            if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            e.stopPropagation();
            if (!confirm.disabled) confirm.onclick();
        });
        bindModal(dialog, close, closeCalendar, () => prefs[preferredIndex]?.key);

        const weekNav = node('div', 'appointment-week-nav');
        const back = button('button button--secondary button--week', '‹ 前の一週間');
        const forward = button('button button--secondary button--week', '次の一週間 ›');
        function changeWeek(delta) {
            if (busy || appointmentWeek + delta < 0 || preferredIndex === null) return;
            trackButton(delta < 0 ? 'previous_week' : 'next_week', prefs[preferredIndex].key);
            appointmentWeek += delta;
            renderCalendar();
            (delta < 0 && !back.disabled ? back : forward).focus({ preventScroll: true });
        }
        back.onclick = () => changeWeek(-1);
        forward.onclick = () => changeWeek(1);
        weekNav.append(back, forward);
        calendar.append(weekNav, scroller, node('p', 'appointment-table-legend', appointment.legend));

        // 週の変更時は日時表のみ再生成する。
        function renderCalendar() {
            back.disabled = appointmentWeek === 0;
            cells = [];
            const start = appointmentToday();
            start.setDate(start.getDate() + appointmentWeek * 7);
            const dates = Array.from({ length: 7 }, (_, i) => {
                const d = new Date(start);
                d.setDate(start.getDate() + i);
                return d;
            });
            const table = node('table', 'appointment-table');
            table.setAttribute('aria-label', 'ご相談希望日時');
            const columns = node('colgroup');
            columns.append(node('col', 'appointment-time-column'));
            const dayColumns = node('col');
            dayColumns.span = 7;
            columns.append(dayColumns);
            table.append(columns);
            const thead = table.createTHead();
            const monthRow = thead.insertRow();
            const corner = node('th', 'appointment-time-heading', '時間');
            corner.rowSpan = 2;
            corner.scope = 'col';
            monthRow.append(corner);
            // 月・年をまたぐ週は、対応する日付の列数で月見出しを分割する。
            dates.forEach(day => {
                const month = day.getFullYear() + '年' + (day.getMonth() + 1) + '月';
                const previous = monthRow.lastElementChild;
                if (previous?.textContent === month) previous.colSpan++;
                else {
                    const th = node('th', 'appointment-month', month);
                    th.colSpan = 1;
                    monthRow.append(th);
                }
            });
            const head = thead.insertRow();
            dates.forEach(day => {
                const th = node('th', day.getDay() === 0 ? 'sunday' : day.getDay() === 6 ? 'saturday' : '');
                th.scope = 'col';
                th.append(node('span', 'appointment-date-number', String(day.getDate())),
                    node('span', 'appointment-date-weekday', '(' + weekdays[day.getDay()] + ')'));
                head.append(th);
            });
            const body = table.createTBody();
            timeSlots.forEach(slot => {
                const row = body.insertRow();
                const time = node('th', 'appointment-time-heading', slot.label);
                time.scope = 'row';
                row.append(time);
                dates.forEach(day => {
                    const date = dayString(day);
                    const cell = row.insertCell();
                    const el = button('appointment-cell', '');
                    el.dataset.date = date;
                    el.dataset.time = slot.value;
                    el.onclick = () => selectSlot(el, date, slot);
                    cells.push({ el, day, date, slot });
                    cell.append(el);
                });
            });
            scroller.replaceChildren(table);
            scroller.scrollLeft = 0;
            updateSelectedCells();
        }

        updateSummary();
        refreshButton();
    }


    // preview=step1〜step5/result/contact/appointment/thanks。デモデータのみ。
    function initializePreview() {
        if(!preview) return;
        const target=params.get('preview')||'step1';
        const sample={annual_income:'1200',annual_bonus:'240',age:'38',housing_loan_monthly:'8',car_loan_monthly:'0',other_loan_monthly:'0',
            occupation:'会社員（上場企業）',savings:'1000',retirement_allowance:'1500',
            investment_amount:'500',employer:'株式会社サンプル',years_employed:'12',
            last_name:'山田',first_name:'太郎',email_address:'preview@example.invalid',phone_number:'09012345678'};
        const match=/^step([1-9]\d*)$/.exec(target);
        if(match && Number(match[1]) <= SIM_STEPS.length) {
            state.index=Number(match[1])-1;
            SIM_STEPS.slice(0,state.index).flatMap(s=>s.questions).forEach(q=>{state.answers[q.id]=sample[q.id];});
            return;
        }
        if(!['result','contact','appointment','thanks'].includes(target)) return;
        state.answers={...sample};state.result=calculate(state.answers);state.screen=target;
        if(target==='thanks') state.appointments=appointment.preferences.map((_,i)=>{
            const date=appointmentToday();date.setDate(date.getDate()+i+1);
            return {date:dayString(date),time:appointment.timeSlots[0].value,other:''};
        });
    }
    disclaimer.append(node('h3','',copy.disclaimer.title),node('p','',copy.disclaimer.text));
    byId('sim-footer').append(node('p','',copy.footer.company),node('p','',copy.footer.copyright));
    initTracking();initializePreview();render();track('form_view');
})();
