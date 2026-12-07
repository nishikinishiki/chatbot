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
    let initialThanksVisible = false;
    const bannerLayers = new Map();
    let bannerAnimation = null;
    let bannerRevision = 0;
    let buttonScrollTimer = null;
    let questionScrollTimer = null;
    let appointmentWeek = 0;
    const termsCache = new Map();
    const questionMap = new Map([...initialQuestions, ...additionalQuestions].map(q => [q.id, q]));
    const appointmentPrefs = STEP_APPOINTMENT.preferences.map(pref => ({
        ...pref,
        dateQuestion: questionMap.get(pref.dateId),
        otherQuestion: questionMap.get(pref.otherId)
    }));
    // 質問追加時の設定漏れ・重複を検出する。
    for (const [flow, list] of Object.entries({ initial: initialQuestions, additional: additionalQuestions })) {
        const ids = STEP_GROUPS[flow].flat();
        if (ids.length !== list.length || new Set(ids).size !== ids.length || list.some(q => !ids.includes(q.id))) {
            throw new Error('STEP_GROUPSの質問IDが一致しません: ' + flow);
        }
    }
    let termsRevision = 0;

    getUtmParameters(new URLSearchParams(window.location.search));
    Object.assign(state.userResponses, state.utmParameters);
    state.currentSessionId = generateSessionId();

    // DOM生成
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

    // 回答データ管理
    function responses() {
        return state.currentFlow === 'initial' ? state.userResponses : state.additionalUserResponses;
    }

    function questions() {
        return state.currentFlow === 'initial' ? initialQuestions : additionalQuestions;
    }

    function draftKey(q) { return state.currentFlow + ':' + q.id; }
    function activeQuestion(q, values) {
        return !q.condition || values[q.condition.key] === q.condition.value;
    }

    function stored(q, values = responses()) {
        if (q.answer_method === 'text-pair') return q.inputs.map(input => values[input.key] || '');
        if (q.answer_method === 'time-table') return { date: values[q.keys.date] || '', time: values[q.keys.time] || '' };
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
        } else if (q.key) target[q.key] = value;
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
        const source = state.utmParameters.utm_source || '';
        return (q.options || []).filter(opt =>
            !opt.hideFor || !UTM_RULES[opt.hideFor].some(keyword => source.includes(keyword)));
    }

    function getGroups() {
        const values = effectiveResponses();
        return STEP_GROUPS[state.currentFlow]
            .map(ids => ({ items: ids.map(id => questionMap.get(id)).filter(q => activeQuestion(q, values)) }))
            .filter(group => group.items.length);
    }

    // 入力値の整形・バリデーション
    function normalValue(q, value) {
        if (q.answer_method === 'text-pair') return q.inputs.map((input, i) =>
            formatInputValue(String(value[i] || ''), input.type, input.key).trim());
        if (q.answer_method === 'text')
            return formatInputValue(String(value || ''), q.type, q.key).trim();
        return value;
    }

    function valid(q) {
        const v = normalValue(q, read(q));
        if (q.answer_method === 'text-pair') return !!q.combinedValidation(...v);
        if (q.answer_method === 'time-table') {
            if (!v.date || !q.timeSlots.some(slot => slot.value === v.time)) return false;
            const date = parseAppointmentDate(v.date);
            if (!date || !availableTime(date, v.time)) return false;
            return !duplicateAppointment(q, v);
        }
        if (q.answer_method === 'single-choice') return visibleOptions(q).some(o => o.value === v);
        return typeof q.validation === 'function' ? !!q.validation(v) : !!v;
    }

    function setError(q, show) {
        const ctl = controls.get(q.id);
        if (!ctl) return;
        const invalid = show && !valid(q);
        const message = q.combinedErrorMessage || q.errorMessage ||
            (q.answer_method === 'single-choice' ? STEP_VALIDATION.singleChoice :
                q.answer_method === 'time-table' ? STEP_VALIDATION.appointment : STEP_VALIDATION.fallback);
        ctl.error.textContent = invalid ? message : '';
        ctl.error.style.display = invalid ? 'block' : 'none';
        ctl.group.querySelectorAll('input, .answer-grid').forEach(el => el.classList.toggle('is-error', invalid));
        ctl.group.setAttribute('aria-invalid', String(invalid));
    }

    // 自動スクロール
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
                if (busy || nav.hidden || next.disabled || document.activeElement?.tagName === 'INPUT' ||
                    byId('appointment-dialog')?.open || modal.classList.contains('is-open') || !currentGroup.every(valid) ||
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

    // 回答更新
    function setDraft(q, value) {
        drafts.set(draftKey(q), value);
        // 分岐が消えた場合、回答済みの自由入力等も削除する。
        const values = effectiveResponses();
        questions().forEach(item => {
            if (!activeQuestion(item, values)) {
                removeValue(item, responses());
                drafts.delete(draftKey(item));
                reported.delete(draftKey(item));
            }
        });
        setError(q, false);
        refreshButton(true);
    }

    // 前半フォームの描画
    function makeInput(q, conf, i = null) {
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
        return input;
    }

    function drawChoices(q, grid) {
        const options = visibleOptions(q);
        const card = q.choiceStyle === 'card';
        grid.setAttribute('role', 'group');
        grid.setAttribute('aria-label', q.item || q.id);
        // 複数のラベルが同一の送信値を持つ職業等でも、選んだボタンだけを着色する。
        const selectionKey = draftKey(q) + ':label';
        let selectedLabel = drafts.get(selectionKey) || options.find(o => o.value === read(q))?.label;
        const buttons = [];
        const update = () => buttons.forEach(({ el, opt }) => {
            const selected = selectedLabel === opt.label;
            el.classList.toggle('is-selected', selected);
            el.setAttribute('aria-pressed', String(selected));
        });
        options.forEach(opt => {
            const el = button(card ? 'choice choice--card' : 'choice', '');
            if (opt.iconImage) {
                const image = node('img', 'choice-icon');
                image.src = opt.iconImage;
                image.alt = '';
                el.append(image);
            }
            el.append(document.createTextNode(opt.label));
            buttons.push({ el, opt });
            el.onclick = () => {
                if (busy) return;
                const wasValid = valid(q);
                selectedLabel = opt.label;
                drafts.set(selectionKey, selectedLabel);
                setDraft(q, opt.value);
                update();
                if (STEP_AUTO_ADVANCE_FIRST && state.currentFlow === 'initial' &&
                    currentIndex === 0 && currentGroup.length === 1 && valid(q)) advance();
                else if (!wasValid && valid(q)) scrollToUnanswered(q);
            };
            grid.append(el);
        });
        update();
    }

    function drawConsent(group) {
        const q = STEP_CONSENT;
        const consent = node('p', 'form-note step-submit-lead');
        const link = button('button-link', q.privacy_policy_link_text);
        link.onclick = () => openDocumentModal(q.privacy_policy_url, PRIVACY_MODAL_CONFIG);
        const terms = button('button-link', '進呈条件の詳細');
        terms.onclick = openGiftTermsModal;
        consent.append(document.createTextNode('ご入力内容・'), link, document.createTextNode('・'), terms,
            document.createTextNode('をご確認のうえ、「' + q.submit_button_text + '」を押してください。'));
        group.append(consent);
    }

    function drawQuestion(q) {
        const type = q.answer_method;
        const group = node('div', 'question');
        group.dataset.questionId = q.id;
        if (q.question) {
            group.append(node('h2', q.titleAlign === 'left' ? 'question-title align-left' : 'question-title', q.question));
        }
        if (type === 'text') {
            group.append(makeInput(q, q));
        } else {
            const grid = node('div', q.columns === 2 ? 'answer-grid cols-2' : 'answer-grid');
            if (type === 'single-choice') drawChoices(q, grid);
            else if (type === 'text-pair') q.inputs.forEach((conf, i) => grid.append(makeInput(q, conf, i)));
            else throw new Error('未対応の回答形式: ' + type);
            group.append(grid);
        }
        const error = node('div', 'error-text-message');
        error.id = 'error-' + q.id;
        error.setAttribute('role', 'alert');
        group.append(error);
        controls.set(q.id, { group, error });
        return group;
    }

    // ステップ表示・画面描画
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

    function scrollThanksToTop(heading) {
        cancelQuestionScroll();
        cancelButtonScroll();
        if (heading) {
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function renderStep(scroll = true) {
        termsRevision++;
        cancelQuestionScroll();
        cancelButtonScroll();
        const groups = getGroups();
        if (!groups.length) { finishFlow(); return; }
        currentIndex = Math.max(0, Math.min(currentIndex, groups.length - 1));
        currentGroup = groups[currentIndex].items;
        controls = new Map();
        fields.replaceChildren();
        fields.dataset.step = String(currentIndex + 1);
        const initial = state.currentFlow === 'initial';
        const appointment = !initial && STEP_APPOINTMENT.preferences.every(pref => currentGroup.some(q => q.id === pref.dateId));
        byId('page-input').classList.toggle('appointment-phase', appointment);
        if (appointment) {
            drawAppointmentPicker(fields);
            const appointmentIds = STEP_APPOINTMENT.preferences.flatMap(pref => [pref.dateId, pref.otherId]);
            currentGroup.filter(q => !appointmentIds.includes(q.id)).forEach(q => fields.append(drawQuestion(q)));
        } else currentGroup.forEach(q => fields.append(drawQuestion(q)));
        const last = currentIndex === groups.length - 1;
        if (initial && last) drawConsent(fields);
        nav.classList.toggle('is-submit', last);
        next.classList.toggle('button--next', !last);
        next.textContent = last ? (initial ? STEP_CONSENT.submit_button_text : appointment ? STEP_APPOINTMENT.submitButtonText : '回答を送信する') : '次へ';
        prev.hidden = currentIndex === 0;
        // 最初の単一選択は zz と同様に自動遷移し、余分な操作を求めない。
        nav.hidden = initial && !last && currentIndex === 0 && STEP_AUTO_ADVANCE_FIRST &&
            currentGroup.length === 1 && currentGroup[0].answer_method === 'single-choice';
        submitError.style.display = 'none';
        renderBanner();
        updatePhaseMessage();
        renderFooter(!initial);
        // リンクを表示する時点で規約を先読みする。
        if (initial && currentIndex === 0) loadTerms(termsUrl()).catch(() => {});
        if (initial && last) {
            loadTerms(termsUrl()).catch(() => {});
            loadTerms(STEP_CONSENT.privacy_policy_url).catch(() => {});
        }
        updateStepIndicator();
        refreshButton();
        if (!initial && currentIndex === 0) {
            scrollThanksToTop(phaseMessage.querySelector('.phase-heading'));
        } else if (scroll) {
            if (!prefersReducedMotion() && fields.animate) fields.animate([{ opacity: .72 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
            const bounds = fields.getBoundingClientRect();
            const header = document.querySelector('.site-header');
            if (window.scrollY > 0 && (bounds.top < (header?.getBoundingClientRect().bottom || 0) || bounds.top > window.innerHeight - 60)) {
                window.scrollTo({ top: 0, behavior: 'instant' });
            }
        }
    }

    // バナー表示・モーション設定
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
            const terms = node('p', 'form-note banner-terms');
            const link = button('button-link', GIFT_TERMS_CONFIG.link_text_clickable);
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
        const mode = state.currentFlow !== 'initial' || currentIndex >= 2
            ? 'none' : currentIndex === 0 ? 'first' : 'later';
        if (bannerMode === mode) return;
        const wrap = byId('step-banner');
        const previous = bannerMode;
        const revision = ++bannerRevision;
        const fromHeight = wrap.getBoundingClientRect().height;
        const fromGap = getComputedStyle(wrap).marginBottom;
        bannerAnimation?.cancel();
        bannerAnimation = null;
        wrap.style.height = '';
        wrap.style.marginBottom = '';
        wrap.querySelectorAll('video').forEach(el => el.pause());
        bannerMode = mode;
        const empty = mode === 'none';
        wrap.classList.toggle('is-empty', empty);
        wrap.inert = empty;
        wrap.setAttribute('aria-hidden', String(empty));

        const animate = (toHeight, onFinish) => {
            const toGap = getComputedStyle(wrap).marginBottom;
            if (!previous || prefersReducedMotion() || !wrap.animate ||
                (Math.abs(fromHeight - toHeight) <= 1 && fromGap === toGap)) {
                onFinish?.();
                return;
            }
            const animation = wrap.animate([
                { height: fromHeight + 'px', marginBottom: fromGap },
                { height: toHeight + 'px', marginBottom: toGap }
            ], { duration: 220, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
            bannerAnimation = animation;
            animation.onfinish = () => {
                if (revision !== bannerRevision) return;
                onFinish?.();
                animation.cancel();
                bannerAnimation = null;
            };
        };

        if (empty) {
            // 画像を残したまま高さをゼロまで縮め、終了後にDOMから取り除く。
            animate(0, () => wrap.replaceChildren());
            return;
        }

        const entry = prepareBanner(mode);
        wrap.replaceChildren(entry.layer);
        entry.layer.querySelectorAll('video').forEach(el => { el.play()?.catch(() => {}); });
        if (!previous || prefersReducedMotion()) return;
        const resize = () => {
            if (revision !== bannerRevision) return;
            wrap.style.height = '';
            wrap.style.marginBottom = '';
            animate(wrap.getBoundingClientRect().height);
        };
        if (entry.ready) resize();
        else {
            // 低速回線では読み込み完了まで直前の高さと余白を保つ。
            wrap.style.height = fromHeight + 'px';
            wrap.style.marginBottom = fromGap;
            entry.loaded.then(resize);
        }
    }

    // 規約モーダル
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
        if (busy) return;
        cancelQuestionScroll();
        cancelButtonScroll();
        const trigger = document.activeElement;
        const revision = ++termsRevision;
        const step = currentIndex;
        const flow = state.currentFlow;
        const body = byId('gift-terms-body');
        const stillCurrent = () => revision === termsRevision && step === currentIndex &&
            flow === state.currentFlow && !busy && byId('page-input').classList.contains('active');
        // 本文を取得してから開き、読み込み表示によるちらつきを防ぐ。
        try {
            const html = await loadTerms(url);
            if (!stillCurrent()) return;
            body.innerHTML = html;
        } catch (error) {
            if (!stillCurrent()) return;
            console.error('規約の読み込みエラー:', error);
            const link = node('a', '', config.fallback_link_text);
            link.href = url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            body.replaceChildren(node('p', '', config.error_text), link);
        }
        lastFocused = trigger;
        modal.setAttribute('aria-label', config.dialog_label);
        byId('ok-gift-terms-modal').setAttribute('aria-label', config.close_text);
        body.scrollTop = 0;
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        document.body.classList.add('modal-open');
        byId('ok-gift-terms-modal').focus({ preventScroll: true });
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
    // 前半Thanks・共通電子書籍ボタン
    function updatePhaseMessage(completed = false) {
        const visible = !completed && state.currentFlow === 'additional' && currentIndex === 0;
        if (initialThanksVisible === visible) return;
        initialThanksVisible = visible;
        phaseMessage.classList.toggle('initial-complete', visible);
        if (!visible) {
            phaseMessage.replaceChildren();
            return;
        }
        const intro = node('p');
        // 信頼済みの設定文言のみHTMLとして扱う。
        intro.innerHTML = STEP_INITIAL_THANKS.introduction || '';
        phaseMessage.replaceChildren(node('h2', 'phase-heading', STEP_INITIAL_THANKS.title), intro, createEbookButton());
    }

    function setExternalLink(el, url) {
        if (STEP_PREVIEW_ENABLED) {
            // 本番の電子書籍・電話への遷移も防ぎ、確認用アクセスを計測に混入させない。
            el.setAttribute('role', 'link');
            el.setAttribute('aria-disabled', 'true');
        } else el.href = url;
    }

    function decorativeIcon(cls, paths) {
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('class', cls);
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('fill', 'none');
        icon.setAttribute('stroke', 'currentColor');
        icon.setAttribute('stroke-width', '1.8');
        icon.setAttribute('stroke-linecap', 'round');
        icon.setAttribute('stroke-linejoin', 'round');
        icon.innerHTML = paths;
        return icon;
    }

    function createEbookButton() {
        const a = node('a', 'button button--primary button--external');
        setExternalLink(a, STEP_EBOOK.url + window.location.search);
        a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.append(
            decorativeIcon('button-icon', '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/>'),
            document.createTextNode(STEP_EBOOK.buttonText),
            decorativeIcon('button-icon button-icon--end', '<path d="M13 5h6v6M19 5l-9 9"/><path d="M19 13v6H5V5h6"/>')
        );
        return a;
    }

    // 面談希望日時・カレンダー
    // 日付と時間を別々に選択する、ステップ型専用の面談希望日時UI。
    const weekdays = '日月火水木金土';

    function appointmentToday() {
        const d = new Date();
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
        if (date < today) return false;
        if (date > today || time === OTHER_TIME) return true;
        const hour = parseInt(time, 10);
        return Number.isFinite(hour) && new Date().getHours() < hour;
    }

    // 前半・最終Thanks共通の日時表記
    function formatAppointment(pref, value, otherTime, includeYear = false) {
        const date = parseAppointmentDate(value.date);
        if (!date) return STEP_APPOINTMENT.unselected;
        const day = (includeYear ? date.getFullYear() + '年' : '') + shortDate(date) +
            '（' + weekdays[date.getDay()] + '）';
        if (!value.time) return day + ' ' + STEP_APPOINTMENT.unselected;
        const slot = pref.dateQuestion.timeSlots.find(item => item.value === value.time);
        const time = value.time === OTHER_TIME
            ? (includeYear ? otherTime || '' : String(otherTime || '').trim() || STEP_APPOINTMENT.missingTime)
            : slot?.label || value.time;
        return day + (includeYear ? '' : ' ') + time;
    }

    function duplicateAppointment(q, value) {
        const prefs = appointmentPrefs;
        const current = prefs.find(pref => pref.dateId === q.id);
        const other = prefs.find(pref => pref.dateId !== q.id);
        if (!current || !other || !value.date || !value.time) return false;
        const otherValue = read(other.dateQuestion);
        if (value.date !== otherValue.date || value.time !== otherValue.time) return false;
        if (value.time !== OTHER_TIME) return true;
        const a = String(read(current.otherQuestion) || '').trim().normalize('NFKC');
        const b = String(read(other.otherQuestion) || '').trim().normalize('NFKC');
        return !!a && !!b && a === b;
    }

    function drawAppointmentPicker(panel) {
        const prefs = appointmentPrefs;
        const config = STEP_APPOINTMENT;
        let preferredIndex = null;
        let pendingOtherDate = '';
        let cells = [];
        const group = node('section', 'appointment-picker');
        const info = config.consultation;
        const consultation = node('section', 'appointment-consultation');
        const image = node('img', 'appointment-consultation-image');
        image.src = info.image;
        image.alt = info.imageAlt;
        consultation.append(node('h2', 'consultation-title', info.title), image,
            node('p', 'consultation-description', info.description));
        group.append(consultation, node('h2', 'appointment-title', config.title));

        const summary = node('div', 'appointment-summary');
        const error = node('p', 'error-text-message appointment-error');
        error.setAttribute('role', 'alert');

        // ネイティブdialogで背景操作・フォーカス移動をブラウザに任せる。
        const dialog = node('dialog', 'appointment-dialog');
        dialog.id = 'appointment-dialog';
        dialog.setAttribute('aria-labelledby', 'appointment-dialog-title');
        const header = node('div', 'appointment-dialog-header');
        const title = node('h2', 'appointment-dialog-title', config.title);
        title.id = 'appointment-dialog-title';
        const close = button('modal-close', '');
        close.setAttribute('aria-label', config.closeDialogLabel);
        header.append(title);
        const surface = node('div', 'appointment-dialog-surface');
        const body = node('div', 'appointment-dialog-body');
        const calendar = node('div', 'appointment-calendar');
        const otherField = node('div', 'appointment-other');
        const otherLabel = node('label', 'appointment-subtitle', config.otherTimeLabel);
        otherLabel.htmlFor = 'appointment-other-input';
        const otherInput = node('input');
        otherInput.id = 'appointment-other-input';
        otherInput.type = 'text';
        otherInput.autocomplete = 'off';
        const otherError = node('p', 'error-text-message');
        otherError.id = 'appointment-other-error';
        otherError.setAttribute('role', 'alert');
        otherInput.setAttribute('aria-describedby', otherError.id);
        const confirm = button('button button--primary appointment-other-confirm', config.confirmOtherLabel);
        otherField.append(otherLabel, otherInput, otherError, confirm);
        otherField.hidden = true;
        body.append(calendar, otherField);
        surface.append(header, body);
        dialog.append(close, surface);
        group.append(summary, error, dialog);
        panel.append(group);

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
            prefs.forEach((pref, index) => {
                const { row, value } = summaryRows[index];
                const selected = read(pref.dateQuestion);
                value.textContent = formatAppointment(pref, selected, read(pref.otherQuestion));
                row.classList.toggle('is-filled', !!selected.date && !!selected.time);
            });
            const duplicate = prefs.some(pref => duplicateAppointment(pref.dateQuestion, read(pref.dateQuestion)));
            error.textContent = duplicate ? config.duplicateMessage : '';
            error.style.display = error.textContent ? 'block' : 'none';
        }

        function updateSelectedCells() {
            const selections = prefs.map(pref => read(pref.dateQuestion));
            cells.forEach(({ el, day, date, slot }) => {
                const index = selections.findIndex(value => value.date === date && value.time === slot.value);
                const ownSelection = index === preferredIndex;
                const selected = ownSelection && !pendingOtherDate;
                const occupied = index >= 0 && !ownSelection;
                const pending = !occupied && pendingOtherDate === date && slot.value === OTHER_TIME;
                const blocked = !availableTime(day, slot.value);
                const mark = selected || occupied ? String(index + 1) : pending ? String(preferredIndex + 1) : blocked ? '―' : '○';
                el.textContent = mark;
                el.classList.toggle('is-selected', selected || pending);
                el.classList.toggle('is-occupied', occupied);
                el.disabled = occupied || blocked;
                el.setAttribute('aria-pressed', String(selected || pending));
                el.setAttribute('aria-label', date + ' ' + slot.label +
                    (selected || occupied ? '（' + prefs[index].label + '・' + config.cancelLabel + '）'
                        : blocked ? '（' + config.unavailableLabel + '）' : ''));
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

        function openCalendar(index) {
            if (busy || dialog.open) return;
            cancelButtonScroll();
            cancelQuestionScroll();
            preferredIndex = index;
            pendingOtherDate = '';
            otherField.hidden = true;
            otherInput.value = '';
            otherError.textContent = '';
            otherError.style.display = 'none';
            otherInput.classList.remove('is-error');
            const selected = read(prefs[index].dateQuestion);
            const date = parseAppointmentDate(selected.date);
            const today = appointmentToday();
            const days = date ? (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
                Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000 : 0;
            appointmentWeek = Math.max(0, Math.floor(days / 7));
            renderCalendar();
            document.body.classList.add('appointment-dialog-open');
            dialog.showModal();
            viewport?.addEventListener('resize', updateViewport);
            viewport?.addEventListener('scroll', updateViewport);
            body.scrollTop = 0;
            updateViewport();
            close.focus({ preventScroll: true });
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
            dialog.close();
            dialog.style.removeProperty('--appointment-viewport-height');
            dialog.style.removeProperty('--appointment-viewport-top');
            document.body.classList.remove('appointment-dialog-open');
            cancelButtonScroll();
            summaryRows[index]?.row.focus({ preventScroll: true });
        }

        function saveSelection(date, time, other = '') {
            if (preferredIndex === null || busy) return;
            const pref = prefs[preferredIndex];
            if (time && !availableTime(parseAppointmentDate(date), time)) {
                updateSelectedCells();
                return;
            }
            // 別の日時を確定したときだけ既存の自由入力を変更する。
            setDraft(pref.dateQuestion, { date, time });
            if (time === OTHER_TIME) setDraft(pref.otherQuestion, other);
            currentGroup = getGroups()[currentIndex].items;
            updateSummary();
            closeCalendar();
            refreshButton();
        }

        function selectSlot(el, date, slot) {
            if (busy || el.disabled || preferredIndex === null) return;
            if (slot.value !== OTHER_TIME) {
                saveSelection(date, slot.value);
                return;
            }
            const pref = prefs[preferredIndex];
            const selected = read(pref.dateQuestion);
            if (pendingOtherDate !== date) {
                otherInput.value = selected.date === date && selected.time === OTHER_TIME
                    ? read(pref.otherQuestion) : '';
            }
            pendingOtherDate = date;
            otherInput.placeholder = pref.otherQuestion.placeholder;
            otherError.textContent = '';
            otherError.style.display = 'none';
            otherInput.classList.remove('is-error');
            otherField.hidden = false;
            confirm.disabled = !otherInput.value.trim();
            updateSelectedCells();
            otherInput.focus({ preventScroll: true });
            body.scrollTop = body.scrollHeight;
            updateViewport();
        }

        otherInput.addEventListener('input', () => {
            confirm.disabled = !otherInput.value.trim();
            otherError.textContent = '';
            otherError.style.display = 'none';
            otherInput.classList.remove('is-error');
        });
        confirm.onclick = () => {
            if (preferredIndex === null || !pendingOtherDate) return;
            const pref = prefs[preferredIndex];
            const value = normalValue(pref.otherQuestion, otherInput.value);
            if (!pref.otherQuestion.validation(value)) return;
            const other = prefs[1 - preferredIndex];
            const otherValue = read(other.dateQuestion);
            if (otherValue.date === pendingOtherDate && otherValue.time === OTHER_TIME &&
                value.normalize('NFKC') === String(read(other.otherQuestion)).trim().normalize('NFKC')) {
                otherError.textContent = config.duplicateMessage;
                otherError.style.display = 'block';
                otherInput.classList.add('is-error');
                return;
            }
            saveSelection(pendingOtherDate, OTHER_TIME, value);
        };
        otherInput.addEventListener('keydown', e => {
            if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
            e.preventDefault();
            e.stopPropagation();
            if (!confirm.disabled) confirm.onclick();
        });
        close.onclick = closeCalendar;
        dialog.addEventListener('cancel', e => {
            e.preventDefault();
            closeCalendar();
        });
        dialog.addEventListener('click', e => {
            if (e.target !== dialog) return;
            const bounds = dialog.getBoundingClientRect();
            if (e.clientX < bounds.left || e.clientX > bounds.right ||
                e.clientY < bounds.top || e.clientY > bounds.bottom) closeCalendar();
        });

        // 週の変更時だけテーブルを作り直す。
        function renderCalendar() {
            calendar.replaceChildren();
            cells = [];
            const q = prefs[preferredIndex].dateQuestion;
            const start = appointmentToday();
            start.setDate(start.getDate() + appointmentWeek * 7);
            const dates = Array.from({ length: 7 }, (_, i) => {
                const d = new Date(start);
                d.setDate(start.getDate() + i);
                return d;
            });
            const end = dates[6];
            const calendarHeader = node('div', 'appointment-calendar-header');
            const back = button('button button--secondary button--small', '‹');
            const forward = button('button button--secondary button--small', '›');
            back.setAttribute('aria-label', STEP_APPOINTMENT.previousWeekLabel);
            forward.setAttribute('aria-label', STEP_APPOINTMENT.nextWeekLabel);
            back.disabled = appointmentWeek === 0;
            function changeWeek(delta) {
                if (busy || appointmentWeek + delta < 0) return;
                appointmentWeek += delta;
                const [previous, nextWeek] = renderCalendar();
                (delta < 0 && !previous.disabled ? previous : nextWeek).focus({ preventScroll: true });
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
                    const el = button('appointment-cell', '');
                    el.dataset.date = date;
                    el.dataset.time = slot.value;
                    el.onclick = () => selectSlot(el, date, slot);
                    cells.push({ el, day, date, slot });
                    cell.append(el);
                });
            });
            scroller.append(table);
            calendar.append(scroller, node('p', 'appointment-table-legend', STEP_APPOINTMENT.legend));

            updateSelectedCells();
            return [back, forward];
        }

        updateSummary();
        refreshButton();
    }

    // 回答確定・計測・画面遷移
    function report(q, value) {
        const signature = JSON.stringify(value);
        if (reported.get(draftKey(q)) === signature) return;
        let gaValue = value;
        if (q.answer_method === 'text-pair' || ['tel','email'].includes(q.type || q.answer_method)) gaValue = '[REDACTED]';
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

    // GAS送信・送信中表示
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
            cancelQuestionScroll();
            cancelButtonScroll();
        }
        fields.inert = active;
        phaseMessage.inert = active;
        form.setAttribute('aria-busy', String(active));
        next.classList.toggle('is-sending', active);
        byId('step-sending-status').textContent = active ? STEP_SENDING.text : '';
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
            submitError.textContent = STEP_SEND_ERROR;
            submitError.style.display = 'block';
            return;
        } finally {
            busy = false;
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

    // 最終Thanks・共通フッター
    // 送信済み回答だけから確認用表示を生成する。個人情報はDOMのtextContentで扱う。
    // 前半・最終Thanks共通フッター
    function renderFooter(visible) {
        const footer = byId('step-footer');
        footer.hidden = !visible;
        if (!visible || footer.children.length) return;
        const config = STEP_THANKS.footer;
        const footerContent = node('div', 'thanks-footer-content');
        const address = node('address', 'thanks-address');
        config.address.forEach(line => address.append(node('span', '', line)));
        const licenses = node('p', 'thanks-licenses');
        config.licenses.forEach(line => licenses.append(node('span', '', line)));
        footerContent.append(node('p', 'thanks-company', config.company), address, licenses,
            node('small', 'thanks-copyright', config.copyright));
        footer.replaceChildren(footerContent);
    }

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
        // 信頼済みの設定文言のみHTMLとして扱う。
        intro.innerHTML = config.introduction || '';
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
        const addRow = (list, label, value, wide = false) => {
            const row = node('div', 'thanks-answer-row' + (wide ? ' thanks-answer-wide' : ''));
            row.append(node('dt', '', label), node('dd', '', String(value)));
            list.append(row);
        };
        const appointments = [];
        appointmentPrefs.forEach(pref => {
            const value = stored(pref.dateQuestion, state.additionalUserResponses);
            const date = parseAppointmentDate(value.date);
            if (!date || !value.time) return;
            appointments.push([config.answers.appointmentLabelPrefix + ' ' + pref.label,
                formatAppointment(pref, value, state.additionalUserResponses[pref.otherQuestion.key], true)]);
        });
        const details = node('dl', 'thanks-answer-list');
        initialQuestions.forEach(q => {
            if (!activeQuestion(q, state.userResponses)) return;
            const value = stored(q, state.userResponses);
            let display = value;
            if (q.answer_method === 'text-pair') display = value.filter(Boolean).join(' ');
            else if (q.answer_method === 'single-choice') {
                const label = drafts.get('initial:' + q.id + ':label');
                // 選択肢のレイアウト用改行は回答一覧では詰めて表示する。
                display = String(label || (q.options || []).find(option => option.value === value)?.label || value)
                    .replace(/ *[\r\n]+ */g, '');
            }
            if (display === '' || display == null) return;
            addRow(details, q.item, display, q.id === 'email_address');
        });
        appointments.forEach(([label, value]) => addRow(details, label, value, true));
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

        page.replaceChildren(hero, answers, flow, library, contact);
    }

    function showThanks() {
        termsRevision++;
        cancelQuestionScroll();
        cancelButtonScroll();
        updatePhaseMessage(true);
        updateStepIndicator(true);
        byId('page-input').classList.remove('active');
        renderThanks();
        byId('page-thanks').classList.add('active');
        renderFooter(true);
        renderBanner();
        scrollThanksToTop(byId('page-thanks').querySelector('.thanks-hero h2'));
    }

    // 開発用プレビュー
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
        if (q.answer_method === 'single-choice') {
            const options = visibleOptions(q);
            const opt = options.find(o => o.value === sampleChoices[q.id]) || options[0];
            if (!opt) return;
            value = opt.value;
            drafts.set(draftKey(q) + ':label', opt.label);
        } else if (q.answer_method === 'text-pair') {
            value = q.inputs.map(input => sampleInputs[input.key] || 'テスト');
        } else if (q.answer_method === 'text') {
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
        appointmentPrefs.forEach((pref, index) => {
            const date = appointmentToday();
            date.setDate(date.getDate() + index + 1);
            const slot = pref.dateQuestion.timeSlots.find(item => item.value !== OTHER_TIME);
            if (!slot) return;
            const value = { date: dayString(date), time: slot.value };
            drafts.set(draftKey(pref.dateQuestion), value);
            writeValue(pref.dateQuestion, value, state.additionalUserResponses);
        });
        additionalSent = true;
        showThanks();
        return true;
    }

    // イベント登録・初期実行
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

    next.addEventListener('click', advance);
    prev.addEventListener('click', () => {
        if (!busy && currentIndex > 0) { currentIndex--; renderStep(); }
    });
    form.addEventListener('submit', e => { e.preventDefault(); });
    form.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.target.tagName !== 'INPUT' ||
            byId('appointment-dialog')?.open) return;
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

    if (STEP_PREVIEW_ENABLED) {
        // 本番画面と同じデザインを確認できるよう、表示用のバッジ等は追加しない。
        if (initializePreview()) return;
    }
    if (state.currentFlow === 'initial' && currentIndex === 0) prepareBanner('later');
    renderStep(false);
});
