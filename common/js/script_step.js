// ステップ型フォーム専用。既存のチャットボットの main.js / ui.js は読み込まない。
// preview が存在する限り、未知の値も含めて送信・計測を停止する。
const STEP_PREVIEW_PARAMS = new URLSearchParams(window.location.search);
const STEP_PREVIEW_ENABLED = STEP_PREVIEW_PARAMS.has('preview');
const STEP_PREVIEW_TARGET = STEP_PREVIEW_PARAMS.get('preview') || 'step1';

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
    if (STEP_PREVIEW_ENABLED || !window.dataLayer) return;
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
    let completedInitialGroups = [];
    let additionalSent = false;
    let lastFocused = null;
    let controls = new Map();
    let bannerMode = null;
    let phaseMessageMode = null;
    const bannerLayers = new Map();
    let bannerAnimation = null;
    let bannerRevision = 0;
    let buttonScrollTimer = null;
    let questionScrollTimer = null;
    let stopOtherInputTracking = null;
    let appointmentWeek = 0;
    const termsCache = new Map();
    let termsRevision = 0;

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
        if (q.answer_method === 'time-table') {
            if (!v.date || !q.timeSlots.some(slot => slot.value === v.time)) return false;
            const date = parseAppointmentDate(v.date);
            if (!date || !availableTime(date, v.time)) return false;
            if (duplicateAppointment(q, v)) return false;
        }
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

    function cancelButtonScroll() {
        if (buttonScrollTimer !== null) clearTimeout(buttonScrollTimer);
        buttonScrollTimer = null;
    }

    function scrollToElement(el, block = 'start') {
        if (!el) return;
        el.scrollIntoView({ block, behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
    }

    function cancelQuestionScroll() {
        if (questionScrollTimer !== null) clearTimeout(questionScrollTimer);
        questionScrollTimer = null;
    }

    // 選択式は回答直後、文字入力は確定（blur/Enter）後に未回答の質問へ移動する。
    function scrollToUnanswered(q) {
        if (state.currentFlow !== 'initial' || currentGroup.length < 2 || !valid(q)) return;
        const index = currentGroup.indexOf(q);
        if (index < 0) return;
        const target = [...currentGroup.slice(index + 1), ...currentGroup.slice(0, index)].find(item => !valid(item));
        if (!target) return;
        cancelButtonScroll();
        cancelQuestionScroll();
        const currentStep = currentIndex;
        questionScrollTimer = setTimeout(() => {
            questionScrollTimer = null;
            if (busy || currentStep !== currentIndex || state.currentFlow !== 'initial' ||
                modal.classList.contains('is-open') || valid(target)) return;
            // 別の入力欄をユーザーが既に操作している場合は、強制スクロールしない。
            if (document.activeElement?.tagName === 'INPUT') return;
            scrollToElement(controls.get(target.id)?.group);
        }, 120);
    }

    // iOSのソフトウェアキーボードのアニメーションによる表示領域の変化に追随する。
    function keepOtherInputVisible(input) {
        const viewport = window.visualViewport;
        let timer = null;
        let listening = false;
        const adjust = () => {
            timer = null;
            if (document.activeElement !== input || !input.isConnected) { stop(); return; }
            if (!viewport) {
                scrollToElement(input, 'center');
                return;
            }
            const inset = Math.max(0, window.innerHeight - viewport.height);
            document.body.style.setProperty('--step-keyboard-inset', (inset > 80 ? inset : 0) + 'px');
            const rect = input.getBoundingClientRect();
            const top = Math.max(viewport.offsetTop, document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0);
            const bottom = viewport.offsetTop + viewport.height;
            if (rect.bottom > bottom - 20 || rect.top < top + 12) {
                const delta = (rect.top + rect.bottom) / 2 - (top + bottom) / 2;
                window.scrollBy({ top: delta, behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
            }
        };
        const schedule = () => {
            if (timer !== null) clearTimeout(timer);
            timer = setTimeout(adjust, 90);
        };
        const stop = () => {
            if (timer !== null) clearTimeout(timer);
            timer = null;
            if (listening) viewport?.removeEventListener('resize', schedule);
            listening = false;
            if (stopOtherInputTracking === stop) {
                stopOtherInputTracking = null;
                document.body.style.removeProperty('--step-keyboard-inset');
            }
        };
        input.addEventListener('focus', () => {
            stopOtherInputTracking?.();
            stopOtherInputTracking = stop;
            cancelButtonScroll();
            if (viewport) {
                viewport.addEventListener('resize', schedule);
                listening = true;
            }
            schedule();
        });
        input.addEventListener('blur', stop);
    }

    function refreshButton(autoScroll = false) {
        const wasDisabled = next.disabled;
        next.disabled = busy || !currentGroup.every(valid);
        prev.disabled = busy;
        if (next.disabled || busy || nav.hidden) {
            cancelButtonScroll();
            return;
        }
        if (autoScroll && wasDisabled) {
            cancelButtonScroll();
            // 最後の入力から少し間を置き、入力中やステップ遷移時の不要な移動を防ぐ。
            buttonScrollTimer = setTimeout(() => {
                buttonScrollTimer = null;
                if (busy || nav.hidden || next.disabled || document.activeElement?.tagName === 'INPUT' || modal.classList.contains('is-open') || !currentGroup.every(valid) ||
                    !byId('page-input').classList.contains('active')) return;
                const rect = next.getBoundingClientRect();
                const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0;
                const viewportBottom = window.visualViewport
                    ? window.visualViewport.offsetTop + window.visualViewport.height
                    : window.innerHeight;
                if (rect.bottom > viewportBottom - 16 || rect.top < headerBottom) {
                    next.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
                }
            }, 400);
        }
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
        else { setError(q, false); refreshButton(true); }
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
        let validAtFocus = valid(q);
        input.addEventListener('focus', () => { validAtFocus = valid(q); cancelQuestionScroll(); cancelButtonScroll(); });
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
        input.addEventListener('blur', () => {
            if (composing) return;
            update(true);
            setError(q, true);
            if (!validAtFocus && valid(q)) {
                scrollToUnanswered(q);
                // 入力中にボタンが有効になった場合はキーボードが閉じた後に誘導。
                if (currentGroup.every(valid) && !nav.hidden) {
                    cancelButtonScroll();
                    buttonScrollTimer = setTimeout(() => {
                        buttonScrollTimer = null;
                        if (!busy && !next.disabled && document.activeElement?.tagName !== 'INPUT' &&
                            !modal.classList.contains('is-open')) scrollToElement(next, 'center');
                    }, 400);
                }
            }
        });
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
            if (opt.iconImage || opt.icon) {
                const icon = node('span', 'choice-icon');
                icon.setAttribute('aria-hidden', 'true');
                if (opt.iconImage) {
                    const image = node('img', 'choice-icon-image');
                    image.src = opt.iconImage;
                    image.alt = '';
                    icon.append(image);
                } else content(icon, opt.icon, true);
                el.append(icon);
            }
            const label = node('span', 'choice-text');
            content(label, opt.label, true);
            el.append(label);
            buttons.push({ el, opt });
            el.onclick = () => {
                if (busy) return;
                const wasValid = valid(q);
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
                else if (!wasValid && valid(q)) scrollToUnanswered(q);
            };
            wrap.append(el);
        });
        update();
        group.append(wrap);
    }

    // 日付と時間を別々に選択する、ステップ型専用の面談希望日時UI。
    const weekdays = '日月火水木金土';

    function appointmentToday() {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        return d;
    }

    function dayString(d) {
        return d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0');
    }

    function parseAppointmentDate(value) {
        const parts = String(value || '').split('/').map(Number);
        if (parts.length !== 3 || parts.some(n => !Number.isInteger(n))) return null;
        const date = new Date(parts[0], parts[1] - 1, parts[2]);
        return dayString(date) === value ? date : null;
    }

    function shortDate(date) {
        return (date.getMonth() + 1) + '月' + date.getDate() + '日';
    }

    function availableTime(date, time) {
        const today = appointmentToday();
        if (date < today) return false;
        if (date > today || time === 'その他の時間') return true;
        const hour = parseInt(time, 10);
        return Number.isFinite(hour) && new Date().getHours() < hour;
    }

    function appointmentPreferences() {
        return STEP_APPOINTMENT.preferences.map(pref => ({
            ...pref,
            dateQuestion: additionalQuestions.find(q => q.id === pref.dateId),
            otherQuestion: additionalQuestions.find(q => q.id === pref.otherId)
        }));
    }

    function duplicateAppointment(q, value) {
        const prefs = appointmentPreferences();
        const current = prefs.find(pref => pref.dateId === q.id);
        const other = prefs.find(pref => pref.dateId !== q.id);
        if (!current || !other || !value.date || !value.time) return false;
        const otherValue = read(other.dateQuestion);
        if (value.date !== otherValue.date || value.time !== otherValue.time) return false;
        if (value.time !== 'その他の時間') return true;
        const a = String(read(current.otherQuestion) || '').trim().normalize('NFKC');
        const b = String(read(other.otherQuestion) || '').trim().normalize('NFKC');
        return !!a && !!b && a === b;
    }

    function drawAppointmentPicker(panel) {
        const prefs = appointmentPreferences();
        let preferredIndex = null;
        const group = node('section', 'appointment-picker');
        const info = STEP_APPOINTMENT.consultation;
        const consultation = node('section', 'appointment-consultation');
        const image = node('img', 'appointment-consultation-image');
        image.src = info.image;
        image.alt = info.imageAlt;
        consultation.append(node('h2', 'consultation-title', info.title), image,
            node('p', 'consultation-description', info.description));
        group.append(consultation);
        group.append(node('h2', 'appointment-title', STEP_APPOINTMENT.title),
            node('p', 'appointment-instruction', STEP_APPOINTMENT.instruction));
        const calendar = node('div', 'appointment-calendar');
        const otherField = node('div', 'appointment-other');
        const summary = node('div', 'appointment-summary');
        const error = node('p', 'error-text-message appointment-error');
        error.setAttribute('role', 'alert');
        group.append(summary, calendar, otherField, error);
        panel.append(group);

        function syncGroup() {
            currentGroup = getGroups()[currentIndex].items;
            refreshButton(true);
        }

        function preferenceText(pref) {
            const value = read(pref.dateQuestion);
            const date = parseAppointmentDate(value.date);
            if (!date) return STEP_APPOINTMENT.unselected;
            const day = shortDate(date) + '（' + weekdays[date.getDay()] + '）';
            if (!value.time) return day + ' ' + STEP_APPOINTMENT.unselected;
            const slot = pref.dateQuestion.timeSlots.find(s => s.value === value.time);
            const time = value.time === 'その他の時間'
                ? String(read(pref.otherQuestion) || '').trim() || STEP_APPOINTMENT.missingTime
                : slot?.label || value.time;
            return day + ' ' + time;
        }

        function updateSummary() {
            summary.replaceChildren();
            prefs.forEach((pref, index) => {
                const row = button('appointment-summary-row' + (preferredIndex === index ? ' is-target' : ''), '');
                row.setAttribute('aria-pressed', String(preferredIndex === index));
                row.append(node('span', 'appointment-summary-label', pref.label),
                    node('span', 'appointment-summary-value', preferenceText(pref)),
                    decorativeIcon('appointment-summary-chevron', '<path d="m9 18 6-6-6-6"/>'));
                row.onclick = () => {
                    if (busy) return;
                    preferredIndex = index;
                    cancelButtonScroll();
                    const date = parseAppointmentDate(read(pref.dateQuestion).date);
                    if (date) {
                        const today = appointmentToday();
                        const dayOffset = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
                            Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000;
                        const week = Math.max(0, Math.floor(dayOffset / 7));
                        if (week !== appointmentWeek) {
                            appointmentWeek = week;
                            render();
                        }
                    }
                    updateSummary();
                    scrollToElement(calendar);
                };
                summary.append(row);
            });
            const duplicate = prefs.some(pref => duplicateAppointment(pref.dateQuestion, read(pref.dateQuestion)));
            error.textContent = duplicate ? STEP_APPOINTMENT.duplicateMessage : '';
            error.style.display = error.textContent ? 'block' : 'none';
        }

        function updateValue(pref, value) {
            setDraft(pref.dateQuestion, value);
            syncGroup();
        }

        function render() {
            stopOtherInputTracking?.();
            calendar.replaceChildren();
            otherField.replaceChildren();
            const q = prefs[0].dateQuestion;
            const selections = prefs.map(pref => read(pref.dateQuestion));
            const start = appointmentToday();
            start.setDate(start.getDate() + appointmentWeek * 7);
            const dates = Array.from({ length: 7 }, (_, i) => {
                const d = new Date(start);
                d.setDate(start.getDate() + i);
                return d;
            });
            const end = dates[6];
            const calendarHeader = node('div', 'appointment-calendar-header');
            const back = button('btn btn-secondary appointment-week-nav', '‹');
            const forward = button('btn btn-secondary appointment-week-nav', '›');
            back.setAttribute('aria-label', STEP_APPOINTMENT.previousWeekLabel);
            forward.setAttribute('aria-label', STEP_APPOINTMENT.nextWeekLabel);
            back.disabled = appointmentWeek === 0;
            function changeWeek(delta) {
                if (busy || appointmentWeek + delta < 0) return;
                appointmentWeek += delta;
                render();
                const navs = calendar.querySelectorAll('.appointment-week-nav');
                (delta < 0 && !navs[0].disabled ? navs[0] : navs[1]).focus({ preventScroll: true });
            }
            back.onclick = () => changeWeek(-1);
            forward.onclick = () => changeWeek(1);
            const range = start.getFullYear() + '年' + shortDate(start) + '〜' +
                (start.getFullYear() !== end.getFullYear() ? end.getFullYear() + '年' : '') + shortDate(end);
            calendarHeader.append(back, node('span', 'appointment-week-range', range), forward);
            calendar.append(calendarHeader);
            const scroller = node('div', 'appointment-table-scroll');
            const table = node('table', 'appointment-table');
            table.setAttribute('aria-label', STEP_APPOINTMENT.tableLabel);
            const head = table.createTHead().insertRow();
            const corner = node('th', 'appointment-time-heading', STEP_APPOINTMENT.timeLabel);
            corner.scope = 'col';
            head.append(corner);
            dates.forEach(day => {
                const th = node('th', day.getDay() === 0 ? 'sunday' : day.getDay() === 6 ? 'saturday' : '');
                th.scope = 'col';
                th.append(node('span', 'appointment-date-number', (day.getMonth() + 1) + '/' + day.getDate()),
                    node('span', 'appointment-date-weekday', weekdays[day.getDay()]));
                head.append(th);
            });
            const body = table.createTBody();
            q.timeSlots.forEach(slot => {
                const row = body.insertRow();
                const time = node('th', 'appointment-time-heading', slot.label);
                time.scope = 'row';
                row.append(time);
                dates.forEach(day => {
                    const date = dayString(day);
                    const cell = row.insertCell();
                    const selectedIndex = selections.findIndex(value => value.date === date && value.time === slot.value);
                    const selected = selectedIndex >= 0;
                    const blocked = !availableTime(day, slot.value);
                    const mark = selected ? String(selectedIndex + 1) : blocked ? '―' : '○';
                    const el = button('appointment-cell' + (selected ? ' is-selected' : ''), mark);
                    // 選択済みセルは、時間が経過しても解除できる。
                    el.disabled = blocked && !selected;
                    el.setAttribute('aria-pressed', String(selected));
                    el.setAttribute('aria-label', date + ' ' + slot.label +
                        (selected ? '（' + prefs[selectedIndex].label + '・' + STEP_APPOINTMENT.cancelLabel + '）'
                            : blocked ? '（' + STEP_APPOINTMENT.unavailableLabel + '）' : ''));
                    el.dataset.date = date;
                    el.dataset.time = slot.value;
                    el.onclick = () => {
                        if (busy || el.disabled) return;
                        const requestedIndex = preferredIndex;
                        preferredIndex = null;
                        let targetIndex = selectedIndex;
                        if (selected) {
                            updateValue(prefs[selectedIndex], { date: '', time: '' });
                        } else {
                            // 空いている希望番号を優先し、両方選択済みなら第2希望を置き換える。
                            const emptyIndex = selections.findIndex(value => !value.date || !value.time);
                            targetIndex = requestedIndex ?? (emptyIndex < 0 ? 1 : emptyIndex);
                            const target = prefs[targetIndex];
                            // 「その他」から別日付の「その他」へ変更した場合も旧回答を残さない。
                            if (selections[targetIndex].time === 'その他の時間') {
                                drafts.delete(draftKey(target.otherQuestion));
                                removeValue(target.otherQuestion, responses());
                                reported.delete(draftKey(target.otherQuestion));
                            }
                            updateValue(target, { date, time: slot.value });
                        }
                        render();
                        if (!selected && slot.value === 'その他の時間') {
                            otherField.querySelector('#answer-' + prefs[targetIndex].otherId)?.focus({ preventScroll: true });
                        } else {
                            Array.from(calendar.querySelectorAll('.appointment-cell')).find(btn =>
                                btn.dataset.date === date && btn.dataset.time === slot.value)?.focus({ preventScroll: true });
                        }
                    };
                    cell.append(el);
                });
            });
            scroller.append(table);
            calendar.append(scroller, node('p', 'appointment-table-legend', STEP_APPOINTMENT.legend));

            // 「その他」を選んだ希望の入力欄をそれぞれ表示する。
            prefs.forEach(pref => {
                if (read(pref.dateQuestion).time !== 'その他の時間') return;
                const oq = pref.otherQuestion;
                const field = node('div', 'appointment-other-field');
                field.append(node('h3', 'appointment-subtitle', pref.label + STEP_APPOINTMENT.otherTimeLabel));
                makeInput(oq, oq, field);
                const input = field.querySelector('input');
                keepOtherInputVisible(input);
                const fieldError = node('p', 'error-text-message');
                fieldError.id = 'error-' + oq.id;
                fieldError.setAttribute('role', 'alert');
                field.append(fieldError);
                controls.set(oq.id, { group: field, error: fieldError });
                const refreshOther = () => {
                    updateSummary();
                    refreshButton(true);
                };
                input.addEventListener('input', refreshOther);
                input.addEventListener('compositionend', refreshOther);
                input.addEventListener('change', refreshOther);
                otherField.append(field);
            });
            updateSummary();
            refreshButton();
        }
        render();
    }

    function drawConsent(group) {
        const q = STEP_CONSENT;
        const consent = node('p', 'page-lead step-submit-lead');
        const link = button('inline-link-btn', q.privacy_policy_link_text);
        link.onclick = () => openDocumentModal(q.privacy_policy_url, PRIVACY_MODAL_CONFIG);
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
        else throw new Error('未対応の回答形式: ' + type);
        const error = node('div', 'error-text-message');
        error.id = 'error-' + q.id;
        error.setAttribute('role', 'alert');
        group.append(error);
        controls.set(q.id, { group, error });
        return group;
    }

    function updateStepIndicator(hide = false) {
        const initial = state.currentFlow === 'initial';
        const completedScreen = !initial && initialSent && currentIndex === 0;
        bar.hidden = hide || (!initial && !completedScreen);
        bar.replaceChildren();
        if (bar.hidden) return;
        const groups = completedScreen ? completedInitialGroups : getGroups();
        groups.forEach((g, i) => {
            const completed = completedScreen || i < currentIndex;
            const active = initial && i === currentIndex;
            const li = node('li', 'step-item' + (completed ? ' completed' : active ? ' active' : ''));
            li.setAttribute('aria-label', 'STEP' + (i + 1) + ' ' + g.items.map(q => q.item).join('・'));
            if (active) li.setAttribute('aria-current', 'step');
            const circle = node('span', 'step-circle', completed ? '✓' : '');
            circle.setAttribute('aria-hidden', 'true');
            li.append(node('span', 'step-label', 'STEP' + (i + 1)), circle);
            bar.append(li);
        });
    }

    function renderStep(scroll = true) {
        stopOtherInputTracking?.();
        cancelQuestionScroll();
        cancelButtonScroll();
        const groups = getGroups();
        if (!groups.length) { finishFlow(); return; }
        currentIndex = Math.max(0, Math.min(currentIndex, groups.length - 1));
        currentGroup = groups[currentIndex].items;
        controls = new Map();
        fields.replaceChildren();
        const panel = node('div', 'form-step active');
        panel.dataset.step = String(currentIndex + 1);
        const initial = state.currentFlow === 'initial';
        const appointment = !initial && STEP_APPOINTMENT.preferences.every(pref => currentGroup.some(q => q.id === pref.dateId));
        byId('page-input').classList.toggle('appointment-phase', appointment);
        if (appointment) {
            drawAppointmentPicker(panel);
            const appointmentIds = STEP_APPOINTMENT.preferences.flatMap(pref => [pref.dateId, pref.otherId]);
            currentGroup.filter(q => !appointmentIds.includes(q.id)).forEach(q => panel.append(drawQuestion(q)));
        } else currentGroup.forEach(q => panel.append(drawQuestion(q)));
        const last = currentIndex === groups.length - 1;
        if (initial && last) drawConsent(panel);
        fields.append(panel);
        nav.classList.toggle('is-submit', last);
        next.classList.toggle('btn-next', initial || appointment || !last);
        next.style.flex = '1';
        next.textContent = last ? (initial ? STEP_CONSENT.submit_button_text : appointment ? STEP_APPOINTMENT.submitButtonText : '回答を送信する') : '次へ >';
        prev.hidden = currentIndex === 0;
        // 最初の単一選択は zz と同様に自動遷移し、余分な操作を求めない。
        nav.hidden = initial && !last && currentIndex === 0 && STEP_AUTO_ADVANCE_FIRST &&
            currentGroup.length === 1 && currentGroup[0].answer_method === 'single-choice';
        submitError.style.display = 'none';
        renderBanner();
        updatePhaseMessage();
        updateStepIndicator();
        refreshButton();
        if (scroll) {
            if (!prefersReducedMotion() && panel.animate) panel.animate([{ opacity: .72 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
            const bounds = panel.getBoundingClientRect();
            const header = document.querySelector('.site-header');
            if (window.scrollY > 0 && (bounds.top < (header?.getBoundingClientRect().bottom || 0) || bounds.top > window.innerHeight - 60)) {
                window.scrollTo({ top: 0, behavior: 'instant' });
            }
        }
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
            if (state.currentFlow === 'initial' && currentIndex === 0) {
                // 先読みが間に合わない場合も、短時間だけ次のバナーの準備を待つ。
                const layer = prepareBanner('later');
                if (!layer.ready) {
                    busy = true;
                    fields.inert = true;
                    refreshButton();
                    try {
                        await Promise.race([layer.loaded, new Promise(resolve => setTimeout(resolve, 700))]);
                    } finally {
                        busy = false;
                        fields.inert = false;
                    }
                }
            }
            currentIndex++;
            renderStep();
        }
    }

    function termsUrl() {
        return getDynamicAssetUrl(GIFT_TERMS_URL_DEFAULT, GIFT_TERMS_URL_CAMPAIGN);
    }

    function loadTerms(url) {
        if (termsCache.has(url)) return termsCache.get(url);
        const request = fetch(url, { credentials: 'same-origin', cache: 'no-cache' })
            .then(response => {
                if (!response.ok) throw new Error('進呈条件の取得に失敗しました: ' + response.status);
                return response.text();
            })
            .then(html => {
                const doc = new DOMParser().parseFromString(html, 'text/html');
                // リポジトリ内の規約ページから本文だけ取得し、head内のCSS等は持ち込まない。
                if (!doc.body || !doc.body.textContent.trim()) throw new Error('進呈条件の本文がありません');
                doc.body.querySelectorAll('script, style, iframe, object, embed, link, base, meta').forEach(el => el.remove());
                return doc.body.innerHTML;
            })
            .catch(error => { termsCache.delete(url); throw error; });
        termsCache.set(url, request);
        return request;
    }

    function openGiftTermsModal() {
        return openDocumentModal(termsUrl(), GIFT_TERMS_CONFIG);
    }

    async function openDocumentModal(url, config) {
        cancelQuestionScroll();
        cancelButtonScroll();
        lastFocused = document.activeElement;
        const body = byId('gift-terms-body');
        modal.setAttribute('aria-label', config.dialog_label);
        byId('ok-gift-terms-modal').setAttribute('aria-label', config.close_text);
        const revision = ++termsRevision;
        body.replaceChildren(node('p', '', config.loading_text));
        body.scrollTop = 0;
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('modal-open');
        byId('ok-gift-terms-modal').focus();
        try {
            const html = await loadTerms(url);
            if (revision !== termsRevision || !modal.classList.contains('is-open')) return;
            body.innerHTML = html;
        } catch (error) {
            if (revision !== termsRevision || !modal.classList.contains('is-open')) return;
            console.error('規約の読み込みエラー:', error);
            const link = node('a', '', config.fallback_link_text);
            link.href = url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            body.replaceChildren(node('p', '', config.error_text), link);
        }
    }
    function closeGiftTermsModal() {
        if (!modal.classList.contains('is-open')) return;
        termsRevision++;
        modal.classList.remove('is-open');
        modal.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('modal-open');
        lastFocused?.focus();
        lastFocused = null;
    }
    modal.setAttribute('aria-label', GIFT_TERMS_CONFIG.dialog_label);
    byId('ok-gift-terms-modal').setAttribute('aria-label', GIFT_TERMS_CONFIG.close_text);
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

    function prefersReducedMotion() {
        return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    }

    function prepareBanner(mode) {
        if (bannerLayers.has(mode)) return bannerLayers.get(mode);
        const firstStep = mode === 'first';
        const layer = node('div', 'banner-content');
        const pending = [];
        const urls = firstStep
            ? getDynamicAssetUrl(BANNER_DEFAULT, BANNER_CAMPAIGN)
            : getDynamicAssetUrl(BANNER_STEP_DEFAULT, BANNER_STEP_CAMPAIGN);
        (Array.isArray(urls) ? urls : [urls]).filter(Boolean).forEach(url => {
            const video = url.toLowerCase().endsWith('.mp4');
            const el = node(video ? 'video' : 'img', 'eye-catch-img');
            if (video) {
                el.autoplay = false; el.loop = true; el.muted = true; el.playsInline = true;
                el.preload = 'metadata';
            } else el.alt = 'キャンペーンバナー';
            const ready = new Promise(resolve => {
                el.addEventListener(video ? 'loadedmetadata' : 'load', () => {
                    if (!video && typeof el.decode === 'function') el.decode().catch(() => {}).then(resolve);
                    else resolve();
                }, { once: true });
                el.addEventListener('error', () => { el.remove(); resolve(); }, { once: true });
            });
            el.src = url;
            pending.push(ready);
            layer.append(el);
        });
        if (firstStep) {
            const terms = node('p', 'page-lead banner-terms');
            const link = button('inline-link-btn', GIFT_TERMS_CONFIG.link_text_clickable);
            link.onclick = openGiftTermsModal;
            terms.append(document.createTextNode(GIFT_TERMS_CONFIG.link_text_prefix), link);
            layer.append(terms);
        }
        const entry = { layer, ready: pending.length === 0 };
        entry.loaded = Promise.all(pending).then(() => { entry.ready = true; });
        bannerLayers.set(mode, entry);
        return entry;
    }

    function renderBanner() {
        const mode = state.currentFlow !== 'initial' ? 'none' : currentIndex === 0 ? 'first' : 'later';
        if (bannerMode === mode) return;
        const wrap = byId('step-banner');
        const previous = bannerMode;
        const revision = ++bannerRevision;
        const fromHeight = wrap.getBoundingClientRect().height;
        bannerAnimation?.cancel();
        bannerAnimation = null;
        wrap.style.height = '';
        wrap.querySelectorAll('video').forEach(el => el.pause());
        bannerMode = mode;
        wrap.replaceChildren();
        wrap.hidden = mode === 'none';
        if (wrap.hidden) {
            document.querySelector('.form-wrapper')?.classList.add('without-banner');
            return;
        }
        const entry = prepareBanner(mode);
        wrap.append(entry.layer);
        entry.layer.querySelectorAll('video').forEach(el => { el.play()?.catch(() => {}); });
        if (!previous || previous === 'none' || fromHeight <= 0) return;

        const resize = () => {
            if (revision !== bannerRevision) return;
            wrap.style.height = '';
            const toHeight = wrap.getBoundingClientRect().height;
            if (Math.abs(fromHeight - toHeight) > 1 && !prefersReducedMotion() && wrap.animate) {
                bannerAnimation = wrap.animate([{ height: fromHeight + 'px' }, { height: toHeight + 'px' }],
                    { duration: 220, easing: 'cubic-bezier(.2,.7,.3,1)' });
            }
        };
        if (entry.ready) resize();
        else {
            // 低速回線でも一旦高さを保持し、読み込み完了後に一度だけ縮小・拡大する。
            wrap.style.height = fromHeight + 'px';
            entry.loaded.then(resize);
        }
    }

    function updatePhaseMessage(completed = false) {
        const mode = completed ? 'none'
            : state.currentFlow === 'initial' ? 'welcome'
            : currentIndex === 0 ? 'initial_complete' : 'none';
        if (phaseMessageMode === mode) return;
        phaseMessageMode = mode;
        phaseMessage.classList.toggle('initial-complete', mode === 'initial_complete');
        renderMessages(phaseMessage, mode === 'none' ? [] : SYSTEM_MESSAGES[mode]);
    }

    function setExternalLink(el, url) {
        if (STEP_PREVIEW_ENABLED) {
            // 本番の電子書籍・電話への遷移も防ぎ、確認用アクセスを計測に混入させない。
            el.setAttribute('role', 'link');
            el.setAttribute('aria-disabled', 'true');
        } else el.href = url;
    }

    function decorativeIcon(cls, paths, viewBox = '0 0 24 24') {
        const icon = node('span', cls);
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = '<svg viewBox="' + viewBox + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>';
        return icon;
    }

    function createEbookButton() {
        const a = node('a', 'btn btn-primary ebook-link');
        setExternalLink(a, STEP_EBOOK.url + window.location.search);
        a.target = '_blank'; a.rel = 'noopener noreferrer';
        const documentIcon = decorativeIcon('ebook-document-icon', '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/>');
        const externalIcon = decorativeIcon('ebook-external-icon', '<path d="M13 5h6v6M19 5l-9 9"/><path d="M19 13v6H5V5h6"/>');
        a.append(documentIcon, node('span', 'ebook-label', STEP_EBOOK.buttonText), externalIcon);
        return a;
    }

    function renderMessages(container, messages) {
        container.replaceChildren();
        (messages || []).forEach(msg => {
            if (msg.isEbookBtn) {
                container.append(createEbookButton());
            } else {
                const p = node(msg.isHeading ? 'h2' : 'p', msg.isHeading ? 'phase-heading' : '');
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
        if (STEP_PREVIEW_ENABLED) return;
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

    function setSending(active) {
        if (active) {
            stopOtherInputTracking?.();
            cancelQuestionScroll();
        }
        const overlay = byId('step-sending');
        const main = byId('step-main');
        overlay.hidden = !active;
        main.inert = active;
        main.setAttribute('aria-busy', String(active));
        document.body.classList.toggle('step-sending-open', active);
        if (active) {
            byId('step-sending-message').textContent = STEP_SENDING.text;
            overlay.focus({ preventScroll: true });
        }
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
        next.textContent = STEP_SENDING.text;
        refreshButton();
        setSending(true);
        // 通信中の入力変更・戻る操作を禁止する。
        fields.inert = true;
        submitError.style.display = 'none';
        try {
            if (!STEP_PREVIEW_ENABLED) {
                const url = getDynamicAssetUrl(GAS_WEB_APP_URL_DEFAULT, GAS_WEB_APP_URL_CAMPAIGN);
                await fetch(url, {
                    method: 'POST', mode: 'no-cors', cache: 'no-cache',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify(buildPayload(isAdditional))
                });
                // no-cors のため、ここではネットワーク送信の完了のみ確認できる。
            } else {
                // プレビューでも送信中画面を確認できるよう、短時間だけ表示する。
                await new Promise(resolve => setTimeout(resolve, 650));
            }
        } catch (error) {
            console.error('フォームの通信エラー:', error);
            submitError.textContent = (SYSTEM_MESSAGES.error || []).map(msg => msg.text).join(' ');
            submitError.style.display = 'block';
            return;
        } finally {
            busy = false;
            fields.inert = false;
            setSending(false);
            next.textContent = originalText;
            refreshButton();
            if (submitError.style.display === 'block') next.focus({ preventScroll: true });
        }
        if (isAdditional) {
            additionalSent = true;
            showThanks();
        } else {
            completedInitialGroups = getGroups();
            initialSent = true;
            try { reportConversion(); } catch (error) { console.error('計測エラー:', error); }
            state.currentFlow = 'additional';
            currentIndex = 0;
            if (getGroups().length) renderStep();
            else showThanks();
        }
    }

    // 送信済み回答だけから確認用表示を生成する。個人情報はDOMのtextContentで扱う。
    function renderThanks() {
        const page = byId('page-thanks');
        const config = STEP_THANKS;
        const section = (title, cls = '') => {
            const el = node('section', 'thanks-section' + (cls ? ' ' + cls : ''));
            el.append(node('h3', '', title));
            return el;
        };
        const hero = node('div', 'thanks-hero');
        const intro = node('p');
        content(intro, config.introduction, true);
        hero.append(node('h2', '', config.title), intro);

        const flow = section(config.flow.title);
        const image = node('img', 'thanks-flow-image');
        image.src = config.flow.image;
        image.alt = config.flow.imageAlt;
        const callout = node('div', 'thanks-callout');
        callout.append(node('h4', '', config.flow.callTitle));
        config.flow.callMessages.forEach(msg => callout.append(node('p', '', msg)));
        flow.append(node('p', '', config.flow.description), image, callout);

        const answers = section(config.answers.title, 'thanks-answers');
        const addRow = (list, label, value) => {
            const row = node('div', 'thanks-answer-row');
            row.append(node('dt', '', label), node('dd', '', String(value)));
            list.append(row);
        };
        const appointments = [];
        appointmentPreferences().forEach(pref => {
            const value = stored(pref.dateQuestion, state.additionalUserResponses);
            const date = parseAppointmentDate(value.date);
            if (!date || !value.time) return;
            const slot = pref.dateQuestion.timeSlots.find(item => item.value === value.time);
            const time = value.time === 'その他の時間'
                ? state.additionalUserResponses[pref.otherQuestion.key] : slot?.label || value.time;
            appointments.push([config.answers.appointmentLabelPrefix + ' ' + pref.label,
                date.getFullYear() + '年' + shortDate(date) +
                '（' + weekdays[date.getDay()] + '） ' + (time || '')]);
        });
        const details = node('dl', 'thanks-answer-list');
        initialQuestions.forEach(q => {
            if (!activeQuestion(q, state.userResponses)) return;
            const value = stored(q, state.userResponses);
            let display = value;
            if (q.answer_method === 'text-pair') display = value.filter(Boolean).join(' ');
            else if (q.answer_method === 'single-choice') {
                const label = drafts.get('initial:' + q.id + ':label');
                display = label || (q.options || []).find(option => option.value === value)?.label || value;
            } else if (q.answer_method === 'multi-choice') {
                display = value.map(v => (q.options || []).find(option => option.value === v)?.label || v).join('、');
            }
            if (display === '' || display == null) return;
            addRow(details, q.item, display);
        });
        appointments.forEach(([label, value]) => addRow(details, label, value));
        answers.append(details);

        const library = section(config.library.title, 'thanks-library');
        const ebook = createEbookButton();
        ebook.id = 'thanks-ebook-link';
        library.append(node('p', '', config.library.description), ebook);

        const contact = section(config.contact.title, 'thanks-contact');
        const phone = node('a', 'thanks-phone');
        const phoneIcon = node('img', 'thanks-phone-icon');
        phoneIcon.src = config.contact.phoneIcon;
        phoneIcon.alt = '';
        phoneIcon.setAttribute('aria-hidden', 'true');
        phone.append(phoneIcon, node('span', '', config.contact.phone));
        setExternalLink(phone, 'tel:' + config.contact.phone.replace(/[^0-9+]/g, ''));
        const hours = node('p', 'thanks-hours');
        config.contact.hours.forEach(line => hours.append(node('span', '', line)));
        contact.append(phone, hours);

        const footer = byId('step-footer');
        const footerContent = node('div', 'thanks-footer-content');
        const address = node('address', 'thanks-address');
        config.footer.address.forEach(line => address.append(node('span', '', line)));
        const licenses = node('p', 'thanks-licenses');
        config.footer.licenses.forEach(line => licenses.append(node('span', '', line)));
        footerContent.append(node('p', 'thanks-company', config.footer.company), address, licenses,
            node('small', 'thanks-copyright', config.footer.copyright));
        footer.replaceChildren(footerContent);
        page.replaceChildren(hero, answers, flow, library, contact);
    }

    function showThanks() {
        cancelButtonScroll();
        updatePhaseMessage(true);
        updateStepIndicator(true);
        byId('page-input').classList.remove('active');
        renderThanks();
        byId('page-thanks').classList.add('active');
        byId('step-footer').hidden = false;
        renderBanner();
        window.scrollTo({ top: 0, behavior: 'instant' });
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
        else {
            const question = currentGroup.find(q => controls.get(q.id)?.group.contains(e.target));
            if (question) scrollToUnanswered(question);
        }
    });
    // 開発用のサンプル回答。実在の顧客データは使用しない。
    function seedPreviewQuestion(q) {
        const sampleChoices = {
            has_investment: 'まだ投資をしていない',
            annual_income: '1000～1099万',
            assets: '1000〜2999万',
            occupation: '会社員（日経上場）',
            age_group: '30～34歳',
            digital_gift_choice: 'Amazonギフトカード'
        };
        const sampleInputs = {
            last_name: '山田',
            first_name: '太郎',
            email_address: 'preview@example.invalid',
            phone_number: '09012345678'
        };
        let value;
        if (q.answer_method === 'single-choice' || q.answer_method === 'multi-choice') {
            const options = visibleOptions(q);
            const opt = options.find(o => o.value === sampleChoices[q.id]) || options[0];
            if (!opt) return;
            value = q.answer_method === 'multi-choice' ? [opt.value] : opt.value;
            drafts.set(draftKey(q) + ':label', opt.label);
        } else if (q.answer_method === 'text-pair') {
            value = q.inputs.map(input => sampleInputs[input.key] || 'テスト');
        } else if (['text', 'tel', 'email'].includes(q.answer_method)) {
            value = sampleInputs[q.key] || (q.type === 'email' ? 'preview@example.invalid'
                : q.type === 'tel' ? '09012345678' : 'テスト');
        } else return;
        drafts.set(draftKey(q), value);
        writeValue(q, value, responses());
    }

    function initializePreview() {
        const target = STEP_PREVIEW_TARGET;
        const groups = getGroups();
        const match = /^step([1-9]\d*)$/.exec(target);
        const requestedIndex = match ? Number(match[1]) - 1 : 0;
        const complete = target === 'appointment' || target === 'thanks';
        // 初期ステップは未選択のまま、到達済みの質問とSTEP5の入力欄だけを補完。
        currentIndex = complete ? 0 : requestedIndex < groups.length ? requestedIndex : 0;
        const seedCount = complete ? groups.length : currentIndex === groups.length - 1
            ? groups.length : currentIndex;
        groups.slice(0, seedCount).forEach(group => {
            group.items.forEach(seedPreviewQuestion);
        });
        if (!complete) return false;
        state.userResponses[STEP_CONSENT.key] = true;
        completedInitialGroups = getGroups();
        initialSent = true;
        state.currentFlow = 'additional';
        currentIndex = 0;
        if (target !== 'thanks') return false;

        // 最終Thanksには、現在の日付を基準とした未来の希望日時を表示する。
        appointmentPreferences().forEach((pref, index) => {
            const date = appointmentToday();
            date.setDate(date.getDate() + index + 1);
            const slot = pref.dateQuestion.timeSlots.find(item => item.value !== 'その他の時間');
            if (!slot) return;
            const value = { date: dayString(date), time: slot.value };
            drafts.set(draftKey(pref.dateQuestion), value);
            writeValue(pref.dateQuestion, value, state.additionalUserResponses);
        });
        additionalSent = true;
        showThanks();
        return true;
    }

    if (STEP_PREVIEW_ENABLED) {
        // 本番画面と同じデザインを確認できるよう、表示用のバッジ等は追加しない。
        if (initializePreview()) return;
    }
    if (state.currentFlow === 'initial') prepareBanner('later');
    renderStep(false);
});
