/**
 * Fails when a tap, or something that loads, moves or resizes anything that stays on screen, and when
 * text shows for a moment and goes again by itself, such as "Loading" or a screen on the way to another.
 *
 *   npm run check:steady
 *
 * Plays through a built app in headless Chrome against made-up server answers. Cards move by design,
 * so what is inside `data-moves` is left out. Set CHROME to use another browser, and ONLY=phone:game
 * to run one part.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { FakeRoom } from "./fake-room.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), "steady-"));
const DIST = process.env.DIST ?? path.join(TEMP, "dist");
const CHROME =
    process.env.CHROME ??
    ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(
        (file) => fs.existsSync(file)
    );
const SCREENS = { phone: [390, 844], small: [320, 568], desktop: [1280, 800] };
/** How long to watch after each tap. */
const WATCH_MS = 200;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Made-up server answers, slow enough for the page to show without them first

const base64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
// Every browser plays as the same person, in a room of its own. The end of the token tells them apart.
const TOKEN = `${base64({ alg: "none" })}.${base64({ session_id: "me", username: "test-otter", exp: 4102444800 })}`;
let sessions = 0;
/** How long an answer takes, and a message in a room. */
const ANSWER_MS = 300;
const MESSAGE_MS = 120;
const rooms = new Map();
const roomOf = (token = "") => rooms.get(token) ?? rooms.set(token, new FakeRoom(MESSAGE_MS)).get(token);
const MISTAKES = [1, 0, 2, 1, 1, 0, 1, 0, 2, 0, 3, 2, 4, 2, 3, 1, 4, 3, 2, 5, 3, 2, 3, 4, 2];
const TAGS = ["split_set", "held_two", "too_low", "broke_five_card", "should_pass"];

const recentGames = (filter) => {
    const count = filter === "human_only" ? 3 : 12;
    return Array.from({ length: count }, (_, i) => ({
        game_id: `${filter}-${i}`,
        completed_at: new Date(Date.UTC(2026, 0, 20 - i, 9, 5)).toISOString(),
        winner_uuid: i % 3 ? "other" : "me",
        cards_remaining: i % 3 ? i : 0,
        final_score: 0,
        had_bots: filter !== "human_only",
        opponents: [1, 2, 3].map((seat) => ({
            player_uuid: `p${seat}`,
            display_name: `growing-quetzal-${seat}`,
            won: false,
            is_bot: filter !== "human_only",
        })),
    }));
};

const answer = (url) => {
    const filter = url.searchParams.get("game_filter") ?? url.searchParams.get("filter") ?? "all";
    const isFew = filter === "human_only";
    switch (url.pathname) {
        case "/session":
            return { session_id: `${TOKEN}.${++sessions}`, username: "test-otter" };
        case "/session/validate":
            return { avatar: null };
        case "/rooms":
            return [{ id: "quietotter", host_name: "a", status: "waiting", player_count: 2 }];
        case "/room/current":
            return {
                room: { id: "unbiasedcorgi", host_name: "a", status: "playing", player_count: 4 },
                is_connected: false,
                has_active_game: true,
            };
        case "/room/quietfox/stats":
            return null;
        case "/online":
            return { online_players: 3 };
        case "/player/me/stats":
            return {
                player_uuid: "me",
                display_name: "test-otter",
                summary: isFew
                    ? { games_played: 3, wins: 1, win_rate: 0.33, current_win_streak: 0, best_win_streak: 1 }
                    : { games_played: 1234, wins: 402, win_rate: 0.326, current_win_streak: 2, best_win_streak: 6 },
                play_style: { total_passes: 900, total_single_plays: 1400, total_pair_plays: 500, total_triple_plays: 60, total_five_card_plays: 310 },
                splits: {},
                recent_form: {},
            };
        case "/player/me/tendencies": {
            const games = MISTAKES.slice(0, isFew ? 3 : undefined).map((count, i) => ({
                game_id: `g${i}`,
                turns: 9,
                mistakes: Array.from({ length: count }, (_, k) => ({ sequence: 3 + k, tag: TAGS[(i + k) % TAGS.length], cost: 2 })),
            }));
            // In two goes, as for a player with many games
            const isFirst = !answer.asked?.has(filter);
            (answer.asked ??= new Set()).add(filter);
            return {
                games: isFirst ? games.slice(0, Math.max(3, games.length - 8)) : games,
                games_to_check: games.length,
                situations: isFew
                    ? []
                    : [
                          { situation: "single", turns: 120, mistakes: 22 },
                          { situation: "lead", turns: 80, mistakes: 9 },
                          { situation: "pair", turns: isFirst ? 8 : 50, mistakes: 4 },
                      ],
            };
        }
    }
    if (/^\/player\/me\/.*games/.test(url.pathname)) {
        return { games: recentGames(filter).slice(0, Number(url.searchParams.get("limit") ?? 20)) };
    }
    return null;
};

