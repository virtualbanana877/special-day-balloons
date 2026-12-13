"use strict";

// 特別な日バルーン
// 自分のプロフィールを開いたとき、登録した記念日にその色の風船を飛ばす。
// お好みで「なんでもない日」も毎日祝える（誕生日以外）。

const RESERVED_PATHS = new Set([
  "home", "explore", "notifications", "messages", "search", "settings",
  "i", "compose", "login", "logout", "signup", "tos", "privacy",
  "about", "download", "jobs", "premium", "verified-orgs", "bookmarks",
  "lists", "communities", "grok", "chat", "articles", "followers",
  "following", "intent", "share", "hashtag", "account", "oauth",
]);

const BALLOON_COLORS = [
  "#f91880", "#1d9bf0", "#ffd400", "#00ba7c",
  "#7856ff", "#ff7a00", "#ff4d4d", "#00c2a8",
];

const MONTHS_EN = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
  july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
};

let celebratedKey = null;
let checkTimer = null;

function profileHandleFromPath() {
  const m = location.pathname.match(/^\/([A-Za-z0-9_]{1,15})\/?$/);
  if (!m) return null;
  if (RESERVED_PATHS.has(m[1].toLowerCase())) return null;
  return m[1].toLowerCase();
}

function ownHandle() {
  // 左ナビの「プロフィール」リンクが自分のハンドルを指す
  const link =
    document.querySelector('a[data-testid="AppTabBar_Profile_Link"]') ||
    document.querySelector('nav a[aria-label="Profile"]') ||
    document.querySelector('nav a[aria-label="プロフィール"]');
  if (!link) return null;
  try {
    const path = new URL(link.href).pathname;
    const m = path.match(/^\/([A-Za-z0-9_]{1,15})\/?$/);
    return m ? m[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

// プロフィールに表示されている誕生日（月日）を拾う。無ければ null。
function birthdayFromProfileText() {
  const candidates = document.querySelectorAll(
    '[data-testid="UserProfileHeader_Items"] span, [data-testid="UserProfileHeader_Items"] a'
  );
  for (const el of candidates) {
    const text = (el.textContent || "").trim();
    let m = text.match(/誕生日[:：]?\s*(?:\d{4}年)?\s*(\d{1,2})月(\d{1,2})日/);
    if (m) return { month: Number(m[1]), day: Number(m[2]) };
    m = text.match(/Born\s+(?:on\s+)?([A-Za-z]+)\s+(\d{1,2})/i);
    if (m && MONTHS_EN[m[1].toLowerCase()]) {
      return { month: MONTHS_EN[m[1].toLowerCase()], day: Number(m[2]) };
    }
  }
  return null;
}

function isToday(month, day) {
  const now = new Date();
  return now.getMonth() + 1 === month && now.getDate() === day;
}

function balloonSvg(color) {
  return (
    '<svg viewBox="0 0 60 110" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<path d="M30 62 q-6 10 0 18 q6 8 0 16 q-4 6 0 12" fill="none" ' +
    'stroke="rgba(120,120,120,.75)" stroke-width="1.6"/>' +
    '<polygon points="26,58 34,58 30,66" fill="' + color + '"/>' +
    '<ellipse cx="30" cy="30" rx="25" ry="29" fill="' + color + '"/>' +
    '<ellipse cx="20" cy="19" rx="7" ry="11" fill="rgba(255,255,255,.45)" ' +
    'transform="rotate(-18 20 19)"/>' +
    "</svg>"
  );
}

// 1色指定なら濃淡のバリエーションに、カラフルなら定番パレットにする
function paletteFor(colors) {
  const palette = [];
  for (const color of colors || []) {
    if (!color || color === "rainbow") {
      palette.push(...BALLOON_COLORS);
      continue;
    }
    const m = /^#([0-9a-f]{6})$/i.exec(color);
    if (!m) {
      palette.push(...BALLOON_COLORS);
      continue;
    }
    const n = parseInt(m[1], 16);
    const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    for (const mix of [0, 0.25, -0.18, 0.45]) {
      const c = rgb.map((v) =>
        Math.round(mix >= 0 ? v + (255 - v) * mix : v * (1 + mix))
      );
      palette.push(
        "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("")
      );
    }
  }
  return palette.length ? palette : BALLOON_COLORS;
}

// 風船が弾ける音を合成する（音声ファイルは持たない）
let popAudioCtx = null;
function playPopSound() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!popAudioCtx) popAudioCtx = new AC();
    if (popAudioCtx.state === "suspended") popAudioCtx.resume();
    const ctx = popAudioCtx;
    const now = ctx.currentTime;
    // 短いノイズの破裂
    const dur = 0.09;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.2);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.5, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(noiseGain).connect(ctx.destination);
    noise.start(now);
    // 低く落ちる「ぽん」という胴鳴り
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520 + Math.random() * 160, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.11);
    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.28, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(oscGain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  } catch {
    // 音が出なくても見た目の弾けは続ける
  }
}

