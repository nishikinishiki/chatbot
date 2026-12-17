(() => {
    'use strict';
    const config = STEP_SIM_CONFIG, questions = STEP_SIM_QUESTIONS, copy = STEP_SIM_COPY;
    const byId = id => document.getElementById(id);
    const form = byId('investment-form'), fields = byId('step-fields'), content = byId('sim-content');
    const next = byId('btn-next'), prev = byId('btn-prev'), submitError = byId('submit-error');
    const disclaimer = byId('sim-disclaimer');
    const state = { path: ['start'], answers: Object.create(null), screen: 'diagnosis', sent: false };
    let animationObserver, autoTimer = null, revision = 0;
    const pendingAnimations = new Map();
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
    const current = () => state.path[state.path.length - 1];
    const numberText = value => String(value ?? '').normalize('NFKC').replace(/[,，\s]/g, '');
    const validNumber = (q, value) => /^\d+$/.test(numberText(value)) && Number.isSafeInteger(Number(numberText(value))) && Number(numberText(value)) >= q.min && Number(numberText(value)) <= q.max;
    function valid(q, value) { return q.type === 'choice' ? q.options.some(o => o.text === value) : validNumber(q, value); }
    function refreshButton() { next.disabled = !valid(questions[current()], state.answers[current()]); }
    function cancelAutoAdvance() {
        if (autoTimer !== null) clearTimeout(autoTimer);
        autoTimer = null;
    }
    function scheduleAutoAdvance(id, view) {
        cancelAutoAdvance();
        if (state.screen !== 'diagnosis' || current() !== id || revision !== view || !valid(questions[id], state.answers[id])) return;
        autoTimer = setTimeout(() => {
            autoTimer = null;
            if (state.screen === 'diagnosis' && current() === id && revision === view) advance();
        }, config.autoAdvanceDelay);
    }
    function drawQuestion(id) {
        const view = revision;
        const isCurrent = () => state.screen === 'diagnosis' && current() === id && revision === view;
        const q = questions[id];
        const group = node('section', 'question' + (q.type === 'choice' && q.options.some(o => o.text.length > 12) ? ' step-sim-long' : ''));
        group.dataset.questionId = id;
        const title = node('h2', 'question-title');
        title.id = 'question-title-' + id;
        title.append(node('span','question-label',q.label));
        group.append(title);
        if (q.hint) group.append(node('p','field-hint',q.hint));
        const error = createError(); error.id = 'error-' + id;
        if (q.type === 'choice') {
            const grid = node('div','answer-grid'); grid.setAttribute('role','group'); grid.setAttribute('aria-labelledby',title.id);
            const choices = q.options.map(option => {
                const el = button('choice',option.text);
                el.onclick = () => {
                    if (!isCurrent()) return;
                    if (state.answers[id] !== option.text) {
                        state.answers[id] = option.text;
                        // 後続回答を消去し、分岐やスコアの混在を防止。
                        Object.keys(state.answers).filter(key => !state.path.includes(key)).forEach(key => delete state.answers[key]);
                    }
                    choices.forEach(sync => sync());
                    advance();
                };
                const sync = () => {
                    const selected = state.answers[id] === option.text;
                    el.classList.toggle('is-selected', selected);
                    el.setAttribute('aria-pressed', String(selected));
                };
                sync(); grid.append(el); return sync;
            });
            group.append(grid);
        } else {
            const input = node('input'); input.id = 'answer-' + id; input.name = q.key;
            input.type = 'text'; input.inputMode = 'numeric'; input.dataset.kind = 'number';
            input.placeholder = q.placeholder; input.maxLength = 14; input.autocomplete = 'off'; input.required = true;
            input.setAttribute('aria-labelledby', title.id); input.setAttribute('aria-describedby', error.id);
            input.value = state.answers[id] ?? '';
            const wrap = node('div','input-wrap input-wrap--unit');
            const status = node('span','input-status','✓'); status.setAttribute('aria-hidden','true');
            wrap.append(input,status,node('span','input-unit',q.unit));
            const zero = q.zeroOption ? button('debt-zero-option',copy.noDebt) : null;
            function sync(commit = false) {
                if (!isCurrent()) return;
                if (commit) input.value = numberText(input.value);
                state.answers[id] = input.value;
                const ok = valid(q, input.value);
                input.classList.toggle('is-filled',ok && commit);
                input.classList.toggle('is-error',!ok && commit);
                input.setAttribute('aria-invalid',String(!ok && commit));
                showError(error, !ok && commit ? copy.invalid : '');
                if (zero) { const selected = ok && Number(numberText(input.value)) === 0; zero.classList.toggle('is-selected',selected); zero.setAttribute('aria-pressed',String(selected)); }
                refreshButton();
            }
            let composing = false;
            function edit() {
                if (!isCurrent()) return;
                sync();
                scheduleAutoAdvance(id, view);
            }
            input.addEventListener('compositionstart', () => { if (isCurrent()) { composing = true; cancelAutoAdvance(); } });
            input.addEventListener('compositionend', () => { composing = false; edit(); });
            input.addEventListener('input', e => { if (!e.isComposing && !composing) edit(); });
            input.addEventListener('blur', () => { if (isCurrent() && !composing) sync(true); });
            input.addEventListener('keydown', e => {
                if (!isCurrent() || e.key !== 'Enter' || e.isComposing || composing || e.keyCode === 229) return;
                e.preventDefault(); sync(true); if (valid(q,state.answers[id])) advance();
            });
            if (zero) {
                zero.onclick = () => { if (!isCurrent()) return; input.value = '0'; sync(true); advance(); };
                const row = node('div','debt-answer-row'); row.append(zero,wrap); group.append(row);
            } else group.append(wrap);
            sync(input.value !== '');
        }
        group.append(error); return group;
    }
    function animateOnView(el, callback) {
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ||
            typeof window.IntersectionObserver !== 'function') return false;
        if (!animationObserver) animationObserver = new window.IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting || entry.intersectionRatio < .25) return;
                const run = pendingAnimations.get(entry.target);
                if (!run) return;
                pendingAnimations.delete(entry.target);
                animationObserver.unobserve(entry.target);
                run();
            });
        }, {threshold: .25, rootMargin: '-48px 0px 0px 0px'});
        pendingAnimations.set(el, callback);
        animationObserver.observe(el);
        return true;
    }
    function animateChart(plot) {
        if (animateOnView(plot, () => {
            plot.classList.remove('is-waiting');
            plot.classList.add('is-animated');
        })) plot.classList.add('is-waiting');
    }
    function moneyValue(yen, animate = true) {
        const target = Math.round(yen/1000)/10;
        const format = value => value.toLocaleString('ja-JP', {maximumFractionDigits:1});
        const p = node('p','result-value');
        const number = node('span','result-number',format(target));
        number.setAttribute('aria-hidden','true');
        const unit = node('small','','万円');
        unit.setAttribute('aria-hidden','true');
        p.setAttribute('aria-label',format(target)+'万円');
        p.append(number,unit);
        if (animate && target > 0 && typeof window.requestAnimationFrame === 'function') {
            const duration = 620;
            let start;
            function frame(now) {
                if (!p.isConnected) return;
                if (start === undefined) start = now;
                const progress = Math.max(0,Math.min(1,(now-start)/duration));
                const eased = 1-Math.pow(1-progress,3);
                number.textContent = format(Math.round(target*eased*10)/10);
                if (progress < 1) window.requestAnimationFrame(frame);
                else {
                    number.textContent = format(target);
                    p.classList.add('is-recorded');
                }
            }
            if (animateOnView(p, () => window.requestAnimationFrame(frame))) number.textContent = '0';
        }
        return p;
    }
    function detail(list,label,value) {
        const row = node('div','result-row');
        row.append(node('dt','',label),node('dd','',String(value)));
        list.append(row);
    }
    // ダッシュボードのチャートは試算済みの値だけを表示する。

    function dashboardCard(title, cls = '') {
        const card = node('section', 'result-card ' + cls);
        card.append(node('h3', '', title));
        return card;
    }
    // 同じ試算値を使い、収入→所得→課税所得の差引きを段階的に描く。
    function heading(title, description, eyebrow) {
        const el = node('div','screen-heading');
        if (eyebrow) el.append(node('p','eyebrow',eyebrow));
        el.append(node('h2','',title));
        if (description) el.append(node('p','',description));
        return el;
    }
    function calculate() {
        const data = {};
        let totalScore = 0;
        for (const id of state.path) {
            const q = questions[id], value = state.answers[id];
            if (q.type === 'number') data[q.key] = Number(numberText(value));
            else {
                const option = q.options.find(o => o.text === value);
                data[id] = value;
                if (option.score > 0) data[id + '_score'] = option.score;
                totalScore += option.score;
            }
        }
        const salary = data.annualSalary, loan = data.loanRemaining;
        const maxMultiplier = salary >= 1201 ? 12 : salary >= 801 ? 10 : 8;
        const taxMultiplier = salary >= 1801 ? .30 : salary >= 901 ? .25 : salary >= 696 ? .20 : .15;
        data.solidCredit = Math.max(0, salary * 9 - loan);
        data.maxCredit = Math.max(0, salary * maxMultiplier - loan);
        data.taxBenefitEstimate = { min: config.minTaxBenefit, max: Math.floor(salary * taxMultiplier) };
        data.scoreForFiltering = data.solidCredit + totalScore;
        data.totalScore = totalScore;
        data.botIdentifier = config.botIdentifier;
        return data;
    }
    function money(n) { return n.toLocaleString('ja-JP') + '万円'; }
    function external(label,url,cls='button button--primary') {
        const link = node('a',cls,label); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; return link;
    }
    function renderVideo(reason) {
        content.append(heading(copy.videoTitle, reason || copy.videoDescription, 'RECOMMENDED'));
        const card = node('section','result-cta step-sim-video');
        if (reason) card.append(node('p','',copy.videoDescription));
        card.append(external('無料動画視聴ページへ進む',config.videoUrl),node('p','','動画視聴はキャンペーン対象外です。'));
        content.append(card);
    }
    function renderResult(data) {
        content.append(heading('あなたの診断結果','入力条件に基づく参考試算です。','SIMULATION RESULT'));
        const grid = node('div','result-grid');
        const solid = dashboardCard('堅実低金利安定枠（参考試算）','metric-card credit-metric');
        solid.append(moneyValue(data.solidCredit * 10000),node('p','result-description','年収×9倍－借入残債（0万円を下限）'));
        grid.append(solid);
        const maximum = dashboardCard('信用力ポテンシャル最大活用枠（参考試算）','metric-card');
        const multiplier = data.annualSalary >= 1201 ? 12 : data.annualSalary >= 801 ? 10 : 8;
        maximum.append(moneyValue(data.maxCredit * 10000),node('p','result-description','年収×' + multiplier + '倍－借入残債（0万円を下限）'));
        if (data.maxCredit < data.solidCredit) maximum.append(node('p','chart-note','年収区分ごとの倍率を使用するため、上記の安定枠を下回る場合があります。'));
        const compare = node('div','step-sim-compare');
        const scale = Math.max(data.solidCredit,data.maxCredit,1);
        for (const [label,value] of [['安定枠',data.solidCredit],['最大活用枠',data.maxCredit]]) {
            const line = node('div');
            const row = node('div','tax-horizontal-label'); row.append(node('span','',label),node('strong','',money(value)));
            const track = node('div','credit-track'), bar = node('div','credit-available');
            bar.style.width = (value/scale*100) + '%'; track.append(bar); animateChart(track);
            line.append(row,track); compare.append(line);
        }
        maximum.append(compare); grid.append(maximum);
        const tax = dashboardCard('節税機会損失額（初年度の参考試算）','metric-card');
        const range = node('div','step-sim-range');
        const estimate = data.taxBenefitEstimate;
        // 元の計算値をGASに維持しつつ、逆転した範囲は画面に表示しない。
        if (estimate.max > estimate.min) range.append(moneyValue(estimate.min*10000),node('span','','～'));
        range.append(moneyValue(estimate.max*10000));
        tax.append(range,node('p','result-description','年収に応じた一定割合による概算です。実際の税額や節税額を算出したものではありません。'));
        grid.append(tax); content.append(grid);
        const total = data.maxCredit + estimate.max;
        const potential = dashboardCard('信用力・節税ポテンシャル（参考指標）','metric-card');
        potential.append(moneyValue(total * 10000),node('p','result-description','最大活用枠と初年度の節税参考額の単純合計です。保有資産額や投資利益を示すものではありません。'));
        grid.append(potential);
        const cta = node('section','result-cta');
        cta.append(node('h3','','コンサルタントとの個別相談'),node('p','', (total >= config.hyperThreshold ? '部長クラス' : 'ベテラン') + 'のコンサルタントが担当いたします。専門スタッフが電話でヒアリングいたします。'));
        if (config.campaignActive) cta.append(node('span','step-sim-campaign',copy.campaign));
        cta.append(external('専門家へ個別相談を予約する',config.consultUrl),external('まずは無料動画を視聴する（キャンペーン対象外）',config.videoUrl,'button button--secondary step-sim-secondary'));
        content.append(cta,node('p','result-notice',config.disclaimer));
    }
    function renderProgress() {
        const bar = byId('sim-steps'); bar.replaceChildren(); bar.hidden = state.screen !== 'diagnosis';
        if (bar.hidden) return;
        // 最初の選択とその補足質問を同一STEPとし、分岐による総数の変化を防ぐ。
        const i = Math.max(0,['start','Q1_age','Q2_salary','Q3_loan','Q4_experience','Q5_barrier'].indexOf(current()));
        for (let n=0;n<6;n++) {
            const li = node('li','step-item'+(n===i?' active':n<i?' completed':''));
            if (n===i) li.setAttribute('aria-current','step');
            li.append(node('span','step-label','STEP'+(n+1)),node('span','step-circle',n<i?'✓':'')); bar.append(li);
        }
    }
    function renderFooter() {
        const footer = byId('sim-footer'), config = copy.footer;
        const expanded = state.screen !== 'diagnosis';
        if (footer.dataset.expanded === String(expanded)) return;
        footer.dataset.expanded = String(expanded);
        const body = node('div','sim-footer-content');
        body.append(node('p','sim-footer-company',config.company));
        if (expanded) {
            body.append(node('address','sim-footer-address',config.address));
            const licenses = node('p','sim-footer-licenses');
            config.licenses.forEach(line => licenses.append(node('span','',line)));
            body.append(licenses);
        }
        body.append(node('small','sim-footer-copyright',config.copyright));
        footer.replaceChildren(body);
    }
    function render() {
        cancelAutoAdvance(); revision++;
        animationObserver?.disconnect(); pendingAnimations.clear();
        content.replaceChildren(); fields.replaceChildren(); showError(submitError);
        byId('sim-main').dataset.screen = state.screen;
        const banner = byId('sim-banner'); banner.replaceChildren();
        const first = state.screen === 'diagnosis' && current() === 'start';
        if (first) {
            const image = node('img','banner-image'); image.src=config.banner; image.alt='資料請求・ご面談でデジタルギフトプレゼント';
            banner.append(image);
            content.append(node('p','step-sim-intro','Google様限定の戦略的資産形成プログラム'));
        }
        disclaimer.hidden = !first; renderProgress(); renderFooter();
        form.hidden = state.screen !== 'diagnosis';
        if (!form.hidden) {
            prev.hidden = state.path.length === 1; prev.textContent = copy.back;
            next.hidden = current() === 'start' || current().startsWith('Q0_');
            next.textContent = current() === 'Q5_barrier' ? copy.calculate : copy.next;
            fields.append(drawQuestion(current())); refreshButton();
        }
        window.scrollTo({top:0,behavior:'instant'});
        // DOMへの追加後、ユーザー操作と同じイベント内でフォーカスする。
        if (!form.hidden && questions[current()].type === 'number') {
            const input = fields.querySelector('input[data-kind="number"]');
            if (input) {
                input.focus({ preventScroll: true });
                if (input.value) input.setSelectionRange(input.value.length, input.value.length);
            }
        }
    }
    async function sendData(data) {
        if (state.sent) return;
        state.sent = true;
        // 既存のSalesforce向けGASに元フォームと同じJSONキーで1度だけ送信。
        try {
            await fetch(config.gasUrl,{method:'POST',mode:'no-cors',cache:'no-cache',headers:{'Content-Type':'text/plain;charset=UTF-8'},redirect:'follow',body:JSON.stringify(data)});
        } catch (error) {
            console.error('診断データの送信リクエストに失敗しました。', error);
            content.append(node('p','result-notice','診断情報の送信結果を確認できませんでした。個別相談の際は診断内容を担当者にお伝えください。'));
        }
    }
    function advance() {
        cancelAutoAdvance();
        if (state.screen !== 'diagnosis') return;
        const id = current(), q = questions[id], value = state.answers[id];
        if (!valid(q,value)) { showError(submitError,copy.invalid); return; }
        const target = q.type === 'choice' ? q.options.find(o => o.text === value).next : q.next;
        if (target === 'end_video') {
            // 元フォーム同様、途中の動画分岐では送信しない。
            state.screen = 'video'; render(); renderVideo(); return;
        }
        if (target === 'result') {
            const data = calculate();
            const low = data.annualSalary < config.minAnnualSalary || data.solidCredit < config.coreThreshold;
            state.screen = low ? 'video' : 'result'; render();
            if (low) renderVideo(data.annualSalary < config.minAnnualSalary ? '年収600万円未満の場合、まずは動画での学習をおすすめしております。' : '診断の結果、まずは動画での学習をおすすめしております。');
            else renderResult(data);
            void sendData(data); return;
        }
        state.path.push(target); render();
    }
    next.onclick = advance;
    prev.addEventListener('pointerdown', cancelAutoAdvance);
    prev.onclick = () => {
        if (state.screen !== 'diagnosis' || state.path.length < 2) return;
        // 戻った回答も保持する。分岐を変更したときは旧分岐の回答を破棄。
        state.path.pop(); render();
    };
    form.addEventListener('submit', e => { e.preventDefault(); if (!next.disabled && state.screen === 'diagnosis') next.click(); });
    disclaimer.append(node('h3','','免責事項'),node('p','',config.disclaimer));
    render();
})();