const answerRoom = async (request, url) => {
    const room = roomOf(request.headers.authorization?.slice("Bearer ".length));
    const details = { id: room.id, host_name: "test-otter", status: "ONLINE", player_count: room.players.length };
    const bot = url.pathname.match(/^\/room\/quietfox\/bot\/?(.*)$/);
    if (bot && request.method === "POST") {
        let body = "";
        for await (const chunk of request) body += chunk;
        return room.addBot(JSON.parse(body).difficulty);
    }
    await sleep(ANSWER_MS);
    if (bot) return room.removeBot(bot[1]) ?? {};
    if (url.pathname === "/room/current" && room.players.length > 1) {
        return { room: details, is_connected: false, has_active_game: room.hasGame };
    }
    return url.pathname === "/room" || url.pathname === "/room/quietfox/join" ? details : undefined;
};

const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (url.pathname.startsWith("/api/")) {
        url.pathname = url.pathname.slice(4);
        let body = url.pathname.startsWith("/room") ? await answerRoom(request, url) : undefined;
        if (body === undefined) {
            body = answer(url);
            await sleep(url.pathname.endsWith("tendencies") ? 700 : ANSWER_MS);
        }
        response.writeHead(body ? 200 : 404, { "content-type": "application/json" });
        return response.end(JSON.stringify(body));
    }
    let file = path.join(DIST, url.pathname);
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        file = path.join(DIST, "index.html");
    }
    response.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
});

server.on("upgrade", (request, socket) => roomOf(request.headers["sec-websocket-protocol"]).connect(request, socket));

// Runs in the page

const IN_PAGE = `(() => {
    // The same cards every time
    let seed = SEED;
    const random = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    // Bots without pauses
    localStorage.setItem("bigtwo.settings", JSON.stringify({ speed: "instant" }));
    Math.random = random;
    Crypto.prototype.getRandomValues = (array) => {
        for (let i = 0; i < array.length; i++) array[i] = Math.floor(random() * 4294967296);
        return array;
    };

    const WATCHED = "h1, h2, h3, p, ul, ol, li, dl, nav, main, header, section, button, a, [role=group], [role=img]";
    // Their own size must hold too. The rest may hold longer or shorter text, if that moves nothing.
    const SOLID = "button, a, nav, section, [role=group]";
    const visible = () => {
        const scope = [...document.querySelectorAll("[role=dialog]")].pop() ?? document;
        return [...scope.querySelectorAll(WATCHED)].filter(
            (e) => !e.closest("[data-moves], [aria-hidden=true]") && e.checkVisibility({ visibilityProperty: true })
        );
    };
    const describe = (e) =>
        e.tagName.toLowerCase() + " " + JSON.stringify((e.getAttribute("aria-label") || e.innerText || e.className || "").replace(/\\s+/g, " ").slice(0, 50));
    let before = null;
    let found = new Map();
    const compare = () => {
        if (!before) return;
        for (const [e, old] of before) {
            if (!e.isConnected || !e.checkVisibility({ visibilityProperty: true })) continue;
            const now = e.getBoundingClientRect();
            const changes = ["x", "y", ...(e.matches(SOLID) ? ["width", "height"] : [])]
                .filter((side) => Math.abs(now[side] - old[side]) > 1)
                .map((side) => side + " " + Math.round(old[side]) + "→" + Math.round(now[side]));
            if (changes.length && !found.has(e)) found.set(e, describe(e) + ": " + changes.join(", "));
        }
    };
    window.steady = {
        // Buttons shrink a little while pressed, so look at where things are without transforms
        start: () => { found = new Map(); before = new Map(visible().map((e) => [e, e.getBoundingClientRect()])); },
        stop: () => { compare(); before = null; return [...found.values()]; },
    };

    // Text that came and went without a tap in between. In a game the moves do that by design.
    const FLASH_MS = 900;
    let shown = new Map();
    let lastTap = 0;
    let flashes = new Set();
    const isFaint = (e) => {
        const late = e.closest(".late");
        return late !== null && Number(getComputedStyle(late).opacity) < 0.2;
    };
    const readText = (now) => {
        const next = new Map();
        if (document.body && !document.querySelector("[data-hand-card]")) {
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const text = walker.currentNode.data.replace(/\\s+/g, " ").trim();
                const e = walker.currentNode.parentElement;
                if (!/[a-z]{3}/i.test(text) || e.closest("script, style, .sr-only") || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || isFaint(e)) continue;
                next.set(text, shown.get(text) ?? now);
            }
        }
        for (const [text, since] of shown) {
            if (!next.has(text) && now - since < FLASH_MS && lastTap <= since) flashes.add(JSON.stringify(text.slice(0, 60)) + " showed for " + Math.round(now - since) + " ms");
        }
        shown = next;
    };
    window.steady.flashes = () => { const all = [...flashes]; flashes = new Set(); return all; };
    window.steady.tapped = () => { lastTap = performance.now(); };
    const tick = () => { compare(); readText(performance.now()); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
})()`;

