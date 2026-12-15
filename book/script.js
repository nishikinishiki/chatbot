"use strict";
// 確認済みのランキング実績のみ追加する。未確定の順位や販売計画は掲載しない。
// 例: { store: "書店名", rank: 1, category: "新書ランキング", period: "集計期間", source: "https://..." }
const verifiedRankings = [];
const section = document.getElementById("rankings");
const list = document.getElementById("ranking-list");
for (const item of verifiedRankings) {
  if (!item.store || !Number.isInteger(item.rank) || item.rank < 1 || !item.category || !item.period || !item.source) continue;
  let url;
  try { url = new URL(item.source); } catch { continue; }
  if (url.protocol !== "https:") continue;
  const card = document.createElement("article"); card.className = "rank-card";
  const heading = document.createElement("h3"); heading.textContent = item.store;
  const category = document.createElement("p"); category.textContent = item.category;
  const rank = document.createElement("strong"); rank.textContent = "第" + item.rank + "位";
  const period = document.createElement("p"); period.textContent = item.period;
  const source = document.createElement("a"); source.href = url.href; source.textContent = "出典"; source.target = "_blank"; source.rel = "noopener noreferrer";
  card.append(heading, category, rank, period, source); list.append(card);
}
if (list.children.length) section.hidden = false;
