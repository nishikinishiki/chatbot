// ステップ型フォーム専用。既存のチャットボットの main.js / ui.js は読み込まない。
const state = {
    currentSessionId: '',
    currentFlow: 'initial',
    userResponses: {},
    additionalUserResponses: {},
    utmParameters: {},
    gaStepCounter: 0
};

// 既存 common の URL 判定・UTM・入力整形・回答計測と同じ仕様。
function getDynamicAssetUrl(defaultUrl, assetMap) {
    if (!assetMap) return defaultUrl || null;

    // ① URLパスによる判定（完全一致）
    const path = window.location.pathname
        .replace(/\/index\.html$/i, '')
        .replace(/\/+$/, '') || '/';

    if (Object.prototype.hasOwnProperty.call(assetMap, path)) {
        return assetMap[path];
    }

    // ② 既存のUTMパラメータによる判定
    const source = state.utmParameters['utm_source'] || '';
    const campaign = state.utmParameters['utm_campaign'] || '';

    for (const key in assetMap) {
        // URLパス用の設定はUTM判定の対象外
        if (key.startsWith('/')) continue;

        if (key.includes('&&')) {
            const [sourceKey, campaignKey] = key.split('&&').map(s => s.trim());
            if (source.includes(sourceKey) && campaign.includes(campaignKey)) {
                return assetMap[key];
            }
        }
        else {
            const targetParams = ['utm_campaign', 'utm_source'];
            for (const param of targetParams) {
                const paramValue = state.utmParameters[param];
                if (paramValue && paramValue.includes(key)) {
                    return assetMap[key];
                }
            }
        }
    }

    // ③ デフォルト
    return defaultUrl || null;
}

function getUtmParameters(urlParams) {
    const utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'yclid', 'fbclid'];
    utmKeys.forEach(key => {
        if (urlParams.has(key)) state.utmParameters[key] = urlParams.get(key);
    });
}

function generateSessionId() {
    return Date.now().toString(36) + Math.random().toString(36).substring(2, 15);
}

function formatInputValue(value, type, key) {
    let val = value;

    // 1. 全角英数記号を半角に変換 (電話番号・メール)
    if (type === 'tel' || type === 'email' || key === 'email_address') {
        val = val.replace(/[Ａ-Ｚａ-ｚ０-９]/g, s => String.fromCharCode(s.charCodeAt(0) - 0xFEE0));
    }

    // 2. ハイフンやスペースを除去 & +81 を 0 に自動変換 (電話番号)
    if (type === 'tel') {
        // ハイフンや各種スペースを除去
        val = val.replace(/[ー－‐\-\s]/g, '');

        // +81 始まりを 0 に置換
        if (val.startsWith('+81')) {
            val = '0' + val.slice(3);
        } else if (val.startsWith('81') && val.length >= 12) {
            // プラス記号が欠落して「8190...」となった場合へのケア
            val = '0' + val.slice(2);
        }
    }

    // 3. 半角カナ・ひらがな・半角スペースを全角に揃える (フリガナ)
    //    NFKC は全角スペースを半角に戻してしまうので、スペースの全角化は最後に行う
    if (key && key.includes('kana')) {
        val = val.normalize('NFKC')
            .replace(/[ぁ-ん]/g, s => String.fromCharCode(s.charCodeAt(0) + 0x60))
            .replace(/ /g, '　');
    }

    return val;
}

function sendGaEvent(question, answerValue) {
    if (!window.dataLayer) return;
    state.gaStepCounter++;
    window.dataLayer.push({
        'event': 'question_answered',
        'form_variant': window.location.pathname,
        'step_number': state.gaStepCounter,
        'question_id': question.id.toString(),
        'question_item': question.item,
        'answer_value': answerValue
    });
}