const openBrowser = async (name, port) => {
    const chrome = spawn(
        CHROME,
        ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(TEMP, name)}`, "--no-first-run", "--no-sandbox", "--hide-scrollbars", "about:blank"],
        { stdio: "ignore" }
    );
    let page;
    for (let i = 0; i < 80 && !page; i++) {
        await sleep(200);
        page = await fetch(`http://127.0.0.1:${port}/json`)
            .then((response) => response.json())
            .then((targets) => targets.find((target) => target.type === "page"))
            .catch(() => undefined);
    }
    if (!page) throw new Error("Chrome did not start");
    const socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve) => (socket.onopen = resolve));
    const waiting = new Map();
    let id = 0;
    socket.onmessage = ({ data }) => {
        const message = JSON.parse(data);
        waiting.get(message.id)?.(message);
        waiting.delete(message.id);
    };
    const send = (method, params = {}) =>
        new Promise((resolve, reject) => {
            const call = ++id;
            const timer = setTimeout(() => reject(new Error(`No answer to ${method}`)), 15_000);
            waiting.set(call, (message) => {
                clearTimeout(timer);
                resolve(message.result);
            });
            socket.send(JSON.stringify({ id: call, method, params }));
        });
    const run = async (expression) => {
        const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
    };
    return { send, run, close: () => chrome.kill() };
};

/** Finds a button or link by its label or text. */
const find = (pattern) =>
    `[...document.querySelectorAll("button, a")].find((e) => !e.disabled && e.checkVisibility({ visibilityProperty: true }) && ${pattern}.test(((e.getAttribute("aria-label") ?? "") + " " + e.innerText).trim().replace(/\\s+/g, " ")))`;

