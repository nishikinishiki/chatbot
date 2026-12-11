// 1. GAS
const GAS_WEB_APP_URL_DEFAULT = 'https://script.google.com/macros/s/AKfycbw34NMk9KeS7ZF6LGJqXXl1by6fgUeZV6CKPuMWv1Bvlm5TYp3sbIK-I5TV-V567LeTzg/exec';
const GAS_WEB_APP_URL_CAMPAIGN = {
    '/tob/salesforce': 'https://script.google.com/macros/s/AKfycbweN_fLMgYzpcmgjaxOyiFCyOzlc7lwaLWSeCrNH0juLHR4WADrRyN1iRV2G0NK-WRy/exec',
    '/tob/cyberace'  : 'https://script.google.com/macros/s/AKfycbweN_fLMgYzpcmgjaxOyiFCyOzlc7lwaLWSeCrNH0juLHR4WADrRyN1iRV2G0NK-WRy/exec',
    '/tob/casm'      : 'https://script.google.com/macros/s/AKfycbweN_fLMgYzpcmgjaxOyiFCyOzlc7lwaLWSeCrNH0juLHR4WADrRyN1iRV2G0NK-WRy/exec',
    '/tob/google'    : 'https://script.google.com/macros/s/AKfycbweN_fLMgYzpcmgjaxOyiFCyOzlc7lwaLWSeCrNH0juLHR4WADrRyN1iRV2G0NK-WRy/exec',
    '/tob/docusign'  : 'https://script.google.com/macros/s/AKfycbweN_fLMgYzpcmgjaxOyiFCyOzlc7lwaLWSeCrNH0juLHR4WADrRyN1iRV2G0NK-WRy/exec',
    '/tob/quanz'     : 'https://script.google.com/macros/s/AKfycbweN_fLMgYzpcmgjaxOyiFCyOzlc7lwaLWSeCrNH0juLHR4WADrRyN1iRV2G0NK-WRy/exec',
    '/tob/cybozu'    : 'https://script.google.com/macros/s/AKfycbweN_fLMgYzpcmgjaxOyiFCyOzlc7lwaLWSeCrNH0juLHR4WADrRyN1iRV2G0NK-WRy/exec',
    '/tob/allads'    : 'https://script.google.com/macros/s/AKfycbweN_fLMgYzpcmgjaxOyiFCyOzlc7lwaLWSeCrNH0juLHR4WADrRyN1iRV2G0NK-WRy/exec',
    '/step'          : 'https://script.google.com/macros/s/AKfycbwHqwCamV_kYVzbA2h5Tsv4YUWsW9B53TYA4uHRKwaFoDkISb3WwL4rxZmNcvbtzzpN5g/exec',
    '/step_ad'       : 'https://script.google.com/macros/s/AKfycbwHqwCamV_kYVzbA2h5Tsv4YUWsW9B53TYA4uHRKwaFoDkISb3WwL4rxZmNcvbtzzpN5g/exec',
    '/cyberace'      : 'https://script.google.com/macros/s/AKfycbwHqwCamV_kYVzbA2h5Tsv4YUWsW9B53TYA4uHRKwaFoDkISb3WwL4rxZmNcvbtzzpN5g/exec',
    '/casm'          : 'https://script.google.com/macros/s/AKfycbwHqwCamV_kYVzbA2h5Tsv4YUWsW9B53TYA4uHRKwaFoDkISb3WwL4rxZmNcvbtzzpN5g/exec'
};

// 2. ファビコン
const FAVICON_URL = '/common/images/favicon.png';

// 3. 質問者アイコン
const ICON_DEFAULT = '/common/images/icon_jp.png';
const ICON_CAMPAIGN = {
    'fbtrg': '/common/images/icon_woman.png',
    '/tob/salesforce': '/common/images/icon_woman.png',
    '/tob/cyberace'  : '/common/images/icon_woman.png',
    '/tob/casm'      : '/common/images/icon_woman.png',
    '/tob/google'    : '/common/images/icon_woman.png',
    '/tob/docusign'  : '/common/images/icon_woman.png',
    '/tob/quanz'     : '/common/images/icon_woman.png',
    '/tob/cybozu'    : '/common/images/icon_woman.png',
    '/tob/allads'    : '/common/images/icon_woman.png'
};