document.addEventListener('DOMContentLoaded', () => {
    const byId = id => document.getElementById(id);
    const form = byId('investment-form');
    const fields = byId('step-fields');
    const bar = byId('step-bar');
    const next = byId('btn-next');
    const prev = byId('btn-prev');
    const nav = byId('step-nav');
    const submitError = byId('submit-error');
    const modal = byId('gift-terms-modal');
    const phaseMessage = byId('phase-message');
    const drafts = new Map();
    const reported = new Map();
    let currentIndex = 0;
    let currentGroup = [];
    let busy = false;
    let initialSent = false;
    let additionalSent = false;
    let lastFocused = null;
    let controls = new Map();
    let bannerMode = null;
    let phaseMessageMode = null;

    getUtmParameters(new URLSearchParams(window.location.search));
    Object.assign(state.userResponses, state.utmParameters);
    state.currentSessionId = generateSessionId();

    function node(tag, cls, text) {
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

    function responses() {
        return state.currentFlow === 'initial' ? state.userResponses : state.additionalUserResponses;
    }

    function questions() {
        return state.currentFlow === 'initial' ? initialQuestions : additionalQuestions;
    }

    function resolveText(value) {
        return typeof value === 'function' ? value(state.utmParameters) : value;
    }

    function content(el, value, html = false) {
        // HTML はリポジトリ内の信頼済み質問定義のみ。ユーザー入力には使用しない。
        if (html) el.innerHTML = value || '';
        else el.textContent = value || '';
    }

    function draftKey(q) { return state.currentFlow + ':' + q.id; }
    function activeQuestion(q, values) {
        return !(q.condition && values[q.condition.key] !== q.condition.value)
            && !(typeof q.shouldSkip === 'function' && q.shouldSkip(state.utmParameters));
    }

    function stored(q, values = responses()) {
        if (q.answer_method === 'text-pair') return q.inputs.map(input => values[input.key] || '');
        if (q.answer_method === 'time-table') return { date: values[q.keys.date] || '', time: values[q.keys.time] || '' };
        if (q.answer_method === 'multi-choice') return values[q.key] ? values[q.key].split(';') : [];
        return values[q.key] ?? '';
    }

    function read(q) {
        return drafts.has(draftKey(q)) ? drafts.get(draftKey(q)) : stored(q);
    }

    function writeValue(q, value, target) {
        if (q.answer_method === 'text-pair') q.inputs.forEach((input, i) => { target[input.key] = value[i]; });
        else if (q.answer_method === 'time-table') {
            target[q.keys.date] = value.date;
            target[q.keys.time] = value.time;
        } else if (q.answer_method === 'multi-choice') target[q.key] = value.join(';');
        else if (q.key) target[q.key] = value;
    }

    function removeValue(q, target) {
        if (q.answer_method === 'text-pair') q.inputs.forEach(input => delete target[input.key]);
        else if (q.answer_method === 'time-table') { delete target[q.keys.date]; delete target[q.keys.time]; }
        else if (q.key) delete target[q.key];
    }

    // 選択した日時など、まだ「次へ」を押していない入力も分岐の判定に利用する。
    function effectiveResponses() {
        const result = { ...responses() };
        questions().forEach(q => {
            if (!activeQuestion(q, result)) removeValue(q, result);
            else if (drafts.has(draftKey(q))) writeValue(q, read(q), result);
        });
        return result;
    }

    function visibleOptions(q) {
        return (q.options || []).filter(o => typeof o.isVisible !== 'function' || o.isVisible(state.utmParameters))
            .map(o => typeof o === 'object' ? o : { label: o, value: o });
    }

    function getGroups() {
        const groups = [];
        const configured = STEP_GROUPS[state.currentFlow] || [];
        const values = effectiveResponses();
        questions().filter(q => activeQuestion(q, values)).forEach(q => {
            const groupIndex = configured.findIndex(group => group.includes(q.id));
            const key = groupIndex < 0 ? 'question:' + q.id : 'group:' + groupIndex;
            // 質問定義の順序を維持して、連続する質問を同じステップにまとめる。
            const previous = groups[groups.length - 1];
            if (previous && previous.key === key) previous.items.push(q);
            else groups.push({ key, items: [q] });
        });
        return groups;
    }

    function normalValue(q, value) {
        if (q.answer_method === 'text-pair') return q.inputs.map((input, i) =>
            formatInputValue(String(value[i] || ''), input.type, input.key).trim());
        if (['text', 'tel', 'email'].includes(q.answer_method))
            return formatInputValue(String(value || ''), q.type || q.answer_method, q.key).trim();
        return value;
    }

    function valid(q) {
        const v = normalValue(q, read(q));
        if (q.answer_method === 'text-pair') return !!q.combinedValidation(...v);
        if (q.answer_method === 'time-table' && (!v.date || !v.time)) return false;
        if (q.answer_method === 'single-choice' && !visibleOptions(q).some(o => o.value === v)) return false;
        if (q.answer_method === 'multi-choice' && (!Array.isArray(v) || v.some(x => !visibleOptions(q).some(o => o.value === x)))) return false;
        return typeof q.validation === 'function' ? !!q.validation(v) : !!v;
    }

    function setError(q, show) {
        const ctl = controls.get(q.id);
        if (!ctl) return;
        const invalid = show && !valid(q);
        ctl.error.textContent = invalid ? (q.combinedErrorMessage || q.errorMessage || '入力内容をご確認ください。') : '';
        ctl.error.style.display = invalid ? 'block' : 'none';
        ctl.group.querySelectorAll('input, .choice-btn-group').forEach(el => el.classList.toggle('is-error', invalid));
        ctl.group.setAttribute('aria-invalid', String(invalid));
    }

    function refreshButton() {
        next.disabled = busy || !currentGroup.every(valid);
        prev.disabled = busy;
    }

    function setDraft(q, value, { redraw = false } = {}) {
        drafts.set(draftKey(q), value);
        // 分岐が消えた場合、回答済みの「その他の時間」等も削除する。
        const values = effectiveResponses();
        questions().forEach(item => {
            if (!activeQuestion(item, values)) {
                removeValue(item, responses());
                drafts.delete(draftKey(item));
                reported.delete(draftKey(item));
            }
        });
        if (redraw) renderStep(false);
        else { setError(q, false); refreshButton(); }
    }

    function makeInput(q, conf, group, i = null) {
        const id = 'answer-' + q.id + (i === null ? '' : '-' + i);
        const input = node('input');
        input.id = id;
        input.type = conf.type || 'text';
        input.name = conf.key;
        input.placeholder = conf.placeholder || '';
        input.autocomplete = conf.autocomplete || 'on';
        input.required = true;
        input.setAttribute('aria-label', conf.label || q.item || q.id);
        input.setAttribute('aria-describedby', 'error-' + q.id);
        input.value = i === null ? read(q) : read(q)[i];
        let composing = false;
        const update = (normalize = false) => {
            const value = normalize ? formatInputValue(input.value, input.type, conf.key).trim() : input.value;
            if (normalize) input.value = value;
            if (i === null) setDraft(q, value);
            else {
                const values = [...read(q)];
                values[i] = value;
                setDraft(q, values);
            }
        };
        input.addEventListener('compositionstart', () => { composing = true; });
        input.addEventListener('compositionend', () => { composing = false; update(); });
        input.addEventListener('input', () => { if (!composing) update(); });
        input.addEventListener('change', () => { if (!composing) update(); });
        input.addEventListener('blur', () => { if (!composing) { update(true); setError(q, true); } });
        if (conf.label && q.showInputLabels !== false) {
            const label = node('label', 'field-label', conf.label);
            label.htmlFor = id;
            group.append(label);
        }
        group.append(input);
    }

    function drawChoices(q, group) {
        const options = visibleOptions(q);
        const multi = q.answer_method === 'multi-choice';
        const card = q.choiceStyle === 'card';
        const twoColumns = q.columns === 2 || (q.columns !== 1 && options.length > 3);
        const wrap = node('div', 'choice-btn-group' + (twoColumns ? ' cols-2' : '') + (card ? ' row-2' : ''));
        wrap.setAttribute('role', 'group');
        wrap.setAttribute('aria-label', q.item || q.id);
        // 複数のラベルが同一の送信値を持つ職業等でも、選んだボタンだけを着色する。
        const selectionKey = draftKey(q) + ':label';
        let selectedLabel = drafts.get(selectionKey) || options.find(o => o.value === read(q))?.label;
        const buttons = [];
        const update = () => buttons.forEach(({ el, opt }) => {
            const selected = multi ? read(q).includes(opt.value) : selectedLabel === opt.label;
            el.classList.toggle('is-selected', selected);
            el.setAttribute('aria-pressed', String(selected));
        });
        options.forEach(opt => {
            const el = button('choice-btn' + (card ? ' choice-btn--card' : ''), '');
            if (opt.icon) {
                const icon = node('span', 'choice-icon');
                icon.setAttribute('aria-hidden', 'true');
                content(icon, opt.icon, true);
                el.append(icon);
            }
            const label = node('span', 'choice-text');
            content(label, opt.label, true);
            el.append(label);
            buttons.push({ el, opt });
            el.onclick = () => {
                if (busy) return;
                if (multi) {
                    const v = new Set(read(q));
                    if (v.has(opt.value)) v.delete(opt.value); else v.add(opt.value);
                    setDraft(q, [...v]);
                } else {
                    selectedLabel = opt.label;
                    drafts.set(selectionKey, selectedLabel);
                    setDraft(q, opt.value);
                }
                update();
                if (!multi && STEP_AUTO_ADVANCE_FIRST && state.currentFlow === 'initial' &&
                    currentIndex === 0 && currentGroup.length === 1 && valid(q)) advance();
            };
            wrap.append(el);
        });
        update();
        group.append(wrap);
    }

    function drawTimeTable(q, group) {
        const container = node('div', 'time-table-container');
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const chosen = read(q);
        let start = new Date(today);
        if (chosen.date) {
            const parts = chosen.date.split('/').map(Number);
            const selectedDay = new Date(parts[0], parts[1] - 1, parts[2]);
            if (selectedDay >= today) start.setDate(today.getDate() + Math.floor(Math.round((selectedDay - today) / 86400000) / 7) * 7);
        }
        function render() {
            container.replaceChildren();
            const header = node('div', 'time-table-header');
            const back = button('btn btn-secondary time-table-nav', '<');
            const forward = button('btn btn-secondary time-table-nav', '>');
            back.setAttribute('aria-label', '前の7日間');
            forward.setAttribute('aria-label', '次の7日間');
            back.disabled = start <= today;
            back.onclick = () => { start.setDate(start.getDate() - 7); render(); };
            forward.onclick = () => { start.setDate(start.getDate() + 7); render(); };
            header.append(back, node('span', '', start.getFullYear() + '年 ' + (start.getMonth() + 1) + '月'), forward);
            container.append(header);
            const table = node('table', 'time-table');
            const head = table.createTHead().insertRow();
            head.append(node('th'));
            const dates = [];
            for (let i = 0; i < 7; i++) {
                const d = new Date(start); d.setDate(d.getDate() + i); dates.push(d);
                const th = node('th', d.getDay() === 0 ? 'sunday' : d.getDay() === 6 ? 'saturday' : '');
                th.append(document.createTextNode(String(d.getDate())), node('br'), document.createTextNode('(' + '日月火水木金土'[d.getDay()] + ')'));
                head.append(th);
            }
            const body = table.createTBody();
            q.timeSlots.forEach(slot => {
                const row = body.insertRow();
                row.insertCell().textContent = slot.label;
                dates.forEach(d => {
                    const cell = row.insertCell();
                    const date = d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0');
                    const past = d < today || (d.getTime() === today.getTime() && new Date().getHours() >= parseInt(slot.value));
                    const el = button('choice-btn time-slot', past ? '×' : '○');
                    el.disabled = past;
                    el.setAttribute('aria-label', date + ' ' + slot.label);
                    const selected = read(q).date === date && read(q).time === slot.value;
                    el.classList.toggle('is-selected', selected);
                    el.setAttribute('aria-pressed', String(selected));
                    el.onclick = () => {
                        const before = read(q).time;
                        const conditional = questions().some(item => item.condition?.key === q.keys.time &&
                            ((before === item.condition.value) !== (slot.value === item.condition.value)));
                        setDraft(q, { date, time: slot.value }, { redraw: conditional });
                        if (!conditional) render();
                    };
                    cell.append(el);
                });
            });
            container.append(table);
        }
        render();
        group.append(container);
    }

    function drawConsent(group) {
        const q = STEP_CONSENT;
        const consent = node('p', 'page-lead step-submit-lead');
        const link = node('a', '', q.privacy_policy_link_text);
        link.href = q.privacy_policy_url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        const terms = button('inline-link-btn', '進呈条件の詳細');
        terms.onclick = openGiftTermsModal;
        consent.append(document.createTextNode('ご入力内容・'), link, document.createTextNode('・'), terms,
            document.createTextNode('をご確認のうえ、「' + q.submit_button_text + '」を押してください。'));
        group.append(consent);
    }

    function drawQuestion(q) {
        const type = q.answer_method;
        const cls = 'form-group' + (type === 'text-pair' ? ' name-group' : ['text','tel','email'].includes(type) ? ' contact-field' : q.id === 'digital_gift_choice' ? ' gift-group' : '');
        const group = node('div', cls);
        group.dataset.questionId = q.id;
        if (q.pre_message) {
            const pre = node('p', 'question-pre');
            content(pre, resolveText(q.pre_message), q.isHtmlPreMessage !== false);
            group.append(pre);
        }
        if (q.question) {
            const title = node('h2', 'question-title');
            content(title, resolveText(q.question), !!q.isHtmlQuestion);
            group.append(title);
        }
        if (type === 'single-choice' || type === 'multi-choice') drawChoices(q, group);
        else if (type === 'text-pair') {
            const row = node('div', 'form-row');
            q.inputs.forEach((conf, i) => {
                const col = node('div', 'form-group');
                makeInput(q, conf, col, i); row.append(col);
            });
            group.append(row);
        } else if (['text','tel','email'].includes(type)) makeInput(q, { ...q, type: q.type || (type === 'text' ? 'text' : type) }, group);
        else if (type === 'time-table') drawTimeTable(q, group);
        else throw new Error('未対応の回答形式: ' + type);
        const error = node('div', 'error-text-message');
        error.id = 'error-' + q.id;
        error.setAttribute('role', 'alert');
        group.append(error);
        controls.set(q.id, { group, error });
        return group;
    }

    function updateStepIndicator(allCompleted = false) {
        bar.hidden = state.currentFlow !== 'initial' || allCompleted;
        bar.replaceChildren();
        if (bar.hidden) return;
        getGroups().forEach((g, i) => {
            const completed = allCompleted || i < currentIndex;
            const active = !allCompleted && i === currentIndex;
            const li = node('li', 'step-item' + (completed ? ' completed' : active ? ' active' : ''));
            li.setAttribute('aria-label', 'STEP' + (i + 1) + ' ' + g.items.map(q => q.item).join('・'));
            if (active) li.setAttribute('aria-current', 'step');
            const circle = node('span', 'step-circle', completed ? '✓' : '');
            circle.setAttribute('aria-hidden', 'true');
            li.append(circle, node('span', 'step-label', 'STEP' + (i + 1)));
            bar.append(li);
        });
    }

    function renderStep(scroll = true) {
        const groups = getGroups();
        if (!groups.length) { finishFlow(); return; }
        currentIndex = Math.max(0, Math.min(currentIndex, groups.length - 1));
        currentGroup = groups[currentIndex].items;
        controls = new Map();
        fields.replaceChildren();
        const panel = node('div', 'form-step active');
        panel.dataset.step = String(currentIndex + 1);
        currentGroup.forEach(q => panel.append(drawQuestion(q)));
        const last = currentIndex === groups.length - 1;
        const initial = state.currentFlow === 'initial';
        if (initial && last) drawConsent(panel);
        fields.append(panel);
        nav.classList.toggle('is-submit', last);
        next.classList.toggle('btn-next', !last);
        next.style.flex = '1';
        next.textContent = last ? (initial ? STEP_CONSENT.submit_button_text : '回答を送信する') : '次へ >';
        prev.hidden = currentIndex === 0;
        // 最初の単一選択は zz と同様に自動遷移し、余分な操作を求めない。
        nav.hidden = initial && !last && currentIndex === 0 && STEP_AUTO_ADVANCE_FIRST &&
            currentGroup.length === 1 && currentGroup[0].answer_method === 'single-choice';
        submitError.style.display = 'none';
        renderBanner();
        updatePhaseMessage();
        updateStepIndicator();
        refreshButton();
        if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function report(q, value) {
        const signature = JSON.stringify(value);
        if (reported.get(draftKey(q)) === signature) return;
        let gaValue = value;
        if (q.answer_method === 'text-pair' || ['tel','email'].includes(q.type || q.answer_method)) gaValue = '[REDACTED]';
        else if (q.answer_method === 'multi-choice') gaValue = value.join(';');
        else if (q.answer_method === 'time-table') gaValue = undefined;
        else if (q.id === STEP_CONSENT.id) gaValue = 'true';
        sendGaEvent(q, gaValue);
        reported.set(draftKey(q), signature);
    }

    function commitGroup() {
        if (!currentGroup.every(valid)) {
            currentGroup.forEach(q => setError(q, true));
            const first = currentGroup.find(q => !valid(q));
            controls.get(first?.id)?.group.querySelector('input, button')?.focus();
            return false;
        }
        currentGroup.forEach(q => {
            const v = normalValue(q, read(q));
            drafts.set(draftKey(q), v);
            writeValue(q, v, responses());
            report(q, v);
        });
        return true;
    }

    function validateAll() {
        const groups = getGroups();
        const invalidIndex = groups.findIndex(g => !g.items.every(valid));
        if (invalidIndex < 0) return true;
        currentIndex = invalidIndex;
        renderStep();
        currentGroup.forEach(q => setError(q, true));
        return false;
    }

    async function advance() {
        if (busy || initialSent && state.currentFlow === 'initial' || additionalSent && state.currentFlow === 'additional') return;
        if (!commitGroup()) return;
        if (currentIndex === getGroups().length - 1) {
            if (!validateAll()) return;
            if (state.currentFlow === 'initial') {
                state.userResponses[STEP_CONSENT.key] = true;
                report(STEP_CONSENT, true);
            }
            await finishFlow();
        } else {
            currentIndex++;
            renderStep();
        }
    }

    function openGiftTermsModal() {
        lastFocused = document.activeElement;
        byId('gift-terms-body').innerHTML = GIFT_TERMS_CONFIG.popup_content;
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('modal-open');
        byId('ok-gift-terms-modal').focus();
    }
    function closeGiftTermsModal() {
        if (!modal.classList.contains('is-open')) return;
        modal.classList.remove('is-open');
        modal.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('modal-open');
        lastFocused?.focus();
        lastFocused = null;
    }
    byId('ok-gift-terms-modal').onclick = closeGiftTermsModal;
    modal.addEventListener('click', e => { if (e.target === modal) closeGiftTermsModal(); });
    document.addEventListener('keydown', e => {
        if (!modal.classList.contains('is-open')) return;
        if (e.key === 'Escape') { e.preventDefault(); closeGiftTermsModal(); }
        if (e.key === 'Tab') {
            const items = Array.from(modal.querySelectorAll('a[href],button:not(:disabled),[tabindex="0"]'));
            if (!items.length) return;
            if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items[items.length-1].focus(); }
            else if (!e.shiftKey && document.activeElement === items[items.length-1]) { e.preventDefault(); items[0].focus(); }
        }
    });

    function renderBanner() {
        const firstStep = state.currentFlow === 'initial' && currentIndex === 0;
        const mode = firstStep ? 'first' : 'later';
        // 同じバナーのステップ間では画像・動画を再生成しない。
        if (bannerMode === mode) return;
        bannerMode = mode;
        const wrap = byId('step-banner');
        wrap.replaceChildren();
        const urls = firstStep
            ? getDynamicAssetUrl(BANNER_DEFAULT, BANNER_CAMPAIGN)
            : getDynamicAssetUrl(BANNER_STEP_DEFAULT, BANNER_STEP_CAMPAIGN);
        (Array.isArray(urls) ? urls : [urls]).filter(Boolean).forEach(url => {
            const video = url.toLowerCase().endsWith('.mp4');
            const el = node(video ? 'video' : 'img', 'eye-catch-img');
            el.src = url;
            if (video) { el.autoplay = true; el.loop = true; el.muted = true; el.playsInline = true; }
            else el.alt = 'キャンペーンバナー';
            el.onerror = () => el.remove();
            wrap.append(el);
        });
        if (firstStep) {
            const terms = node('p', 'page-lead banner-terms');
            const link = button('inline-link-btn', GIFT_TERMS_CONFIG.link_text_clickable);
            link.onclick = openGiftTermsModal;
            terms.append(document.createTextNode(GIFT_TERMS_CONFIG.link_text_prefix), link);
            wrap.append(terms);
        }
    }

    function updatePhaseMessage(completed = false) {
        const mode = completed ? 'none'
            : state.currentFlow === 'initial' ? 'welcome'
            : currentIndex === 0 ? 'initial_complete' : 'none';
        if (phaseMessageMode === mode) return;
        phaseMessageMode = mode;
        renderMessages(phaseMessage, mode === 'none' ? [] : SYSTEM_MESSAGES[mode]);
    }

    function renderMessages(container, messages) {
        container.replaceChildren();
        (messages || []).forEach(msg => {
            if (msg.isEbookBtn) {
                const a = node('a', 'btn btn-primary ebook-link', msg.text);
                a.href = 'https://library.jpreturns.com/' + window.location.search;
                a.target = '_blank'; a.rel = 'noopener noreferrer';
                container.append(a);
            } else {
                const p = node('p');
                content(p, msg.text, !!msg.isHtml);
                container.append(p);
            }
        });
    }

    function buildPayload(isAdditional) {
        const payload = { ...(isAdditional ? state.additionalUserResponses : state.userResponses), 'Session ID': state.currentSessionId };
        const sourceMatch = window.location.pathname.match(/^\/tob\/(casm|cyberace|google|salesforce|docusign|quanz|cybozu)(?:\/|$)/);
        if (sourceMatch) payload.utm_source = sourceMatch[1];
        if (isAdditional) payload.isAdditionalData = true;
        return payload;
    }

    function reportConversion() {
        if (window.LeadAnalytics) window.LeadAnalytics.pushLeadAttributes({
            userResponses: state.userResponses,
            utmParameters: state.utmParameters,
            formVariant: window.location.pathname
        });
        if (!window.dataLayer) return;
        const { email_address, phone_number, last_name, first_name } = state.userResponses;
        let modifiedPhoneNumber = '';
        let formattedPhoneNumber = '';
        if (phone_number && typeof phone_number === 'string') {
            modifiedPhoneNumber = phone_number.substring(3);
            formattedPhoneNumber = phone_number.startsWith('0') ? '+81' + phone_number.substring(1) : '+81' + phone_number;
        }
        window.dataLayer.push({
            event: 'chat_form_submission_success',
            user_data: { email: email_address, phone_number: formattedPhoneNumber, address: { last_name, first_name } },
            modified_phone: modifiedPhoneNumber
        });
    }

    async function finishFlow() {
        const isAdditional = state.currentFlow === 'additional';
        if (busy || (isAdditional ? additionalSent : initialSent)) return;
        if (isAdditional && !questions().some(q => activeQuestion(q, effectiveResponses()))) {
            additionalSent = true;
            showThanks();
            return;
        }
        busy = true;
        const originalText = next.textContent;
        next.textContent = '送信中...';
        refreshButton();
        // 通信中の入力変更・戻る操作を禁止する。
        fields.inert = true;
        submitError.style.display = 'none';
        try {
            const url = getDynamicAssetUrl(GAS_WEB_APP_URL_DEFAULT, GAS_WEB_APP_URL_CAMPAIGN);
            await fetch(url, {
                method: 'POST', mode: 'no-cors', cache: 'no-cache',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(buildPayload(isAdditional))
            });
            // no-cors のため、ここではネットワーク送信の完了のみ確認できる。
        } catch (error) {
            console.error('フォームの通信エラー:', error);
            submitError.textContent = (SYSTEM_MESSAGES.error || []).map(msg => msg.text).join(' ');
            submitError.style.display = 'block';
            return;
        } finally {
            busy = false;
            fields.inert = false;
            next.textContent = originalText;
            refreshButton();
        }
        if (isAdditional) {
            additionalSent = true;
            showThanks();
        } else {
            initialSent = true;
            try { reportConversion(); } catch (error) { console.error('計測エラー:', error); }
            state.currentFlow = 'additional';
            currentIndex = 0;
            if (getGroups().length) renderStep();
            else showThanks();
        }
    }

    function showThanks() {
        updatePhaseMessage(true);
        updateStepIndicator(true);
        byId('page-input').classList.remove('active');
        byId('page-thanks').classList.add('active');
        renderMessages(byId('final-message'), SYSTEM_MESSAGES.final_complete);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    next.addEventListener('click', advance);
    prev.addEventListener('click', () => {
        if (!busy && currentIndex > 0) { currentIndex--; renderStep(); }
    });
    form.addEventListener('submit', e => { e.preventDefault(); });
    form.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.target.tagName !== 'INPUT') return;
        e.preventDefault();
        const inputs = Array.from(fields.querySelectorAll('input'));
        const index = inputs.indexOf(e.target);
        e.target.blur();
        if (index >= 0 && index < inputs.length - 1) inputs[index + 1].focus();
        else if (!next.disabled) next.focus();
    });
    renderStep(false);
});
