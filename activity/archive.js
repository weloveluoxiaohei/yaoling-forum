(() => {
  "use strict";

  const archiveDate = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false
  });

  function picturesFor(activity, title, expanded) {
    const details = document.createElement("details");
    details.dataset.activity = activity.key;
    const summary = document.createElement("summary");
    summary.textContent = "签到 / 签退图";
    details.append(summary);
    function draw() {
      if (!details.open || details.children.length > 1) return;
      try {
        details.append(window.activityCodeImages(activity, title));
      } catch (cause) {
        const error = document.createElement("p");
        error.setAttribute("role", "status");
        error.textContent = cause instanceof Error ? cause.message : "二维码生成失败，可点击活动标题打开链接。";
        details.append(error);
      }
    }
    details.addEventListener("toggle", draw);
    details.open = expanded;
    draw();
    return details;
  }

  window.renderActivityArchive = (focusKey) => {
    const list = document.getElementById("archive-list");
    const count = document.getElementById("archive-count");
    const activities = window.ActivityQR;
    let entries;
    try {
      entries = activities.readHistory(window.localStorage);
    } catch {
      count.textContent = "—";
      list.textContent = "当前浏览器未允许本地存储。";
      return;
    }

    const expanded = new Set(Array.from(list.querySelectorAll("details[open]"), node => node.dataset.activity));
    if (focusKey) expanded.add(focusKey);
    const fragment = document.createDocumentFragment();
    for (const entry of entries) {
      const item = document.createElement("article");
      item.className = "post";
      const time = document.createElement("time");
      time.className = "post-date";
      time.dateTime = new Date(entry.createdAt).toISOString();
      time.textContent = archiveDate.format(entry.createdAt);
      const heading = document.createElement("h2");
      const title = activities.displayTitle(entry);
      item.append(time, heading);
      if (entry.url) {
        const activity = window.ActivityLinks.parseActivity(entry.url);
        const link = document.createElement("a");
        link.href = activity.detail;
        link.textContent = title;
        heading.append(link);
        item.append(picturesFor(activity, title, expanded.has(activity.key)));
      } else {
        heading.textContent = title;
        const hint = document.createElement("p");
        hint.className = "status";
        hint.textContent = "这条旧档案只保存了编号。在发新帖时粘贴原活动链接并发布，即可恢复二维码。";
        item.append(hint);
      }
      fragment.append(item);
    }
    list.replaceChildren(fragment);
    count.textContent = entries.length + " 个活动";
  };
})();
