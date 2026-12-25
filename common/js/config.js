// 1. GAS
const GAS_WEB_APP_URL_DEFAULT = 'https://script.google.com/macros/s/AKfycbw34NMk9KeS7ZF6LGJqXXl1by6fgUeZV6CKPuMWv1Bvlm5TYp3sbIK-I5TV-V567LeTzg/exec';
const GAS_WEB_APP_URL_CAMPAIGN = {
    '/tob/salesforce': 'https://script.google.com/macros/s/AKfycbxaQG5xYjyWikhV12281p0Q53f9QuCnIUkbYfiJ0x0CJfjKGtBZ-xot87VrsK5cx1ev/exec',
    '/tob/cyberace'  : 'https://script.google.com/macros/s/AKfycbxaQG5xYjyWikhV12281p0Q53f9QuCnIUkbYfiJ0x0CJfjKGtBZ-xot87VrsK5cx1ev/exec',
    '/tob/casm'      : 'https://script.google.com/macros/s/AKfycbxaQG5xYjyWikhV12281p0Q53f9QuCnIUkbYfiJ0x0CJfjKGtBZ-xot87VrsK5cx1ev/exec',
    '/tob/google'    : 'https://script.google.com/macros/s/AKfycbxaQG5xYjyWikhV12281p0Q53f9QuCnIUkbYfiJ0x0CJfjKGtBZ-xot87VrsK5cx1ev/exec',
    '/tob/docusign'  : 'https://script.google.com/macros/s/AKfycbxaQG5xYjyWikhV12281p0Q53f9QuCnIUkbYfiJ0x0CJfjKGtBZ-xot87VrsK5cx1ev/exec',
    '/tob/quanz'     : 'https://script.google.com/macros/s/AKfycbxaQG5xYjyWikhV12281p0Q53f9QuCnIUkbYfiJ0x0CJfjKGtBZ-xot87VrsK5cx1ev/exec',
    '/tob/cybozu'    : 'https://script.google.com/macros/s/AKfycbxaQG5xYjyWikhV12281p0Q53f9QuCnIUkbYfiJ0x0CJfjKGtBZ-xot87VrsK5cx1ev/exec',
    '/tob/allads'    : 'https://script.google.com/macros/s/AKfycbxaQG5xYjyWikhV12281p0Q53f9QuCnIUkbYfiJ0x0CJfjKGtBZ-xot87VrsK5cx1ev/exec',
    '/step'          : 'https://script.google.com/macros/s/AKfycbwHqwCamV_kYVzbA2h5Tsv4YUWsW9B53TYA4uHRKwaFoDkISb3WwL4rxZmNcvbtzzpN5g/exec',
    '/step_ad'       : 'https://script.google.com/macros/s/AKfycbwHqwCamV_kYVzbA2h5Tsv4YUWsW9B53TYA4uHRKwaFoDkISb3WwL4rxZmNcvbtzzpN5g/exec'
};

// 2. ファビコン
const FAVICON_URL = '/common/images/favicon.png';

// 3. 質問者アイコン
const ICON_DEFAULT = '/common/images/icon_jp.png';
const ICON_CAMPAIGN = {
    'fbtrg': '/common/images/icon_woman.png',
};

// チャットのヘッダー
const CHAT_HEADER_TITLE_CAMPAIGN = {
    '20261225': 'JPリターンズ 資料請求（無料）',
};

