// ステップ型フォーム専用。既存のチャットボットの main.js / ui.js は読み込まない。
// preview が存在する限り、未知の値も含めて送信・計測を停止する。
const STEP_PREVIEW_PARAMS = new URLSearchParams(window.location.search);
const STEP_PREVIEW_ENABLED = STEP_PREVIEW_PARAMS.has('preview');
const STEP_PREVIEW_TARGET = STEP_PREVIEW_PARAMS.get('preview') || 'step1';

const state = {
    currentSessionId: '',
    screen: 'initial',
    answers: new Map(),
    appointments: STEP_APPOINTMENT.preferences.map(() => ({ date: '', time: '', other: '' })),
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

    const source = state.utmParameters['utm_source'] || '';
    const campaign = state.utmParameters['utm_campaign'] || '';

    // パス完全一致 && utm_source部分一致 && utm_campaign部分一致
    for (const key of Object.keys(assetMap)) {
        if (!key.startsWith('/')) continue;
        const parts = key.split('&&').map(s => s.trim());
        if (parts.length === 3 && parts.every(Boolean) &&
            parts[0] === path && source.includes(parts[1]) && campaign.includes(parts[2])) {
            return assetMap[key];
        }
    }

    if (Object.prototype.hasOwnProperty.call(assetMap, path)) {
        return assetMap[path];
    }

    // ② 既存のUTMパラメータによる判定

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
    const thanksPage = byId('page-thanks');
    const reported = new Map();
    const completedQuestions = new Set();
    let currentIndex = 0;
    let busy = false;
    let controls = new Map();
    const bannerLayers = new Map();
    // CSSのモバイル用ブレークポイントと揃える。
    const mobileLayout = window.matchMedia('(max-width: 560px)');
    let bannerState = { mode: null };
    let autoAdvanceTimer = null;
    let buttonScrollTimer = null;
    let questionScrollTimer = null;
    const termsCache = new Map();
    const questionMap = new Map(STEPS.flat().map(q => [q.id, q]));
    const appointment = STEP_APPOINTMENT;
    const timeSlots = [...appointment.timeSlots, appointment.other];
    let termsRevision = 0;
    let documentTrigger = null;

    getUtmParameters(new URLSearchParams(window.location.search));
    const giftTermsUrl = termsUrl();
    const showGiftTerms = Boolean(giftTermsUrl);
    const extraEbook = getDynamicAssetUrl(null, typeof STEP_EXTRA_EBOOK_CAMPAIGN !== 'undefined' ? STEP_EXTRA_EBOOK_CAMPAIGN : null);
    const laterBanner = getDynamicAssetUrl(BANNER_STEP_DEFAULT, BANNER_STEP_CAMPAIGN);
    const hasLaterBanner = (Array.isArray(laterBanner) ? laterBanner : [laterBanner]).some(Boolean);
    state.currentSessionId = generateSessionId();

    // EFO計測：既存の回答確定・広告CV計測とは独立させる。
    function track(event, { question_id = null, button_id = null, link_id = null } = {}) {
        if (STEP_PREVIEW_ENABLED || !window.dataLayer) return;
        window.dataLayer.push({
            event,
            form_variant: window.location.pathname,
            form_step: state.screen === 'initial' ? 'step' + (currentIndex + 1) : state.screen,
            // GTMのデータレイヤーに前イベントの識別値を残さない。
            question_id, button_id, link_id
        });
    }

    function trackComplete(id) {
        if (completedQuestions.has(id)) return;
        completedQuestions.add(id);
        track('question_complete', { question_id: id });
    }

    function trackButton(id, questionId = null) {
        track('button_click', { button_id: id, question_id: questionId });
    }

    function trackLink(id) {
        track('link_click', { link_id: id });
    }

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

    function createImage(cls, src, alt = '') {
        const el = node('img', cls);
        el.alt = alt;
        el.src = src;
        return el;
    }

    // 回答データ管理
    function answerKey(q) { return q.key ?? q.id; }
    function optionValue(opt) { return opt.value ?? opt.label; }
    function currentQuestions() { return state.screen === 'initial' ? STEPS[currentIndex] : []; }

    function isAutoAdvanceStep() {
        const questions = currentQuestions();
        return state.screen === 'initial' && currentIndex < STEPS.length - 1 &&
            questions.length === 1 && questions[0].answer_method === 'single-choice';
    }

    // 選択式は選択肢オブジェクト、入力式は文字列または配列を保持する。
    function read(q) {
        const answer = state.answers.get(q.id);
        if (q.answer_method === 'single-choice') return answer ? optionValue(answer) : '';
        return answer ?? (q.inputs ? q.inputs.map(() => '') : '');
    }

    function initialPayload() {
        const payload = { ...state.utmParameters };
        STEPS.flat().forEach(q => {
            const value = normalValue(q, read(q));
            if (q.inputs) q.inputs.forEach((input, i) => { payload[input.key] = value[i]; });
            else payload[answerKey(q)] = value;
        });
        payload[STEP_CONSENT.key] = true;
        return payload;
    }

    function visibleOptions(q) {
        const source = state.utmParameters.utm_source || '';
        const path = window.location.pathname
            .replace(/\/index\.html$/i, '')
            .replace(/\/+$/, '') || '/';

        return (q.options || []).filter(opt =>
            !opt.hideFor || !(UTM_RULES[opt.hideFor] || []).some(keyword =>
                keyword.startsWith('/')
                    ? path === keyword
                    : source.includes(keyword)
            )
        );
    }

    // 入力値の整形・バリデーション
    function normalValue(q, value) {
        if (q.answer_method === 'text-pair') return q.inputs.map((input, i) =>
            formatInputValue(String(value[i] || ''), input.type, input.key).trim());
        if (q.answer_method === 'text')
            return formatInputValue(String(value || ''), q.type, answerKey(q)).trim();
        return value;
    }

    function valid(q, v = normalValue(q, read(q))) {
        if (q.answer_method === 'text-pair') return v.every(Boolean);
        if (q.answer_method === 'single-choice') return visibleOptions(q).some(o => optionValue(o) === v);
        return typeof q.validation === 'function' ? !!q.validation(v) : !!v;
    }

    function showError(element, message = '') {
        element.textContent = message;
        element.hidden = !message;
    }

    function createError(cls = 'error-text-message') {
        const error = node('p', cls);
        error.setAttribute('role', 'alert');
        error.hidden = true;
        return error;
    }

    function setError(q, invalid) {
        const ctl = controls.get(q.id);
        if (!ctl) return;
        const message = q.errorMessage ||
            (q.answer_method === 'single-choice' ? STEP_VALIDATION.singleChoice : STEP_VALIDATION.fallback);
        showError(ctl.error, invalid ? message : '');
        ctl.group.querySelectorAll('input, .answer-grid').forEach(el =>
            el.classList.toggle('is-error', invalid && !el.classList.contains('is-filled')));
        ctl.group.setAttribute('aria-invalid', String(invalid));
    }

    // 選択状態・次へボタンの有効色を表示してから自動遷移する。
    function cancelAutoAdvance() {
        if (autoAdvanceTimer !== null) clearTimeout(autoAdvanceTimer);
        autoAdvanceTimer = null;
    }

    function scheduleAutoAdvance(q) {
        cancelAutoAdvance();
        cancelButtonScroll();
        const step = currentIndex;
        autoAdvanceTimer = setTimeout(() => {
            autoAdvanceTimer = null;
            if (!busy && state.screen === 'initial' && currentIndex === step &&
                isAutoAdvanceStep() && valid(q) && !modal.open) advance();
        }, 200);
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
        const questions = currentQuestions();
        if (questions.length < 2 || !valid(q)) return;
        const index = questions.indexOf(q);
        if (index < 0) return;
        const target = [...questions.slice(index + 1), ...questions.slice(0, index)].find(item => !valid(item));
        if (!target) return;
        cancelButtonScroll();
        cancelQuestionScroll();
        const currentStep = currentIndex;
        questionScrollTimer = setTimeout(() => {
            questionScrollTimer = null;
            if (busy || currentStep !== currentIndex || state.screen !== 'initial' ||
                modal.open || valid(target)) return;
            // 別の入力欄をユーザーが既に操作している場合は、強制スクロールしない。
            if (document.activeElement?.tagName === 'INPUT') return;
            scrollToElement(controls.get(target.id)?.group);
        }, 120);
    }

    function canAdvance() {
        return state.screen === 'appointment' ? validAppointments() : currentQuestions().every(q => valid(q));
    }

    function refreshButton(autoScroll = false) {
        const wasDisabled = next.disabled;
        next.disabled = busy || !canAdvance();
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
                    byId('appointment-dialog')?.open || modal.open || !canAdvance() ||
                    form.hidden) return;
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
    function setAnswer(q, answer) {
        state.answers.set(q.id, answer);
        if (valid(q)) trackComplete(q.id);
        setError(q, false);
        refreshButton(true);
    }

    // 前半フォームの描画
    function makeInput(q, conf, i = null) {
        const id = 'answer-' + q.id + (i === null ? '' : '-' + i);
        const input = node('input');
        input.id = id;
        input.type = conf.type || 'text';
        input.name = answerKey(conf);
        input.placeholder = conf.placeholder || '';
        input.autocomplete = conf.autocomplete || 'on';
        input.required = true;
        input.setAttribute('aria-label', conf.label || q.item || q.id);
        input.setAttribute('aria-describedby', 'error-' + q.id);
        input.value = i === null ? read(q) : read(q)[i];
        const updateFilled = () => {
            const value = formatInputValue(input.value, input.type, answerKey(conf)).trim();
            const complete = i === null ? valid(q, value) : !!value;
            input.classList.toggle('is-filled', complete);
        };
        updateFilled();
        let composing = false;
        let validAtFocus = valid(q);
        input.addEventListener('focus', () => { validAtFocus = valid(q); cancelQuestionScroll(); cancelButtonScroll(); });
        const update = (normalize = false) => {
            const value = normalize ? formatInputValue(input.value, input.type, answerKey(conf)).trim() : input.value;
            if (normalize) input.value = value;
            if (i === null) setAnswer(q, value);
            else {
                const values = [...read(q)];
                values[i] = value;
                setAnswer(q, values);
            }
            updateFilled();
        };
        input.addEventListener('compositionstart', () => { composing = true; });
        input.addEventListener('compositionend', () => {
            composing = false;
            if (document.activeElement === input) update();
            else finishInput();
        });
        input.addEventListener('input', () => { if (!composing) update(); });
        input.addEventListener('change', () => { if (!composing) update(); });
        function finishInput() {
            composing = false;
            update(true);
            const isValid = valid(q);
            setError(q, !isValid);
            if (!validAtFocus && isValid) {
                scrollToUnanswered(q);
                // 入力中にボタンが有効になった場合はキーボードが閉じた後に誘導。
                if (currentQuestions().every(q => valid(q)) && !nav.hidden) {
                    cancelButtonScroll();
                    buttonScrollTimer = setTimeout(() => {
                        buttonScrollTimer = null;
                        if (!busy && !next.disabled && document.activeElement?.tagName !== 'INPUT' &&
                            !modal.open) scrollToElement(next, 'center');
                    }, 400);
                }
            }
        }
        input.addEventListener('blur', finishInput);
        return input;
    }

    function drawChoices(q, grid) {
        const options = visibleOptions(q);
        const card = q.choiceStyle === 'card';
        grid.setAttribute('role', 'group');
        grid.setAttribute('aria-label', q.item || q.id);
        // 複数のラベルが同一の送信値を持つ職業等でも、選んだボタンだけを着色する。
        const buttons = [];
        const update = () => buttons.forEach(({ el, opt }) => {
            const selected = state.answers.get(q.id) === opt;
            el.classList.toggle('is-selected', selected);
            el.setAttribute('aria-pressed', String(selected));
        });
        options.forEach(opt => {
            const el = button(card ? 'choice choice--card' : 'choice', '');
            if (opt.iconImage) el.append(createImage('choice-icon', opt.iconImage));
            el.append(document.createTextNode(opt.label));
            buttons.push({ el, opt });
            el.onclick = () => {
                if (busy) return;
                trackButton('answer', q.id);
                const wasValid = valid(q);
                setAnswer(q, opt);
                update();
                if (isAutoAdvanceStep() && valid(q)) {
                    scheduleAutoAdvance(q);
                } else if (!wasValid && valid(q)) scrollToUnanswered(q);
            };
            grid.append(el);
        });
        update();
    }

    function drawConsent(group) {
        const q = STEP_CONSENT;
        const consent = node('p', 'form-note step-submit-lead');
        const link = button('button-link', q.privacy_policy_link_text);
        link.onclick = () => {
            trackLink('privacy_policy');
            return openDocumentModal(q.privacy_policy_url, PRIVACY_MODAL_CONFIG);
        };
        consent.append(document.createTextNode('ご入力内容・'), link);
        if (showGiftTerms) {
            const terms = button('button-link', '進呈条件の詳細');
            terms.onclick = openGiftTermsModal;
            consent.append(document.createTextNode('・'), terms);
        }
        consent.append(document.createTextNode('をご確認のうえ、「' + q.submit_button_text + '」を押してください。'));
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
        const error = createError();
        error.id = 'error-' + q.id;
        group.append(error);
        controls.set(q.id, { group, error });
        return group;
    }

    // ステップ表示・画面描画
    function updateStepIndicator() {
        const initial = state.screen === 'initial';
        const completedScreen = state.screen === 'appointment' && currentIndex === 0;
        bar.hidden = !initial && !completedScreen;
        bar.replaceChildren();
        if (bar.hidden) return;
        STEPS.forEach((questions, i) => {
            const completed = completedScreen || i < currentIndex;
            const active = initial && i === currentIndex;
            const li = node('li', 'step-item' + (completed ? ' completed' : active ? ' active' : ''));
            li.setAttribute('aria-label', 'STEP' + (i + 1) + ' ' + questions.map(q => q.item).join('・'));
            if (active) li.setAttribute('aria-current', 'step');
            const circle = node('span', 'step-circle', completed ? '✓' : '');
            circle.setAttribute('aria-hidden', 'true');
            li.append(node('span', 'step-label', 'STEP' + (i + 1)), circle);
            bar.append(li);
        });
    }

    function scrollPageToTop(heading) {
        cancelQuestionScroll();
        cancelButtonScroll();
        if (heading) {
            heading.tabIndex = -1;
            heading.focus({ preventScroll: true });
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function updateScreen() {
        const appointment = state.screen === 'appointment';
        const thanks = state.screen === 'thanks';
        form.hidden = thanks;
        thanksPage.hidden = !thanks;
        form.classList.toggle('panel', appointment);
        phaseMessage.hidden = !appointment;
        if (!phaseMessage.hidden && !phaseMessage.children.length) {
            renderThanksHeading(phaseMessage, STEP_INITIAL_THANKS, true);
        }
        renderFooter(state.screen !== 'initial');
        updateStepIndicator();
    }

    function renderStep(animate = true) {
        cancelAutoAdvance();
        termsRevision++;
        cancelQuestionScroll();
        cancelButtonScroll();
        const initial = state.screen === 'initial';
        currentIndex = initial ? Math.max(0, Math.min(currentIndex, STEPS.length - 1)) : 0;
        const questions = currentQuestions();
        controls = new Map();
        fields.replaceChildren();
        fields.dataset.step = String(currentIndex + 1);
        if (initial) questions.forEach(q => fields.append(drawQuestion(q)));
        else drawAppointmentPicker(fields);
        const last = !initial || currentIndex === STEPS.length - 1;
        if (initial && last) drawConsent(fields);
        nav.classList.toggle('is-submit', last);
        next.classList.toggle('button--next', !last);
        next.textContent = last ? (initial ? STEP_CONSENT.submit_button_text : appointment.submitButtonText) : '次へ';
        prev.hidden = currentIndex === 0;
        // 自動遷移するSTEP1は操作ボタンを表示せず、STEP2以降は表示する。
        nav.hidden = currentIndex === 0 && isAutoAdvanceStep();
        showError(submitError);
        renderBanner();
        updateScreen();
        // リンクを表示する時点で規約を先読みする。
        if (showGiftTerms && initial && currentIndex === 0) loadTerms(giftTermsUrl).catch(() => {});
        if (initial && last) {
            if (showGiftTerms) loadTerms(giftTermsUrl).catch(() => {});
            loadTerms(STEP_CONSENT.privacy_policy_url).catch(() => {});
        }
        refreshButton();
        if (initial && animate && !prefersReducedMotion() && fields.animate) {
            fields.animate([{ opacity: .72 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
        }
        scrollPageToTop(initial ? fields.querySelector('h2') : phaseMessage.querySelector('h2'));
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
            : laterBanner;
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
        if (firstStep && showGiftTerms) {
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
        const mode = state.screen !== 'initial' || (currentIndex > 0 && !hasLaterBanner) || (mobileLayout.matches && currentIndex >= 2)
            ? 'none' : currentIndex === 0 ? 'first' : 'later';
        if (bannerState.mode === mode) return;
        const wrap = byId('step-banner');
        const previous = bannerState;
        const fromHeight = wrap.getBoundingClientRect().height;
        const fromGap = getComputedStyle(wrap).marginBottom;
        previous.animation?.cancel();
        const transition = bannerState = { mode };
        wrap.style.height = '';
        wrap.style.marginBottom = '';
        wrap.querySelectorAll('video').forEach(el => el.pause());
        const empty = mode === 'none';
        wrap.classList.toggle('is-empty', empty);
        wrap.inert = empty;
        wrap.setAttribute('aria-hidden', String(empty));

        const animate = (toHeight, onFinish) => {
            const toGap = getComputedStyle(wrap).marginBottom;
            if (!previous.mode || prefersReducedMotion() || !wrap.animate ||
                (Math.abs(fromHeight - toHeight) <= 1 && fromGap === toGap)) {
                onFinish?.();
                return;
            }
            const animation = wrap.animate([
                { height: fromHeight + 'px', marginBottom: fromGap },
                { height: toHeight + 'px', marginBottom: toGap }
            ], { duration: 220, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
            transition.animation = animation;
            animation.onfinish = () => {
                if (bannerState !== transition) return;
                onFinish?.();
                animation.cancel();
                transition.animation = null;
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
        if (!previous.mode || prefersReducedMotion()) return;
        const resize = () => {
            if (bannerState !== transition) return;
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

    // 共通モーダル
    function openModal(dialog, closeButton) {
        document.body.classList.add('modal-open');
        dialog.showModal();
        closeButton.focus({ preventScroll: true });
    }

    function closeModal(dialog, trigger) {
        if (!dialog.open) return;
        dialog.close();
        document.body.classList.remove('modal-open');
        trigger?.focus({ preventScroll: true });
    }

    function bindModal(dialog, closeButton, onClose, questionId = () => null) {
        closeButton.setAttribute('aria-label', '閉じる');
        closeButton.onclick = () => {
            if (!dialog.open) return;
            trackButton('close_modal', questionId());
            onClose();
        };
        dialog.addEventListener('cancel', e => {
            e.preventDefault();
            onClose();
        });
        dialog.addEventListener('click', e => {
            if (e.target === dialog) onClose();
        });
    }

    // 規約モーダル
    function termsUrl() {
        const { default: defaultUrl, campaigns } = UTM_RULES.giftTerms;
        return getDynamicAssetUrl(defaultUrl, campaigns);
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
        if (!giftTermsUrl) return;
        trackLink('gift_terms');
        return openDocumentModal(giftTermsUrl, GIFT_TERMS_CONFIG);
    }

    async function openDocumentModal(url, config) {
        if (busy || modal.open) return;
        cancelQuestionScroll();
        cancelButtonScroll();
        const trigger = document.activeElement;
        const revision = ++termsRevision;
        const body = byId('gift-terms-body');
        const stillCurrent = () => revision === termsRevision && !busy && !form.hidden && !modal.open;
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
            link.onclick = () => trackLink(config === GIFT_TERMS_CONFIG ? 'gift_terms_fallback' : 'privacy_policy_fallback');
            body.replaceChildren(node('p', '', config.error_text), link);
        }
        modal.setAttribute('aria-label', config.dialog_label);
        const closeButton = byId('ok-gift-terms-modal');
        body.scrollTop = 0;
        documentTrigger = trigger;
        openModal(modal, closeButton);
    }

    function closeGiftTermsModal() {
        termsRevision++;
        closeModal(modal, documentTrigger);
        documentTrigger = null;
    }
    // Thanks共通見出し・電子書籍ボタン
    function renderThanksHeading(element, config, ebook = false) {
        const intro = node('p');
        // 信頼済みの設定文言のみHTMLとして扱う。
        intro.innerHTML = config.introduction || '';
        element.replaceChildren(node('h2', '', config.title), intro);
        if (ebook) {
            if (extraEbook?.url) element.append(createEbookButton(extraEbook, 'book_chapter'));
            if (STEP_EBOOK.url) element.append(createEbookButton());
        }
        return element;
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
        icon.setAttribute('class', 'decorative-icon ' + cls);
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.innerHTML = paths;
        return icon;
    }

    function createEbookButton(config = STEP_EBOOK, linkId = 'ebook') {
        const a = node('a', 'button button--primary button--external');
        const url = new URL(config.url, window.location.href);
        for (const [key, value] of new URLSearchParams(window.location.search)) {
            if (!url.searchParams.has(key)) url.searchParams.set(key, value);
        }
        setExternalLink(a, url.href);
        a.onclick = () => trackLink(linkId);
        a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.append(
            decorativeIcon('button-icon', '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/>'),
            document.createTextNode(config.buttonText),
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
        if (!date || date < today) return false;
        if (date > today || time === appointment.other.value) return true;
        const hour = parseInt(time, 10);
        return Number.isFinite(hour) && new Date().getHours() < hour;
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
            createImage('appointment-consultation-image', info.image, info.imageAlt ?? info.title),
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
            const group = node('div', 'appointment-summary-group');
            const label = node('span', 'appointment-summary-label', pref.label);
            const row = button('appointment-summary-row', '');
            row.setAttribute('aria-haspopup', 'dialog');
            row.setAttribute('aria-controls', dialog.id);
            const value = node('span', 'appointment-summary-value');
            const change = node('span', 'appointment-summary-change', appointment.changeButtonText);
            change.setAttribute('aria-hidden', 'true');
            row.append(
                decorativeIcon('appointment-summary-icon', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>'),
                value, change,
                decorativeIcon('appointment-summary-chevron', '<path d="m9 6 6 6-6 6"/>'));
            row.onclick = () => openCalendar(index);
            group.append(label, row);
            summary.append(group);
            return { row, value, change };
        });

        function updateSummary() {
            state.appointments.forEach((selected, index) => {
                const { row, value, change } = summaryRows[index];
                const filled = !!selected.date && !!selected.time;
                value.textContent = filled ? formatAppointment(selected) : appointment.selectButtonText;
                row.classList.toggle('is-filled', filled);
                change.hidden = !filled;
                row.setAttribute('aria-label', prefs[index].label + '：' + value.textContent +
                    (filled ? '、' + appointment.changeButtonText : ''));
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
            cancelButtonScroll();
            cancelQuestionScroll();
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
            cancelButtonScroll();
        }

        function saveSelection(date, time, other = '') {
            if (preferredIndex === null || busy) return;
            if (!availableTime(parseAppointmentDate(date), time)) {
                updateSelectedCells();
                return;
            }
            state.appointments[preferredIndex] = { date, time, other };
            trackComplete(prefs[preferredIndex].key);
            if (time !== appointment.other.value) reported.delete(prefs[preferredIndex].key + '_time_other');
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

    // 回答確定・計測・画面遷移
    function reportEvent(q, value, gaValue) {
        const signature = JSON.stringify(value);
        if (reported.get(q.id) === signature) return;
        sendGaEvent(q, gaValue);
        reported.set(q.id, signature);
    }

    function report(q, value) {
        const gaValue = q.answer_method === 'text-pair' || ['tel','email'].includes(q.type || q.answer_method)
            ? '[REDACTED]' : q.id === STEP_CONSENT.id ? 'true' : value;
        reportEvent(q, value, gaValue);
    }

    function reportAppointments() {
        appointment.preferences.forEach(({ key, label }, i) => {
            const { date, time, other } = state.appointments[i];
            reportEvent({ id: key + '_date', item: '面談希望日時（' + label + '）' }, { date, time }, undefined);
            const id = key + '_time_other';
            if (time === appointment.other.value) {
                reportEvent({ id, item: '面談希望時間（' + label + 'その他）' }, other, other);
            } else reported.delete(id);
        });
    }

    function commitGroup() {
        const entries = currentQuestions().map(q => {
            const value = normalValue(q, read(q));
            return { q, value, valid: valid(q, value) };
        });
        const first = entries.find(entry => !entry.valid);
        if (first) {
            entries.forEach(({ q, valid }) => setError(q, !valid));
            controls.get(first.q.id)?.group.querySelector('input, button')?.focus();
            return false;
        }
        entries.forEach(({ q, value }) => {
            if (q.answer_method !== 'single-choice') state.answers.set(q.id, value);
            report(q, value);
        });
        return true;
    }

    function validateAll() {
        for (const [index, questions] of STEPS.entries()) {
            const invalid = new Set(questions.filter(q => !valid(q)));
            if (!invalid.size) continue;
            currentIndex = index;
            renderStep();
            questions.forEach(q => setError(q, invalid.has(q)));
            return false;
        }
        return true;
    }

    async function advance() {
        if (busy || state.screen === 'thanks') return;
        cancelAutoAdvance();
        if (state.screen === 'appointment') {
            if (!validAppointments()) {
                showError(submitError, duplicateAppointment(...state.appointments)
                    ? appointment.duplicateMessage : STEP_VALIDATION.appointment);
                refreshButton();
                return;
            }
            reportAppointments();
            await finishFlow();
            return;
        }
        if (!commitGroup()) return;
        if (currentIndex === STEPS.length - 1) {
            if (!validateAll()) return;
            report(STEP_CONSENT, true);
            await finishFlow();
        } else {
            if (currentIndex === 0) {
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
    function buildPayload(isAdditional, data) {
        const payload = { ...data, 'Session ID': state.currentSessionId };
        const sourceMatch = window.location.pathname.match(/^\/tob\/(casm|cyberace|google|salesforce|docusign|quanz|cybozu)(?:\/|$)/);
        if (sourceMatch) payload.utm_source = sourceMatch[1];
        if (isAdditional) payload.isAdditionalData = true;
        return payload;
    }

    function reportConversion(userResponses) {
        if (STEP_PREVIEW_ENABLED) return;
        if (window.LeadAnalytics) window.LeadAnalytics.pushLeadAttributes({
            userResponses,
            utmParameters: state.utmParameters,
            formVariant: window.location.pathname
        });
        if (!window.dataLayer) return;
        const { email_address, phone_number, last_name, first_name } = userResponses;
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
        if (busy || state.screen === 'thanks') return;
        const isAdditional = state.screen === 'appointment';
        const data = isAdditional ? appointmentPayload() : initialPayload();
        busy = true;
        const originalText = next.textContent;
        next.textContent = STEP_SENDING.text;
        refreshButton();
        setSending(true);
        showError(submitError);
        try {
            if (!STEP_PREVIEW_ENABLED) {
                const url = getDynamicAssetUrl(GAS_WEB_APP_URL_DEFAULT, GAS_WEB_APP_URL_CAMPAIGN);
                await fetch(url, {
                    method: 'POST', mode: 'no-cors', cache: 'no-cache',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify(buildPayload(isAdditional, data))
                });
                // no-cors のため、ここではネットワーク送信の完了のみ確認できる。
            } else {
                // プレビューでも送信中画面を確認できるよう、短時間だけ表示する。
                await new Promise(resolve => setTimeout(resolve, 650));
            }
        } catch (error) {
            console.error('フォームの通信エラー:', error);
            showError(submitError, STEP_SEND_ERROR);
            return;
        } finally {
            busy = false;
            setSending(false);
            next.textContent = originalText;
            refreshButton();
            if (!submitError.hidden) next.focus({ preventScroll: true });
        }
        if (isAdditional) {
            showThanks();
        } else {
            try { reportConversion(data); } catch (error) { console.error('計測エラー:', error); }
            state.screen = 'appointment';
            currentIndex = 0;
            renderStep();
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
        const footerContent = node('div', 'container thanks-footer-content');
        const address = node('address', 'thanks-address', config.address);
        const licenses = node('p', 'thanks-licenses');
        config.licenses.forEach(line => licenses.append(node('span', '', line)));
        footerContent.append(node('p', 'thanks-company', config.company), address, licenses,
            node('small', 'thanks-copyright', config.copyright));
        footer.replaceChildren(footerContent);
    }

    function renderThanks() {
        const page = thanksPage;
        const config = STEP_THANKS;
        const section = (title, cls = '') => {
            const el = node('section', 'panel' + (cls ? ' ' + cls : ''));
            el.append(node('h3', '', title));
            return el;
        };
        const hero = renderThanksHeading(node('div', 'thanks-heading'), config);

        const flow = section(config.flow.title);
        const image = createImage('thanks-flow-image', config.flow.image, config.flow.imageAlt ?? config.flow.title);
        const callout = node('div', 'thanks-callout');
        callout.append(node('h4', '', config.flow.callTitle));
        config.flow.callMessages.forEach(msg => callout.append(node('p', '', msg)));
        flow.append(node('p', '', config.flow.description), image, callout);

        const answers = section(config.answers.title);
        const addRow = (list, label, value, wide = false) => {
            const row = node('div', 'thanks-answer-row' + (wide ? ' thanks-answer-wide' : ''));
            row.append(node('dt', '', label), node('dd', '', String(value)));
            list.append(row);
        };
        const details = node('dl', 'thanks-answer-list');
        config.answers.rows.forEach(row => {
            row.forEach(id => {
                const q = questionMap.get(id);
                const value = read(q);
                let display = value;
                if (q.answer_method === 'text-pair') display = value.filter(Boolean).join(' ');
                else if (q.answer_method === 'single-choice') {
                    const label = state.answers.get(q.id)?.label;
                    // 選択肢のレイアウト用改行は回答一覧では詰めて表示する。
                    display = String(label ?? value)
                        .replace(/ *[\r\n]+ */g, '');
                }
                if (display === '' || display == null) return;
                addRow(details, q.item, display, row.length === 1);
            });
        });
        state.appointments.forEach((value, index) => {
            addRow(details, config.answers.appointmentLabelPrefix + ' ' + appointment.preferences[index].label,
                formatAppointment(value, true), true);
        });
        answers.append(details);

        const library = STEP_EBOOK.url ? section(config.library.title, 'thanks-library') : null;
        if (library) {
            const ebook = createEbookButton();
            ebook.id = 'thanks-ebook-link';
            library.append(node('p', '', config.library.description));
            if (extraEbook?.url) library.append(createEbookButton(extraEbook, 'book_chapter'));
            library.append(ebook);
        }

        const contact = section(config.contact.title, 'thanks-contact');
        const phone = node('a', 'thanks-phone');
        const phoneIcon = createImage('thanks-phone-icon', config.contact.phoneIcon);
        phoneIcon.setAttribute('aria-hidden', 'true');
        phone.append(phoneIcon, node('span', '', config.contact.phone));
        setExternalLink(phone, 'tel:' + config.contact.phone.replace(/[^0-9+]/g, ''));
        phone.onclick = () => trackLink('contact_phone');
        const hours = node('p', 'thanks-hours');
        config.contact.hours.forEach(line => hours.append(node('span', '', line)));
        contact.append(phone, hours);

        page.replaceChildren(hero, answers, flow, ...(library ? [library] : []), contact);
    }

    function showThanks() {
        termsRevision++;
        state.screen = 'thanks';
        renderThanks();
        updateScreen();
        renderBanner();
        scrollPageToTop(thanksPage.querySelector('.thanks-heading h2'));
    }

    // 開発用プレビュー
    // 開発用のサンプル回答。実在の顧客データは使用しない。
    function seedPreviewQuestion(q) {
        const sampleChoices = {
            has_investment: 'まだ投資をしていない',
            annual_income: '1000～1099万',
            assets: '1000〜2999万',
            occupation: '会社員（上場企業）',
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
            const opt = options.find(o => optionValue(o) === sampleChoices[q.id]) || options[0];
            if (!opt) return;
            value = opt;
        } else if (q.answer_method === 'text-pair') {
            value = q.inputs.map(input => sampleInputs[input.key] || 'テスト');
        } else if (q.answer_method === 'text') {
            value = sampleInputs[answerKey(q)] || (q.type === 'email' ? 'preview@example.invalid'
                : q.type === 'tel' ? '09012345678' : 'テスト');
        } else return;
        state.answers.set(q.id, value);
    }

    function initializePreview() {
        const target = STEP_PREVIEW_TARGET;
        const match = /^step([1-9]\d*)$/.exec(target);
        const requestedIndex = match ? Number(match[1]) - 1 : 0;
        const complete = target === 'appointment' || target === 'thanks';
        // 初期ステップは未選択のまま、到達済みの質問とSTEP5の入力欄だけを補完。
        currentIndex = complete ? 0 : requestedIndex < STEPS.length ? requestedIndex : 0;
        const seedCount = complete || currentIndex === STEPS.length - 1 ? STEPS.length : currentIndex;
        STEPS.slice(0, seedCount).flat().forEach(seedPreviewQuestion);
        if (!complete) return false;
        state.screen = 'appointment';
        currentIndex = 0;
        if (target !== 'thanks') return false;

        // 最終Thanksには、現在の日付を基準とした未来の希望日時を表示する。
        state.appointments = appointment.preferences.map((_, index) => {
            const date = appointmentToday();
            date.setDate(date.getDate() + index + 1);
            return { date: dayString(date), time: appointment.timeSlots[0].value, other: '' };
        });
        showThanks();
        return true;
    }

    // イベント登録・初期実行
    bindModal(modal, byId('ok-gift-terms-modal'), closeGiftTermsModal);
    mobileLayout.addEventListener('change', renderBanner);

    next.addEventListener('click', () => {
        if (busy || next.disabled || nav.hidden || state.screen === 'thanks') return;
        trackButton(state.screen === 'appointment' ? 'request_appointment'
            : currentIndex === STEPS.length - 1 ? 'request_material' : 'next');
        return advance();
    });
    prev.addEventListener('click', () => {
        if (!busy && currentIndex > 0 && state.screen === 'initial') {
            trackButton('back');
            currentIndex--;
            renderStep();
        }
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
            const question = currentQuestions().find(q => controls.get(q.id)?.group.contains(e.target));
            if (question) scrollToUnanswered(question);
        }
    });

    if (STEP_PREVIEW_ENABLED) {
        // 本番画面と同じデザインを確認できるよう、表示用のバッジ等は追加しない。
        if (initializePreview()) return;
    }
    if (state.screen === 'initial' && currentIndex === 0) prepareBanner('later');
    renderStep(false);
    track('form_view');
});