const parts = {
    async home({ open, watch, tap }) {
        await open("/", "/Deal me in/");
        await watch("the server answering", 1200);
        for (const level of ["AI", "Expert", "Easy"]) await tap(`/^${level}$/`);
    },

    async game({ open, go, watch, tap, run, until, count, noFlashes }) {
        // As the home page deals one without a connection: straight to the table
        await open("/", "/test-otter/");
        await run(`history.replaceState({ usr: { level: "easy" }, key: "deal" }, "", "/offline"), setTimeout(() => location.reload())`);
        await sleep(300);
        await until("document.querySelector('[data-hand-card]')");
        if (await run("/New game/.test(document.body.innerText)")) throw new Error("The list of games showed first");
        await noFlashes("dealing without a connection");
        let isReviewed = false;
        for (const end = Date.now() + 90_000; Date.now() < end; ) {
            await watch("the bots playing", 120);
            if (await run(`/^(You won|So close|.* won\\.)/m.test(document.body.innerText) && !!(${find("/^Play again$/")}) && !!document.querySelector('[aria-label="Results"]')`)) {
                isReviewed = true;
                break;
            }
            if (await run(`!(${find("/^Pass$/")}) && !/Your lead|Start with/.test(document.body.innerText)`)) continue;
            if (await run(`!!(${find("/^Pick /")})`)) {
                await tap("/^Pick /");
                await tap("/^Clear$/");
                await tap("/^Pick /");
                await go("/^Play .*[a-z0-9]$/", "playing a hand");
            } else if (await run(`!!(${find("/^Pass$/")})`)) {
                await go("/^Pass$/", "passing");
            } else {
                await run("document.querySelector('[data-hand-card]').click()");
                await go("/^Play .+/", "playing a card");
            }
        }
        if (!isReviewed) throw new Error("The game did not end");
        await watch("the moves being checked", 2500);
        await until(`/No clear mistakes|Biggest slip|Costliest move/.test(document.body.innerText)`);
        await go("/^Review/");
        await until("document.querySelector('nav[aria-label=\"Your choices\"]')");
        await watch("the win chances loading", 1500);
        const turns = await count('nav[aria-label="Your choices"] button');
        for (let i = 0; i < turns; i++) {
            await tap("//", `choice ${i + 1}`, `document.querySelectorAll('nav[aria-label="Your choices"] button')[${i}]`);
            await tap("/^(Expert|Next best)\\b/");
            await tap("/^You\\b/");
            if (i % 4 === 0) {
                await tap("/^Watch it play out$/");
                await watch("the moves playing out", 1000);
            }
        }
    },

    /** A table with bots on the server: in, a game, another game, out and back in. */
    async bots({ open, go, until, run, noFlashes, watch }) {
        const hand = "document.querySelector('[data-hand-card]')";
        const play = async () => {
            await until(hand);
            await run(`steady.tapped(), ${hand}.click()`);
            await go("/^Play .+/");
            await until(find("/^Play again$/"));
        };
        await open("/", "/test-otter/");
        await sleep(1000);
        await go("/^Deal me in$/");
        await play();
        await noFlashes("dealing from the home page");
        await sleep(1000);
        await go("/^Play again$/");
        await until(hand);
        await noFlashes("playing again");
        await go("/^Leave game/");
        await go("/^Leave$/");
        await go("/^Back to your table/");
        await until(hand);
        await noFlashes("coming back to a game");
        await play();
        await go("/^Back to room/");
        await until("/quietfox/.test(document.body.innerText)");
        await watch("the room after a game", 1000);
    },

    async friends({ open, go, until, run, tap, watch }) {
        const seatOf = (text) => run(`[...document.querySelectorAll("main ul > li")].findIndex((li) => /${text}/.test(li.innerText))`);
        const add = async (level, seat) => {
            const button = `document.querySelectorAll("main ul > li")[${seat}].querySelector('[aria-label="Add ${level} bot"]')`;
            await tap("//", `adding a bot to seat ${seat + 1}`, button, 800);
            const found = await seatOf(`${level} bot`);
            if (found !== seat) throw new Error(`The ${level} bot sat in seat ${found + 1}, not ${seat + 1}`);
        };
        await open("/", "/test-otter/");
        await sleep(1000);
        await go("/Play with friends/");
        await until("/quietfox/.test(document.body.innerText)");
        await watch("the room opening", 1000);
        await add("Expert", 3);
        await add("Easy", 1);
        await add("AI", 2);
        await tap("/^Remove bot-/", "Remove", undefined, 800);
        await add("Easy", 1);
        await tap("/^I.m ready$/", "ready", undefined, 500);
        await go("/^Deal$/");
        await until("document.querySelector('[data-hand-card]')");
        await watch("the deal", 300);
    },

    async progress({ open, watch, tap }) {
        await open("/me/stats", "/Your games/");
        await watch("the moves being checked", 2200);
        await tap("/^Bots$/", undefined, undefined, 2200);
        await tap("/^All$/", undefined, undefined, 1500);
    },

    async settings({ open, go, tap }) {
        await open("/", "/Deal me in/");
        await go("/^Settings/");
        for (const choice of ["Fan", "Spread", "Suggest hands", "Auto-pass when nothing beats", "Slow", "Instant", "Normal", "Ink", "Porcelain", "Jade"]) {
            await tap(`/^${choice}/`);
        }
    },
};

