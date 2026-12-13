"use strict";

const enabledEl = document.getElementById("enabled");
const unbirthdayEl = document.getElementById("unbirthday");
const popSoundEl = document.getElementById("pop-sound");
const monthEl = document.getElementById("month");
const dayEl = document.getElementById("day");
const listEl = document.getElementById("list");
const statusEl = document.getElementById("status");

const DEFAULT_COLORS = ["#f91880", "#1d9bf0", "#ffd400", "#00ba7c", "#7856ff"];

function showStatus(text, ok = true) {
  statusEl.textContent = text;
  statusEl.style.color = ok ? "#00ba7c" : "#f4212e";
}

function addRow(anniv = {}) {
  const row = document.createElement("div");
  row.className = "anniv";
  const color = anniv.color && anniv.color !== "rainbow"
    ? anniv.color
    : DEFAULT_COLORS[listEl.children.length % DEFAULT_COLORS.length];
  row.innerHTML =
    '<div class="line">' +
    '<input type="text" class="name" placeholder="記念日名（例：推しの誕生日）" maxlength="30">' +
    '<button class="remove" type="button">削除</button>' +
    "</div>" +
    '<div class="line">' +
    '<input type="number" class="month" min="1" max="12" placeholder="月"><span>月</span>' +
    '<input type="number" class="day" min="1" max="31" placeholder="日"><span>日</span>' +
    '<span class="color-label">風船の色</span>' +
    '<input type="color" class="color">' +
    '<label class="rainbow"><input type="checkbox" class="rainbow-check">カラフル</label>' +
    "</div>";
  row.querySelector(".name").value = anniv.name || "";
  if (anniv.month) row.querySelector(".month").value = anniv.month;
  if (anniv.day) row.querySelector(".day").value = anniv.day;
  row.querySelector(".color").value = color;
  row.querySelector(".rainbow-check").checked = anniv.color === "rainbow";
  row.querySelector(".remove").addEventListener("click", () => row.remove());
  listEl.appendChild(row);
  return row;
}

function readRows() {
  const anniversaries = [];
  for (const row of listEl.children) {
    const name = row.querySelector(".name").value.trim();
    const month = row.querySelector(".month").value;
    const day = row.querySelector(".day").value;
    if (!name && !month && !day) continue; // 空行は無視
    if (!name || !month || !day) return { error: "記念日名と月日を全部入れてください" };
    const m = Number(month);
    const d = Number(day);
    if (m < 1 || m > 12 || d < 1 || d > 31) {
      return { error: "「" + name + "」の月日の範囲がおかしいです" };
    }
    anniversaries.push({
      name,
      month: m,
      day: d,
      color: row.querySelector(".rainbow-check").checked
        ? "rainbow"
        : row.querySelector(".color").value,
    });
  }
  return { anniversaries };
}

chrome.storage.sync.get(
  {
    enabled: true,
    unbirthdayMode: false,
    popSound: true,
    anniversaries: [],
    birthdayMonth: null,
    birthdayDay: null,
  },
  (s) => {
    enabledEl.checked = s.enabled;
    unbirthdayEl.checked = s.unbirthdayMode;
    popSoundEl.checked = s.popSound;
    if (s.birthdayMonth) monthEl.value = s.birthdayMonth;
    if (s.birthdayDay) dayEl.value = s.birthdayDay;
    const list = Array.isArray(s.anniversaries) ? s.anniversaries : [];
    if (list.length === 0) addRow();
    else list.forEach(addRow);
  }
);

document.getElementById("add").addEventListener("click", () => addRow());

document.getElementById("save").addEventListener("click", () => {
  const { anniversaries, error } = readRows();
  if (error) {
    showStatus(error, false);
    return;
  }
  const month = monthEl.value ? Number(monthEl.value) : null;
  const day = dayEl.value ? Number(dayEl.value) : null;
  if ((month === null) !== (day === null)) {
    showStatus("誕生日の月と日は両方入れてください", false);
    return;
  }
  if (month !== null && (month < 1 || month > 12 || day < 1 || day > 31)) {
    showStatus("誕生日の月日の範囲がおかしいです", false);
    return;
  }
  chrome.storage.sync.set(
    {
      enabled: enabledEl.checked,
      unbirthdayMode: unbirthdayEl.checked,
      popSound: popSoundEl.checked,
      anniversaries,
      birthdayMonth: month,
      birthdayDay: day,
    },
    () => showStatus("保存しました 🎈")
  );
});

document.getElementById("fly").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https:\/\/(x|twitter)\.com\//.test(tab.url || "")) {
    showStatus("Xのページを開いてから押してください", false);
    return;
  }
  // 一番上の記念日の名前と色で試し飛ばしする
  const { anniversaries } = readRows();
  const first = anniversaries && anniversaries[0];
  try {
    await chrome.tabs.sendMessage(tab.id, {
      type: "unbirthday:fly-now",
      name: first ? first.name : null,
      color: first ? first.color : null,
    });
    showStatus("飛ばしました 🎈");
  } catch {
    showStatus("Xのページを再読み込みしてから押してください", false);
  }
});