// 4. バナー
const BANNER_DEFAULT = [
    '/common/images/banner_tosin_ekichika.webp',
];
const BANNER_CAMPAIGN = {
    // mail
    'mail_': '/common/images/banner_mail.jpg',

    // tob
    '/cyberace'      : '/common/images/banner_cyberace.jpg',
    '/casm'          : '/common/images/banner_casm.jpg',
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
    'ALA_gift_ebook_87234174': '/common/images/banner_700.jpg',
    'ALA_gift_ebook_90002343': '/common/images/banner_700.jpg',
    'ALA_gift_ebook_13247489': '/common/images/banner_700.jpg',
    'ALA_gift_ebook_4082951637': '/common/images/banner_261204.webp',
    'ALA_gift_': '/common/images/banner_no1_appeal.jpg',
    'BKR_gift_': '/common/images/banner_no1_appeal.jpg',
    'GMO_gift_': '/common/images/banner_no1_appeal.jpg',
    'CRS_gift_': '/common/images/banner_no1_appeal.jpg',

    //meta広告
    'like_dining_d': '/common/images/banner_like-dining_d.webp',
    'like_dining_c': '/common/images/banner_ebook_like-dining_c.jpg',
    'like_dining_b': '/common/images/banner_ebook_like-dining_b.jpg',
    'like_dining': '/common/images/banner_ebook_like-dining.jpg',
    'fbtrg_anax&&like_suv': '/common/images/banner_ebook_like-suv_anax.webp',
    'like_suv_d': '/common/images/banner_like-suv_d.webp',
    'like_suv_c': [
        '/common/images/banner_no1.mp4',
        '/common/images/banner_gift.webp'
    ],
    'like_suv_b': '/common/images/banner_ebook_like-suv_b.jpg',
    'like_suv': '/common/images/banner_ebook_like-suv.jpg',
    'fbtrg_anax&&like_watch': '/common/images/banner_ebook_like-watch_anax.webp',
    'like_watch_c': '/common/images/banner_like-watch_c.webp',
    'like_watch_b': [
        '/common/images/banner_no1.mp4',
        '/common/images/banner_gift.webp'
    ],
    'like_watch': '/common/images/banner_ebook_like-watch.jpg',
    'like_hotel_b': '/common/images/banner_like-hotel_b.webp',
    'like_hotel_a': '/common/images/banner_like-hotel_a.webp',
    'like_wine': [
        '/common/images/banner_no1.mp4',
        '/common/images/banner_gift.webp'
    ],
    'no1_': [
        '/common/images/banner_no1.mp4',
        '/common/images/banner_gift.webp'
    ],
    '1500over': [
        '/common/images/banner_1500over.mp4',
        '/common/images/banner_gift.webp'
    ],
    'area_': [
        '/common/images/banner_no1.mp4',
        '/common/images/banner_gift.webp'
    ],
    'renova_': [
        '/common/images/banner_no1.mp4',
        '/common/images/banner_gift.webp'
    ],
    'osaka': [
        '/common/images/banner_no1.mp4',
        '/common/images/banner_gift.webp'
    ],
    'ebook_': '/common/images/banner_ebook.webp',
    'JprBN_a_gift': '/common/images/banner_ebook_meta.webp',
    'JprBN_b_gift': '/common/images/banner_ebook_meta.webp',
    'JprBN_g_gift': '/common/images/banner_woman_g.webp',
    'JprBN_h_gift': '/common/images/banner_woman_h.webp',
    'fbtrg': '/common/images/banner_no1_appeal.jpg'
};

// ステップ型フォーム：STEP2以降（後半フローを含む）のバナー
const BANNER_STEP_DEFAULT = [
    '/common/images/form_bn.webp',
];
const BANNER_STEP_CAMPAIGN = {
};

// ステップ型フォームの進呈条件（URLパス・UTMで出し分け）
const GIFT_TERMS_URL_DEFAULT = '/terms.html';
const GIFT_TERMS_URL_CAMPAIGN = {
    'gift_up_campaign': '/terms_hp.html',
};

// 5. CSS
const STYLE_DEFAULT = '/common/css/style.css';
const STYLE_CAMPAIGN = {
    'fbtrg': '/common/css/style-2.css',
};
