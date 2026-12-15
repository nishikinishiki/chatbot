"use strict";

// 書籍キャンペーンのフォームURL。utm_campaign=book は固定する。
const config = {
  formUrl: "/step_ad/?utm_campaign=book",
  verifiedRankings: []
};

const previewRankings = [
  { store: "丸善丸の内本店", rank: 1, category: "新書ランキング", period: "12/24〜12/30" },
  { store: "丸善日本橋店", rank: 1, category: "新書ランキング", period: "12/20〜12/26" },
  { store: "紀伊國屋書店 大手町ビル店", rank: 1, category: "新書ランキング", period: "12/28〜12/29" }
];

function getSafeUrl(value, base = location.href) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value, base);
    return ["https:", "http:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

function configureFormLinks() {
  const url = getSafeUrl(config.formUrl);
  if (!url) return;
  const incoming = new URLSearchParams(location.search);
  // 流入元のUTM・広告クリックIDを引き継ぐ。フォームURLの既存値は優先する。
  const clickIds = new Set(["gclid", "yclid", "fbclid"]);
  for (const [key, value] of incoming) {
    if ((key.startsWith("utm_") || clickIds.has(key)) && !url.searchParams.has(key)) url.searchParams.set(key, value);
  }
  document.querySelectorAll("[data-form-cta]").forEach(link => {
    link.href = url.href;
  });
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderRankings() {
  const preview = new URLSearchParams(location.search).get("ranking") === "preview";
  const section = document.getElementById("rankings");
  const list = document.getElementById("ranking-list");
  const entries = preview ? previewRankings : config.verifiedRankings;
  const fragment = document.createDocumentFragment();
  for (const item of entries) {
    if (!item.store || !Number.isInteger(item.rank) || item.rank < 1 || !item.category || !item.period) continue;
    const source = preview ? null : getSafeUrl(item.source);
    if (!preview && (!source || source.protocol !== "https:")) continue;
    const card = element("article", "rank-card");
    const rank = element("strong", "", String(item.rank));
    rank.append(element("small", "", "位"));
    card.append(element("h3", "", item.store), element("p", "rank-category", item.category),
      rank, element("p", "rank-won", "獲得"), element("p", "rank-period", item.period));
    if (source) {
      const link = element("a", "", "出典");
      link.href = source.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      card.append(link);
    }
    fragment.append(card);
  }
  if (!fragment.childNodes.length) return;
  list.replaceChildren(fragment);
  section.hidden = false;
  if (preview) document.getElementById("rank-preview-note").hidden = false;
}

configureFormLinks();
renderRankings();
