import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const type = {
  ".css": "text/css",
  ".html": "text/html",
  ".jpg": "image/jpeg",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};
const profile = {
  _id: "local-demo-author",
  name: "Демо автор",
  about: "Учебный профиль Mesto",
  avatar: "/src/images/avatar.jpg",
};
const cards = [
  { name: "Озеро Байкал", photo: "baikal.jpg", author: "Vyacheslav Argenberg" },
  { name: "Горы Приэльбрусья", photo: "elbrus.jpg", author: "Riadchikova" },
  { name: "Мраморное озеро", photo: "ruskeala.jpg", author: "dr_tr" },
].map(({ name, photo, author }, index) => ({
  _id: `demo-photo-${index + 1}`,
  name,
  link: `/src/images/demo/${photo}`,
  owner: { _id: `demo-photographer-${index + 1}`, name: author },
  likes: [],
}));

const readJson = async (request) => {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 8192) throw new Error("Too large");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
};

const respond = (response, payload, status = 200) => {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(payload === undefined ? undefined : JSON.stringify(payload));
};

const serveDemo = async (request, response, path) => {
  const method = request.method;
  if (path === "/users/me") {
    if (method === "PATCH") {
      const { name, about } = await readJson(request);
      Object.assign(profile, { name, about });
    }
    return respond(response, profile);
  }
  if (path === "/users/me/avatar" && method === "PATCH") {
    const { avatar } = await readJson(request);
    profile.avatar = avatar;
    return respond(response, profile);
  }
  if (path === "/cards") {
    if (method === "POST") {
      const { name, link } = await readJson(request);
      const card = { _id: randomUUID(), name, link, owner: profile, likes: [], createdAt: new Date().toISOString() };
      cards.unshift(card);
      return respond(response, card, 201);
    }
    return respond(response, cards);
  }
  const [, like, id] = path.match(/^\/cards(\/likes)?\/([\w-]+)$/) || [];
  const index = cards.findIndex((card) => card._id === id);
  if (index < 0) return respond(response, { error: "Card not found" }, 404);
  if (like) {
    const card = cards[index];
    card.likes = method === "PUT" ? [profile] : [];
    return respond(response, card);
  }
  if (method === "DELETE") {
    cards.splice(index, 1);
    return respond(response, undefined, 204);
  }
  return respond(response, { error: "Unknown route" }, 404);
};

const server = createServer(async (request, response) => {
  try {
    const path = new URL(request.url, "http://127.0.0.1").pathname;
    const base = "/v1/local-demo";
    if (path.startsWith(base + "/")) {
      if (request.headers.authorization !== "local-preview") return respond(response, undefined, 401);
      return await serveDemo(request, response, path.slice(base.length));
    }

    if (path !== "/" && !path.startsWith("/src/")) return respond(response, undefined, 404);
    const file = resolve(root, path === "/" ? "index.html" : "." + path);
    if (path !== "/" && !file.startsWith(resolve(root, "src") + sep)) return respond(response, undefined, 404);
    let content = await readFile(file);
    if (path === "/") {
      const demoNotice = '<p class="page__section" style="color:#ddd;font-size:13px;margin:12px auto">Локальная демоверсия Mesto · вариант 6</p>';
      content = content.toString("utf8").replace("<main", demoNotice + "<main");
    }
    if (path === "/src/scripts/components/api.js") {
      content = 'import.meta.env = { VITE_MESTO_COHORT: "local-demo", VITE_MESTO_TOKEN: "local-preview" };\n' +
        content.toString("utf8").replace('"https://mesto.nomoreparties.co"', "window.location.origin");
    }
    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": type[extname(file)] || "application/octet-stream",
    });
    response.end(content);
  } catch {
    respond(response, undefined, 404);
  }
});

server.listen(Number(process.argv[2] || 0), "127.0.0.1", () => {
  const address = "http://127.0.0.1:" + server.address().port + "/";
  profile.avatar = new URL(profile.avatar, address).href;
  process.stdout.write(`Демоверсия Mesto доступна по адресу ${address}\n`);
});
