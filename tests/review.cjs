const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
let JSDOM;
try { ({ JSDOM } = require("jsdom")); }
catch { ({ JSDOM } = require(process.env.JSDOM_MODULE)); }
const dist = process.argv[2] || "dist";
const name = fs.readdirSync(path.join(dist, "assets")).find(f => /^index-.+\.js$/.test(f));
const js = fs.readFileSync(path.join(dist, "assets", name), "utf8")
  .replaceAll("import.meta.url", JSON.stringify("https://site.test/mesto/assets/" + name));
const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
const { window: w } = new JSDOM(html, { url: "https://site.test/mesto/", runScripts: "outside-only" });
const calls = [];
const imageChecks = [];
w.Image = class {
  set src(url) {
    imageChecks.push({
      url,
      succeed: () => this.onload(),
      fail: () => this.onerror(),
    });
  }

  removeAttribute() {}
};
let rejectProfile = false, finishProfile;
const me = { _id: "me", name: "Учебный профиль", about: "Тестовое описание", avatar: "https://images.test/a.jpg" };
const author = { _id: "other", name: "Другой автор" };
const makeCard = (_id, owner, name = "Тестовая карточка", link = "https://images.test/c.jpg") => ({ _id, owner, name, link, likes: [], createdAt: "2025-01-19T10:00:00Z" });
let cards = [makeCard("own", me), makeCard("other", author)];
w.fetch = async (url, opts) => {
  const u = new URL(url);
  assert.equal(u.origin, "https://mesto.nomoreparties.co");
  assert(u.pathname.startsWith("/v1/fixture-group/"));
  assert.equal(opts.headers.authorization, "fixture-not-a-real-token");
  assert.equal(opts.redirect, "error");
  const route = u.pathname.slice("/v1/fixture-group".length);
  const data = opts.body && JSON.parse(opts.body);
  calls.push([route, opts.method, data]);
  const send = payload => ({ ok: true, status: 200, json: async () => structuredClone(payload) });
  if (route === "/cards" && opts.method === "GET") return send(cards);
  if (route === "/users/me" && opts.method === "GET") return send(me);
  if (route === "/users/me" && opts.method === "PATCH") {
    if (rejectProfile) return { ok: false, status: 503 };
    await new Promise(resolve => { finishProfile = resolve; });
    Object.assign(me, data);
    return send(me);
  }
  if (route === "/users/me/avatar" && opts.method === "PATCH") return send(Object.assign(me, data));
  if (route === "/cards" && opts.method === "POST") {
    const card = makeCard("new", me, data.name, data.link);
    cards.unshift(card);
    return send(card);
  }
  if (route === "/cards/new" && opts.method === "DELETE") {
    cards = cards.filter(c => c._id !== "new");
    return { ok: true, status: 204 };
  }
  if (route === "/cards/likes/own") {
    const card = cards.find(c => c._id === "own");
    card.likes = opts.method === "PUT" ? [me] : [];
    return send(card);
  }
  throw Error("Unexpected request: " + opts.method + " " + route);
};
const $ = s => w.document.querySelector(s);
const count = s => w.document.querySelectorAll(s).length;
const click = s => $(s).click();
const fill = (s, value) => {
  $(s).value = value;
  $(s).dispatchEvent(new w.Event("input", { bubbles: true }));
};
const submit = s => $(s).dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
const flush = () => new Promise(resolve => setImmediate(resolve));
const opened = s => assert($(s).classList.contains("popup_is-opened"));
const close = () => click(".popup_is-opened .popup__close");
(async () => {
  w.eval(js); await flush();
  assert.equal($(".connection-form"), null);
  if (process.env.CHECK_MISSING === "1") {
    assert.equal(calls.length, 0);
    assert.match($(".app-status").textContent, /не заданы/);
    console.log("OK: no real or demo network requests without credentials");
    return;
  }
  assert.deepEqual(calls.map(x=>x.slice(0,2)), [["/cards","GET"],["/users/me","GET"]]);
  assert.equal($(".profile__title").textContent, me.name);
  assert.equal(count(".card"), 2);
  assert.equal(count(".card__control-button_type_delete"), 1);
  click(".card__like-button"); await flush();
  assert.equal($(".card__like-count").textContent,"1");
  assert.equal($(".card__like-button").getAttribute("aria-pressed"), "true");
  cards[0].likes.push(author);
  click(".card__control-button_type_info"); await flush();
  assert.deepEqual(calls.at(-1).slice(0,2), ["/cards","GET"]);
  opened(".popup_type_info");
  assert.deepEqual([...w.document.querySelectorAll(".popup__info-description")].map(el=>el.textContent),[me.name,"19 января 2025 г.","2"]);
  assert.deepEqual([...w.document.querySelectorAll(".popup__list-item")].map(el=>el.textContent),[me.name,author.name]);
  close();
  click(".card__like-button"); await flush();
  assert.equal($(".card__like-count").textContent, "0");
  click(".profile__add-button");
  const form=".popup_type_new-card form";
  assert($(form+" button[type=submit]").disabled);
  fill("#place-name","123"); assert.equal($("#place-name").getAttribute("aria-invalid"),"true");
  fill("#place-name","Новое место"); fill("#place-link","ftp://images.test/file.jpg");
  const before = calls.length;
  submit(form); await flush(); assert.equal(calls.length,before);
  assert($(form+" button[type=submit]").disabled);
  assert.equal(imageChecks.length, 0);
  fill("#place-link", "https://images.test/page");
  submit(form);
  assert.equal(imageChecks.at(-1).url, "https://images.test/page");
  assert($(form+" button[type=submit]").disabled);
  assert.equal(calls.length, before);
  imageChecks.at(-1).fail(); await flush();
  assert.equal(calls.length, before);
  assert.equal(count(".card"), 2);
  opened(".popup_type_new-card");
  assert.match($(form + " .form-status").textContent, /прямую ссылку/);
  assert.equal($("#place-link").value, "https://images.test/page");
  assert(!$(form+" button[type=submit]").disabled);
  fill("#place-link","https://images.test/new.jpg");
  submit(form);
  assert.equal(imageChecks.at(-1).url, "https://images.test/new.jpg");
  assert.equal(calls.length, before);
  imageChecks.at(-1).succeed(); await flush();
  assert.equal(count(".card"),3); assert.equal($(".card__title").textContent,"Новое место");
  click(".card__image"); opened(".popup_type_image"); close();
  click(".card__control-button_type_delete"); opened(".popup_type_remove-card"); close();
  assert.equal(count(".card"),3);
  click(".card__control-button_type_delete"); submit(".remove-form"); await flush();
  assert.equal(count(".card"),2);
  click(".profile__image"); fill("#user-avatar","https://images.test/avatar.jpg");
  submit(".popup_type_edit-avatar form"); await flush();
  assert.match($(".profile__image").style.backgroundImage,/avatar\.jpg/);
  const oldName = me.name;
  const promoInput = "#author-promo";
  const promoBadge = $(".profile__promo-badge");
  const profileForm = ".popup_type_edit form";
  const profileSubmit = profileForm + " button[type=submit]";
  assert(promoBadge.hidden);
  click(".profile__edit-button"); fill("#user-name","Новое имя");
  fill(promoInput, "mst-2026-ru");
  assert.equal($("#author-promo-error").textContent, "Формат: MST-2026-RU");
  assert($(profileSubmit).disabled);
  const beforeInvalidPromo = calls.length;
  submit(profileForm); await flush();
  assert.equal(calls.length, beforeInvalidPromo);
  assert(promoBadge.hidden);
  fill(promoInput, "MST-2026-RU");
  assert.equal($("#author-promo-error").textContent, "");
  assert(!$(profileSubmit).disabled);
  submit(profileForm); await flush();
  assert.equal($(profileSubmit).textContent,"Сохранение…");
  assert.equal($(".profile__title").textContent,oldName);
  assert(promoBadge.hidden);
  assert.deepEqual(calls.at(-1), ["/users/me", "PATCH", { name: "Новое имя", about: me.about }]);
  finishProfile(); await flush();
  assert.equal($(".profile__title").textContent,"Новое имя");
  assert(!promoBadge.hidden);
  assert.equal(promoBadge.textContent, "PRO-автор");
  assert.equal(w.localStorage.getItem("mesto:author-promo:me"), "MST-2026-RU");
  rejectProfile = true;
  click(".profile__edit-button"); fill("#user-name","Другое имя");
  assert.equal($(promoInput).value, "MST-2026-RU");
  fill(promoInput, "");
  submit(profileForm); await flush();
  opened(".popup_type_edit");
  assert.match($(".popup_type_edit .form-status").textContent,/503/);
  assert.equal($(".profile__title").textContent, "Новое имя");
  assert(!$(profileSubmit).disabled);
  assert(!promoBadge.hidden);
  rejectProfile = false;
  submit(profileForm); await flush();
  finishProfile(); await flush();
  assert(promoBadge.hidden);
  assert.equal(w.localStorage.length,0); assert.equal(w.sessionStorage.length,0);
  assert.deepEqual(new Set(calls.map(([r,m])=>m+" "+r)), new Set(["GET /cards","GET /users/me","PATCH /users/me","PATCH /users/me/avatar","POST /cards","DELETE /cards/new","PUT /cards/likes/own","DELETE /cards/likes/own"]));
  console.log("OK: API wiring and card information; validation; promo badge and persistence; loading/errors");
})().catch(err => { console.error(err); process.exitCode = 1; });