// 4. バナー
const BANNER_DEFAULT = [
    '/common/images/banner_tosin_ekichika.webp',
];
const BANNER_CAMPAIGN = {
    // 書籍キャンペーン
    'hp_gift_ebook&&ebook_sample': '/common/images/banner_ebook_sample_hp.webp',
    'fbtrg_&&ebook_sample_a': '/common/images/banner_ebook_sample_meta.webp',
    'fbtrg_&&ebook_sample_c': '/common/images/banner_ebook_sample_meta.webp',
    'fbtrg_&&ebook_sample_g': '/common/images/banner_ebook_sample_meta_3.webp',

    // mail
    'mail_SBI_insweb&&20261225': '/common/images/banner_mail_tax.jpg',
    'mail_zuu': '/common/images/banner_mail_green.jpg',
    'mail_': '/common/images/banner_mail.jpg',

    // tob
    '/tob/salesforce': '/common/images/banner_salesforce.jpg',
    '/tob/cyberace'  : '/common/images/banner_cyberace.jpg',
    '/tob/casm'      : '/common/images/banner_casm.jpg',
    '/tob/google'    : '/common/images/banner_google.jpg',
    '/tob/docusign'  : '/common/images/banner_docusign.jpg',
    '/tob/quanz'     : '/common/images/banner_quanz.jpg',
    '/tob/cybozu'    : '/common/images/banner_cybozu.jpg',
    '/tob/allads'    : '/common/images/banner_allads.webp',

    //HP
    'hp_gift_ebook': '/common/images/banner_ebook_propertylist.png',
    'hp_gift_': '/common/images/banner_hp.webp',
    'wk_gift_': '/common/images/banner_hp.webp',

    //アフィリエイト広告
    'ALA_gift_ebook_4362': '/common/images/banner_buzz_260512.webp',
    'ALA_gift_ebook_2529': '/common/images/261217_ala_form.webp',
    'ALA_gift_ebook_87234174': '/common/images/banner_700.jpg',
    'ALA_gift_ebook_90002343': '/common/images/banner_700.jpg',
    'ALA_gift_ebook_13247489': '/common/images/banner_700.jpg',
    'ALA_gift_ebook_4082951637': '/common/images/banner_261204.webp',
    'ALA_gift_': '/common/images/banner_no1_appeal.jpg',
    'BKR_gift_': '/common/images/banner_no1_appeal.jpg',
    'GMO_gift_': '/common/images/banner_no1_appeal.jpg',
    'CRS_gift_': '/common/images/banner_no1_appeal.jpg',

    //meta広告
    'Owner_': '/common/images/261224_owner_form.jpg',
    'newyear_a': '/common/images/newyear_form_a.jpg',
    'newyear_b': '/common/images/newyear_form_b.jpg',
    'figures_i': '/common/images/261224_figures_form.jpg',
    'figures_j': '/common/images/261224_figures_form.jpg',
    'ebook_d': '/common/images/261223_ebook_form.jpg',
    'ebook_e': '/common/images/261223_ebook_form.jpg',
    'ebook_f': '/common/images/261223_ebook_form.jpg',
    'ebook_g': '/common/images/261223_ebook_form.jpg',
    'stripes_a': '/common/images/261223_stripes_form_a.jpg',
    'stripes_b': '/common/images/261223_stripes_form_b.jpg',
    'stripes_c': '/common/images/261223_stripes_form_c.jpg',
    'stripes_d': '/common/images/261223_stripes_form_d.jpg',
    'stripes_e': '/common/images/261223_stripes_form_e.jpg',
    'stripes_f': '/common/images/261223_stripes_form_f.jpg',
    'ana_a': '/common/images/261222_ANA_chatbot_ANA_1.jpg',
    'ana_b': '/common/images/261222_ANA_chatbot_ANA_2.jpg',
    'ana_c': '/common/images/261222_ANA_chatbot_ANA_2.jpg',
    'like_hotel_a': '/common/images/banner_like-hotel_a.jpg',
    'like_hotel_b': '/common/images/banner_like-hotel_b.jpg',
    'like_dining_d': '/common/images/banner_like-dining_d.webp',
    'like_dining_c': '/common/images/banner_ebook_like-dining_c.jpg',
    'like_dining_b': '/common/images/banner_ebook_like-dining_b.jpg',
    'like_dining': '/common/images/banner_ebook_like-dining.jpg',
    'fbtrg_anax&&like_suv': '/common/images/banner_ebook_like-suv_anax.webp',
    'like_suv_d': '/common/images/banner_like-suv_d.webp',
    'like_suv_c': ['/common/images/banner_no1.mp4', '/common/images/banner_gift.webp'],
    'like_suv_b': '/common/images/banner_ebook_like-suv_b.jpg',
    'like_suv': '/common/images/banner_ebook_like-suv.jpg',
    'fbtrg_anax&&like_watch': '/common/images/banner_ebook_like-watch_anax.webp',
    'like_watch_c': '/common/images/banner_like-watch_c.webp',
    'like_watch_b': ['/common/images/banner_no1.mp4', '/common/images/banner_gift.webp'],
    'like_watch': '/common/images/banner_ebook_like-watch.jpg',
    'like_hotel_b': '/common/images/banner_like-hotel_b.jpg',
    'like_hotel_a': '/common/images/banner_like-hotel_a.jpg',
    'like_wine': ['/common/images/banner_no1.mp4', '/common/images/banner_gift.webp'],
    'no1_': ['/common/images/banner_no1.mp4', '/common/images/banner_gift.webp'],
    '1500over': ['/common/images/banner_1500over.mp4', '/common/images/banner_gift.webp'],
    'area_': ['/common/images/banner_no1.mp4', '/common/images/banner_gift.webp'],
    'renova_': ['/common/images/banner_no1.mp4', '/common/images/banner_gift.webp'],
    'osaka': ['/common/images/banner_no1.mp4', '/common/images/banner_gift.webp'],
    'msg_d': '/common/images/banner_msg_e.webp',
    'msg_e': '/common/images/banner_msg_e.webp',
    'msg_f': '/common/images/banner_msg_e.webp',
    'msg_g': '/common/images/banner_msg_g.webp',
    'JprBN_a_gift': '/common/images/banner_ebook_meta.webp',
    'JprBN_b_gift': '/common/images/banner_ebook_meta.webp',
    'JprBN_g_gift': '/common/images/banner_woman_g.webp',
    'JprBN_h_gift': '/common/images/banner_woman_h.webp',
    'fbtrg_jre': '/common/images/banner_stepform.webp',
    'fbtrg_propally': '/common/images/banner_stepform.webp',
    'fbtrg': '/common/images/banner_no1_appeal.jpg',

    //google・yahoo
    'google': '/common/images/banner_stepform.webp',
    'yahoo&&display_2': '/common/images/banner_display_2.webp',
    'yahoo': '/common/images/banner_stepform.webp'
};

// ステップ型フォーム：STEP2以降のバナー
const BANNER_STEP_DEFAULT = [
    '/common/images/form_bn.webp',
];
const BANNER_STEP_CAMPAIGN = {
    '/step_ad&&hp_gift_ebook&&ebook_sample': [],
    '/step_ad&&fbtrg_&&ebook_sample': [],
};

// 5. CSS
const STYLE_DEFAULT = '/common/css/style.css';
const STYLE_CAMPAIGN = {
    'fbtrg': '/common/css/style-2.css',
    'mail_affluent': '/common/css/style-3.css',
};

// ステップ型フォーム：追加の電子書籍ボタン
const STEP_BOOK_EBOOK = {
    url: 'https://library.jpreturns.com/ebook/tokyo-realestate/',
    buttonText: '『東京不動産、大激変』第1章(50頁分)お試し読みはこちら'
};
const STEP_EXTRA_EBOOK_CAMPAIGN = {
    '/step_ad&&hp_gift_ebook&&ebook_sample': STEP_BOOK_EBOOK,
    '/step_ad&&fbtrg_&&ebook_sample': STEP_BOOK_EBOOK,
};