function flyBalloons(opts = {}) {
  document.querySelectorAll(".unbirthday-layer").forEach((el) => el.remove());

  const layer = document.createElement("div");
  layer.className = "unbirthday-layer";

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const count = reduced ? 0 : 18;
  const vw = window.innerWidth || 1200;
  const vh = window.innerHeight || 800;
  const soundOn = opts.sound !== false;

  // X公式の風船に寄せる: 勢いよく上がって画面上部に溜まり、触ると弾ける。
  // 上昇は減速しながら天井へ着く形（平均で画面の高さを約4秒）。
  const balloons = [];
  const palette = paletteFor(opts.colors);
  for (let i = 0; i < count; i++) {
    const el = document.createElement("div");
    el.className = "unbirthday-balloon";
    const size = 34 + Math.random() * 38; // 34–72px
    const color = palette[i % palette.length];
    el.style.width = size + "px";
    el.style.opacity = String(0.88 + Math.random() * 0.12);
    el.innerHTML = balloonSvg(color);
    const startY = vh + 30 + Math.random() * 140;
    const b = {
      el,
      color,
      size,
      x: Math.random() * Math.max(0, vw - size),
      startY,
      targetY: -size * 0.25 + Math.random() * vh * 0.13, // 上部に溜まる
      y: startY,
      duration: (vh + 220) / (215 + Math.random() * 75), // 平均速度215–290px/秒
      swayAmp: 6 + Math.random() * 9,
      swayPeriod: 3.2 + Math.random() * 1.8,
      phase: Math.random() * Math.PI * 2,
      delay: Math.random() * 1.1,
      popped: false,
    };
    el.style.transform = "translate3d(" + b.x + "px," + b.y + "px,0)";

    const pop = () => {
      if (b.popped) return;
      b.popped = true;
      if (soundOn) playPopSound();
      // 破片が散る
      for (let s = 0; s < 9; s++) {
        const shard = document.createElement("div");
        shard.className = "unbirthday-shard";
        shard.style.background = color;
        const angle = (s / 9) * Math.PI * 2 + Math.random() * 0.5;
        const dist = 34 + Math.random() * 42;
        shard.style.left = b.x + b.size / 2 + "px";
        shard.style.top = b.y + b.size * 0.45 + "px";
        shard.style.setProperty("--dx", Math.cos(angle) * dist + "px");
        shard.style.setProperty("--dy", Math.sin(angle) * dist + "px");
        layer.appendChild(shard);
        window.setTimeout(() => shard.remove(), 520);
      }
      el.remove();
    };
    el.addEventListener("pointerenter", pop);
    el.addEventListener("pointerdown", pop);

    layer.appendChild(el);
    balloons.push(b);
  }

  const toast = document.createElement("div");
  toast.className = "unbirthday-toast";
  toast.textContent = opts.message || "🎈 なんでもない日おめでとう";
  layer.appendChild(toast);

  document.body.appendChild(layer);

  if (count > 0) {
    const raf = window.requestAnimationFrame
      ? window.requestAnimationFrame.bind(window)
      : (cb) => window.setTimeout(() => cb(Date.now()), 16);
    let start = null;
    const step = (now) => {
      if (!layer.isConnected) return;
      if (start === null) start = now;
      const t = (now - start) / 1000;
      let alive = false;
      for (const b of balloons) {
        if (b.popped) continue;
        alive = true;
        const age = t - b.delay;
        if (age < 0) continue;
        const p = Math.min(1, age / b.duration);
        const ease = 1 - (1 - p) * (1 - p); // 減速して天井へ
        b.y = b.startY + (b.targetY - b.startY) * ease;
        if (p >= 1) {
          // 溜まった後は小さく漂う
          b.y += 4.5 * Math.sin((age / b.swayPeriod) * Math.PI * 2 + b.phase);
        }
        const sway =
          b.swayAmp * Math.sin((age / b.swayPeriod) * Math.PI * 2 + b.phase);
        const tilt =
          2 * Math.cos((age / b.swayPeriod) * Math.PI * 2 + b.phase);
        b.el.style.transform =
          "translate3d(" + (b.x + sway).toFixed(1) + "px," +
          b.y.toFixed(1) + "px,0) rotate(" + tilt.toFixed(2) + "deg)";
      }
      // 割らずに残った風船は35秒で静かに引っ込む
      if (t > 30) layer.style.opacity = String(Math.max(0, 1 - (t - 30) / 5));
      if (alive && t < 35) {
        raf(step);
      } else {
        layer.remove();
      }
    };
    raf(step);
  } else {
    window.setTimeout(() => layer.remove(), 6000);
  }
}

