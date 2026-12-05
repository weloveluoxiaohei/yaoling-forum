(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./links.js"));
  else root.ActivityQR = factory(root.ActivityLinks);
})(typeof globalThis !== "undefined" ? globalThis : this, function (links) {
  "use strict";
  const HISTORY_KEY = "activity-qr-history-v1";
  const HISTORY_LIMIT = 50;
  const SHARE_FORMAT = "yaoling-activities";
  const legacyIdPattern = /^[a-f\d]{32}$/i;

  function normalizeTitle(title) {
    return String(title || "").trim().slice(0, 40);
  }
  function validTimestamp(value) {
    return Number.isFinite(value) && value > 0 && value <= 8640000000000000;
  }
  function newestFirst(a, b) {
    return b.createdAt - a.createdAt;
  }
  function entryKey(entry) {
    if (typeof entry?.url === "string") return links.parseActivity(entry.url).key;
    if (entry?.url === undefined && typeof entry?.id === "string" && legacyIdPattern.test(entry.id)) {
      return "legacy:" + entry.id.toLowerCase();
    }
    throw new Error("活动记录缺少有效链接。");
  }
  function sanitizeHistory(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    const history = [];
    for (const entry of value) {
      if (!validTimestamp(entry?.createdAt) || (entry.title != null && typeof entry.title !== "string")) continue;
      let key;
      try { key = entryKey(entry); } catch { continue; }
      if (seen.has(key)) continue;
      seen.add(key);
      const address = entry.url === undefined ? { id: entry.id } : { url: entry.url };
      history.push({ ...address, title: normalizeTitle(entry.title), createdAt: entry.createdAt });
    }
    return history.sort(newestFirst).slice(0, HISTORY_LIMIT);
  }
  function readHistory(storage) {
    try {
      return sanitizeHistory(JSON.parse(storage.getItem(HISTORY_KEY) || "[]"));
    } catch {
      return [];
    }
  }
  function readStoredHistory(storage) {
    let raw;
    try {
      raw = storage.getItem(HISTORY_KEY);
    } catch {
      throw new Error("无法读取妖灵档案，请检查浏览器存储权限。");
    }
    if (raw === null) return [];
    try {
      const entries = JSON.parse(raw);
      const history = sanitizeHistory(entries);
      if (Array.isArray(entries) && entries.length === history.length) return history;
    } catch { /* Keep unreadable data intact. */ }
    throw new Error("本地妖灵档案数据异常，已保留原始记录。");
  }
  function restoreLegacyLink(history, activity) {
    if (!activity.legacyId) return false;
    const match = history.findIndex(entry => !entry.url && entry.id.toLowerCase() === activity.legacyId.toLowerCase());
    if (match < 0) return false;
    const { title, createdAt } = history[match];
    history[match] = { url: activity.source, title, createdAt };
    return true;
  }
  function upsertHistory(history, activity, now = Date.now()) {
    const entries = [...history];
    const previous = entries.findIndex(entry => entryKey(entry) === activity.key);
    if (previous < 0 && restoreLegacyLink(entries, activity)) return entries;
    const previousTitle = previous < 0 ? "" : entries.splice(previous, 1)[0].title;
    entries.unshift({ url: activity.source, title: normalizeTitle(activity.title) || previousTitle, createdAt: now });
    return entries.sort(newestFirst).slice(0, HISTORY_LIMIT);
  }
  function displayTitle(activity) {
    return activity.title || "未命名活动";
  }
  function withHistoryLock(update) {
    if (typeof navigator !== "undefined" && navigator.locks) {
      return navigator.locks.request(HISTORY_KEY, async () => update());
    }
    return update();
  }
  function writeHistory(storage, history) {
    try {
      storage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch {
      throw new Error("无法保存活动，请检查浏览器存储权限和剩余空间。");
    }
  }
  async function saveActivity(storage, activity, title, createdAt = Date.now()) {
    return withHistoryLock(() => {
      const history = readStoredHistory(storage);
      writeHistory(storage, upsertHistory(history, { ...activity, title }, createdAt));
    });
  }
  function exportActivities(entries) {
    return {
      format: SHARE_FORMAT,
      version: 1,
      activities: entries.map(({ title, url, createdAt }) => {
        if (!url) throw new Error("请先补全旧活动的原链接。");
        return { title, url, createdAt };
      }),
    };
  }
  async function importActivities(storage, text) {
    let file;
    try {
      file = JSON.parse(text.replace(/^\uFEFF/, ""));
    } catch {
      throw new Error("无法解析 JSON，请选择妖灵档案导出的活动文件。");
    }
    if (file?.format !== SHARE_FORMAT || !Array.isArray(file.activities)) {
      throw new Error("请选择妖灵档案导出的活动 JSON 文件。");
    }
    if (file.version !== 1) throw new Error("暂不支持此活动文件的版本。");
    return withHistoryLock(() => {
      const history = readStoredHistory(storage);
      const seen = new Set(history.map(entryKey));
      const result = { added: 0, restored: 0, duplicates: 0, invalid: 0, overflow: 0 };
      for (const entry of file.activities) {
        if (typeof entry?.url !== "string" || typeof entry.title !== "string" || !validTimestamp(entry.createdAt)) {
          result.invalid++;
          continue;
        }
        let activity;
        try { activity = links.parseActivity(entry.url); } catch {
          result.invalid++;
          continue;
        }
        if (seen.has(activity.key)) {
          result.duplicates++;
          continue;
        }
        seen.add(activity.key);
        if (restoreLegacyLink(history, activity)) {
          result.restored++;
          continue;
        }
        if (history.length >= HISTORY_LIMIT) {
          result.overflow++;
          continue;
        }
        history.push({ url: activity.source, title: normalizeTitle(entry.title), createdAt: entry.createdAt });
        result.added++;
      }
      if (result.added || result.restored) writeHistory(storage, history.sort(newestFirst));
      return result;
    });
  }
  return {
    HISTORY_KEY,
    parseActivity: links.parseActivity,
    normalizeTitle,
    entryKey,
    sanitizeHistory,
    readHistory,
    readStoredHistory,
    upsertHistory,
    displayTitle,
    saveActivity,
    exportActivities,
    importActivities,
  };
});
