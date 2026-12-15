"use strict";

// step_ad の書籍キャンペーンだけに適用する設定。
// firstBanner は本番バナーの格納後に差し替える。
// chapterUrl は配布用の電子版1章分のURL確定後に設定する。
(() => {
    const params = new URLSearchParams(window.location.search);
    const path = window.location.pathname.replace(/\/index\.html$/i, "").replace(/\/+$/, "");
    if (path !== "/step_ad" || params.get("utm_campaign") !== "book") return;

    const campaign = {
        firstBanner: "/book/assets/banner-form.svg",
        chapterUrl: ""
    };

    document.documentElement.classList.add("book-campaign");
    document.title = "東京不動産、大激変｜電子版1章分プレゼント";
    document.querySelector('meta[name="description"]')?.setAttribute("content", "アンケートへのご回答で『東京不動産、大激変』の電子版1章分をプレゼント。");
    document.querySelector('meta[property="og:image"]')?.setAttribute("content", "https://chatbot.jpreturns.com/book/assets/cover.jpg");

    // パス完全一致の設定が既存UTMの部分一致より優先される。
    // 他キャンペーンの広告バナーやギフト訴求を表示しない。
    BANNER_CAMPAIGN[path] = campaign.firstBanner;
    BANNER_STEP_CAMPAIGN[path] = [];

    GIFT_TERMS_CONFIG.enabled = false;
    for (let index = 0; index < STEPS.length; index++) {
        STEPS[index] = STEPS[index].filter(question => question.id !== "digital_gift_choice");
    }
    STEP_THANKS.answers.rows = STEP_THANKS.answers.rows
        .map(row => row.filter(id => id !== "digital_gift_choice"))
        .filter(row => row.length);

    STEP_CONSENT.submit_button_text = "無料で1章分を受け取る";
    STEP_INITIAL_THANKS.title = "アンケートへのご回答が完了しました";
    STEP_INITIAL_THANKS.introduction = "アンケートにご回答いただき、ありがとうございます。";
    STEP_EBOOK.buttonText = "電子版1章分を読む";
    STEP_EBOOK.url = campaign.chapterUrl;
    STEP_THANKS.library.title = "電子版1章分のご案内";
    STEP_THANKS.library.description = "以下のリンクから電子版1章分をご覧いただけます。";
})();
