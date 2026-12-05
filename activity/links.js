(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ActivityLinks = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const detailRoute = "/activity/activity-detail";
  const signingRoute = "/index/signing";
  const activityId = /^[a-f\d]{32}$/i;

  function parseActivity(input) {
    if (typeof input !== "string" || !/^https:\/\/[^/\s\\?#]/i.test(input) ||
        /[\s<>\\\u0000-\u001f\u007f]/u.test(input)) {
      throw new Error("请粘贴完整的 HTTPS 活动链接。");
    }
    const url = new URL(input);
    const path = url.pathname.replace(/\/$/, "");
    const route = [detailRoute, signingRoute].find(suffix => path.endsWith(suffix));
    const ids = url.searchParams.getAll("id");
    if (!route || url.username || url.password || ids.length !== 1 || !activityId.test(ids[0])) {
      throw new Error("请使用含有效活动 ID 的详情、签到或签退链接。");
    }
    const prefix = path.slice(0, -route.length);
    const detail = new URL(url.origin);
    detail.pathname = prefix + detailRoute;
    detail.searchParams.set("id", ids[0]);
    const signing = new URL(url.origin);
    signing.pathname = prefix + signingRoute;
    const codes = [["in", "签到"], ["out", "签退"]].map(([type, label]) => {
      signing.search = new URLSearchParams({ id: ids[0], type, state: "1" });
      return { label, url: signing.href };
    });
    return {
      source: url.href,
      detail: route === detailRoute ? url.href : detail.href,
      key: url.origin + detail.pathname + "?id=" + ids[0].toLowerCase(),
      legacyId: ids[0],
      codes,
    };
  }

  function extractActivity(content) {
    // Stop at prose delimiters, retaining URL query parameters and fragments.
    const text = String(content || "");
    const candidates = /https\\?:\/\/[^\s<>"'\x60\\，。；：、！？“”‘’（）【】《》「」『』]+/giu;
    for (const match of text.matchAll(candidates)) {
      let candidate = match[0].replace(/^https\\:/i, "https:");
      const closing = { "(": ")", "[": "]", "{": "}" }[text[match.index - 1]];
      if (closing && candidate.includes(closing)) candidate = candidate.slice(0, candidate.indexOf(closing));
      candidate = candidate.replace(/[.,;!?]+$/, "");
      // An ID has a fixed length, even when pasted directly against Chinese text.
      candidate = candidate.replace(/([?&]id=[a-f\d]{32})\p{Script=Han}.*$/iu, "$1");
      try { return parseActivity(candidate); } catch { /* Continue to the next HTTPS link. */ }
    }
    return null;
  }

  return { parseActivity, extractActivity };
});