async function check() {
  const handle = profileHandleFromPath();
  if (!handle) {
    celebratedKey = null;
    return;
  }
  const own = ownHandle();
  if (!own) return; // ナビ描画待ち。次のチェックで拾う
  if (own !== handle) {
    celebratedKey = null;
    return; // 自分のプロフィールだけ
  }

  const today = new Date();
  const key = handle + ":" + today.getFullYear() + "-" +
    (today.getMonth() + 1) + "-" + today.getDate();
  if (celebratedKey === key) return;

  let settings = {};
  try {
    settings = await chrome.storage.sync.get({
      enabled: true,
      unbirthdayMode: false,
      anniversaries: [],
      popSound: true,
      birthdayMonth: null,
      birthdayDay: null,
    });
  } catch {
    settings = { enabled: true };
  }
  if (!settings.enabled) return;

  // 誕生日は設定を優先し、無ければプロフィール表示から拾う。
  // どちらも分からなければ、なんでもない日として祝う。
  let birthday = null;
  if (settings.birthdayMonth && settings.birthdayDay) {
    birthday = { month: settings.birthdayMonth, day: settings.birthdayDay };
  } else {
    birthday = birthdayFromProfileText();
  }

  // 今日が登録した特別な日なら、その名前と色で祝う
  const todays = (Array.isArray(settings.anniversaries)
    ? settings.anniversaries
    : []
  ).filter((a) => a && isToday(a.month, a.day));
  if (todays.length > 0) {
    celebratedKey = key;
    flyBalloons({
      message:
        "🎈 " + todays.map((a) => a.name).join("・") + "おめでとう",
      colors: todays.map((a) => a.color),
      sound: settings.popSound,
    });
    return;
  }

  // お好み設定: なんでもない日も毎日祝う（誕生日当日は公式に任せる）
  if (!settings.unbirthdayMode) return;
  celebratedKey = key;
  if (birthday && isToday(birthday.month, birthday.day)) {
    return;
  }
  flyBalloons({ sound: settings.popSound });
}

function scheduleCheck() {
  if (checkTimer) return;
  checkTimer = window.setTimeout(() => {
    checkTimer = null;
    check();
  }, 400);
}

// XはSPAなので、画面遷移とDOM変化の両方を見張る
let lastPath = location.pathname;
window.setInterval(() => {
  if (location.pathname !== lastPath) {
    lastPath = location.pathname;
    scheduleCheck();
  }
}, 500);

new MutationObserver(scheduleCheck).observe(document.documentElement, {
  childList: true,
  subtree: true,
});

// ポップアップの「今すぐ飛ばす」用
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === "unbirthday:fly-now") {
    flyBalloons({
      message: msg.name ? "🎈 " + msg.name + "おめでとう" : undefined,
      colors: msg.color ? [msg.color] : undefined,
    });
    sendResponse({ ok: true });
  }
  return false;
});

scheduleCheck();
