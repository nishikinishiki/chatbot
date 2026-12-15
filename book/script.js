"use strict";
// 確定した実績のみ登録。期間・順位・出典を確認してから追加する。
const verifiedRankings = [];
// URL に ?ranking=preview を付けたときだけ掲載イメージを表示する。
const previewRankings = [
  {store:"丸善丸の内本店",rank:1,category:"新書ランキング",period:"12/24〜12/30"},
  {store:"丸善日本橋店",rank:1,category:"新書ランキング",period:"12/20〜12/26"},
  {store:"紀伊國屋書店 大手町ビル店",rank:1,category:"新書ランキング",period:"12/28〜12/29"}
];
const preview = new URLSearchParams(location.search).get("ranking") === "preview";
const section = document.getElementById("rankings");
const list = document.getElementById("ranking-list");
const note = document.getElementById("rank-preview-note");
for (const item of (preview ? previewRankings : verifiedRankings)) {
  if (!item.store || !Number.isInteger(item.rank) || item.rank < 1 || !item.category || !item.period) continue;
  let url;
  if (!preview) {
    try { url = new URL(item.source); } catch { continue; }
    if (url.protocol !== "https:") continue;
  }
  const card = document.createElement("article"); card.className = "rank-card";
  const heading = document.createElement("h3"); heading.textContent = item.store;
  const category = document.createElement("p"); category.className="rank-category"; category.textContent=item.category;
  const medal=document.createElement("div"); medal.className="rank-medal";
  const rank = document.createElement("strong"); rank.textContent = item.rank;
  const unit = document.createElement("small"); unit.textContent="位"; rank.append(unit); medal.append(rank);
  const won=document.createElement("p"); won.className="rank-won"; won.textContent="獲得";
  const period = document.createElement("p"); period.className="rank-period"; period.textContent=item.period;
  card.append(heading,category,medal,won,period);
  if (url) {const source=document.createElement("a");source.href=url.href;source.textContent="出典";source.target="_blank";source.rel="noopener noreferrer";card.append(source);}
  list.append(card);
}
if (list.children.length) {
  section.hidden=false;
  if (preview) {
    note.hidden=false;
    section.querySelector(".rank-kicker").textContent="ランキング掲載時のデザイン";
  }
}