const check = async (screen, part, port) => {
    const problems = [];
    const { send, run, close } = await openBrowser(`${screen}-${part}`, port);
    try {
        const [width, height] = SCREENS[screen];
        await send("Page.enable");
        await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
        await send("Page.addScriptToEvaluateOnNewDocument", { source: IN_PAGE.replace("SEED", process.env.SEED ?? "7") });

        const until = async (expression, ms = 20_000) => {
            for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) {
                if (await run(`!!(${expression})`).catch(() => false)) return;
            }
            throw new Error(`Waited too long for ${expression}\n${await run("document.body.innerText.slice(0, 600)")}`);
        };
        const noFlashes = async (what) => {
            const moved = await run("steady.flashes()");
            if (moved.length) problems.push({ what, moved });
        };
        const watch = async (what, ms = WATCH_MS, action) => {
            await run("steady.start()");
            if (action) await run(`steady.tapped(), ${action}`);
            await sleep(ms);
            const moved = await run("steady.stop()");
            if (moved.length) problems.push({ what, moved });
            await noFlashes(what);
        };
        /** Something that leads to another screen, or that changes this one on purpose. */
        const go = async (pattern) => {
            await until(find(pattern));
            await run(`steady.tapped(), (${find(pattern)}).click()`);
            await sleep(100);
        };
        const tap = async (pattern, what = pattern, element = find(pattern), ms) => {
            if (await run(`!!(${element})`)) {
                await watch(`tapping ${what}`, ms, `(${element}).click()`);
            }
        };
        const open = async (url, text) => {
            await send("Page.navigate", { url: `http://localhost:${server.address().port}${url}` });
            await until(`${text}.test(document.body?.innerText) && document.fonts.status === "loaded"`);
        };
        const count = (selector) => run(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
        await parts[part]({ open, go, watch, tap, run, until, count, noFlashes });
        await noFlashes("the end");
        if (await run("document.documentElement.scrollWidth > innerWidth")) {
            problems.push({ what: "the page", moved: ["is wider than the screen"] });
        }
        if (process.env.SHOTS) {
            const { data } = await send("Page.captureScreenshot", { format: "png" });
            fs.writeFileSync(path.join(process.env.SHOTS, `${screen}-${part}.png`), Buffer.from(data, "base64"));
        }
    } finally {
        close();
    }
    return problems;
};

const main = async () => {
    if (!CHROME) throw new Error("Chrome was not found. Set CHROME to its path.");
    await new Promise((resolve) => server.listen(Number(process.env.PORT ?? 4179), resolve));
    const origin = `http://localhost:${server.address().port}`;
    if (!process.env.DIST) {
        const build = spawnSync("npx", ["vite", "build", "--outDir", DIST, "--logLevel", "error"], {
            cwd: ROOT,
            stdio: "inherit",
            env: { ...process.env, VITE_API_URL: `${origin}/api`, VITE_WS_URL: origin.replace("http", "ws") },
        });
        if (build.status) throw new Error("The build failed");
    }
    const jobs = Object.keys(SCREENS)
        .flatMap((screen) => Object.keys(parts).map((part) => [screen, part]))
        .filter((job) => !process.env.ONLY || job.join(":").includes(process.env.ONLY))
        // The long ones first, so that the short ones fill the gaps
        .sort(([, a], [, b]) => (b === "game") - (a === "game"));
    let failures = 0;
    // Apart for each PORT, so that two checks can run side by side
    let port = 5400 + server.address().port;
    // Two at a time: each one is a browser
    const work = async () => {
        for (let job = jobs.shift(); job; job = jobs.shift()) {
            const name = job.join(", ");
            const problems = await check(...job, port++).catch((error) => [{ what: "error", moved: [error.message] }]);
            failures += problems.length;
            console.log(problems.length ? `✗ ${name}` : `✓ ${name}`);
            for (const { what, moved } of problems) {
                console.log(`    ${what}\n${moved.slice(0, 6).map((line) => `        ${line}`).join("\n")}`);
            }
        }
    };
    await Promise.all([work(), work()]);
    server.close();
    fs.rmSync(TEMP, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    console.log(failures ? `\n${failures} steps moved or flashed something.` : "\nNothing moved or flashed.");
    process.exit(failures ? 1 : 0);
};

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
