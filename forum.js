(() => {
  "use strict";

  const el = (id) => document.getElementById(id);
  const saveButton = el("save-art");
  const artToggle = el("art-toggle");
  const artStatus = el("art-status");
  const image = el("current-art");
  const beijingDate = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "long", day: "numeric", weekday: "long"
  });
  let displayed = null;
  let requested = null;
  let downloading = null;
  let timer;

  function showSaveAction(open) {
    saveButton.hidden = !open;
    artToggle.setAttribute("aria-expanded", String(open));
  }

  artToggle.addEventListener("click", () => showSaveAction(saveButton.hidden));
  document.addEventListener("click", (event) => {
    if (!saveButton.hidden && !artToggle.parentElement.contains(event.target)) showSaveAction(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !saveButton.hidden) {
      showSaveAction(false);
      artToggle.focus({ preventScroll: true });
    }
  });

  function showSelection() {
    clearTimeout(timer);
    const now = new Date();
    const dayLength = 86400000;
    const untilMidnight = dayLength - ((now.getTime() + 8 * 3600000) % dayLength);
    timer = setTimeout(showSelection, untilMidnight + 60);
    el("today").textContent = beijingDate.format(now);
    let selection;
    try {
      selection = window.solarSelection(now);
    } catch {
      requested = null;
      displayed = null;
      showSaveAction(false);
      artToggle.disabled = true;
      saveButton.disabled = true;
      image.hidden = true;
      document.querySelector(".ambient").style.backgroundImage = "none";
      el("term").textContent = "节气图";
      el("series").textContent = "";
      el("cycle").replaceChildren();
      artStatus.textContent = "请检查设备日期。节气历表支持 2000 至 2100 年。";
      return;
    }
    const art = window.forumArt(selection.termIndex, selection.variantIndex);
    if (requested === art.preview) return;
    requested = art.preview;
    const preload = new Image();
    preload.onload = () => {
      if (requested !== art.preview) return;
      image.src = art.preview;
      image.alt = art.year + " 年「" + art.series + "」的" + art.term + "插画";
      image.hidden = false;
      artToggle.setAttribute("aria-label", image.alt + "，保存选项");
      artToggle.disabled = false;
      showSaveAction(false);
      document.querySelector(".ambient").style.backgroundImage = 'url("' + art.preview + '")';
      el("term").textContent = art.term;
      el("series").textContent = art.year + "  /  " + art.series;
      const dots = document.createElement("span");
      dots.className = "dots";
      dots.setAttribute("aria-hidden", "true");
      for (let i = 0; i < 6; i++) {
        const dot = document.createElement("i");
        if (i === selection.variantIndex) dot.className = "is-current";
        dots.append(dot);
      }
      const label = document.createElement("span");
      label.className = "cycle-text";
      label.textContent = "本节气第 " + (selection.variantIndex + 1) + " / 6 张";
      el("cycle").replaceChildren(dots, label);
      displayed = art;
      saveButton.disabled = Boolean(downloading);
      if (!downloading) artStatus.textContent = "";
    };
    preload.onerror = () => {
      if (requested !== art.preview) return;
      requested = null;
      artStatus.textContent = "本期插画加载失败，请检查网页素材文件夹后刷新。";
    };
    preload.src = art.preview;
  }

  // Classic scripts work from file:// too. Only the selected JPEG is unpacked.
  window.yaolingReceiveOriginal = (key, encoded) => {
    if (!downloading || key !== downloading.art.original) return;
    const { art, script } = downloading;
    try {
      const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = art.filename;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      artStatus.textContent = "原图读取失败，请重新保存。";
    } finally {
      script.remove();
      downloading = null;
      saveButton.disabled = !displayed;
    }
  };

  saveButton.addEventListener("click", () => {
    if (!displayed || downloading) return;
    const art = displayed;
    const script = document.createElement("script");
    downloading = { art, script };
    saveButton.disabled = true;
    artStatus.textContent = "";
    const finishWithoutImage = () => {
      if (downloading?.script !== script) return;
      script.remove();
      downloading = null;
      saveButton.disabled = !displayed;
      artStatus.textContent = "原图未能载入，请检查素材文件后重试。";
    };
    script.onerror = finishWithoutImage;
    script.onload = finishWithoutImage;
    script.src = art.original;
    document.head.append(script);
  });

  const postPrefix = "yaoling.posts.v1.";
  const activityQR = window.ActivityQR;
  let justSavedActivityKey;
  const postDate = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false
  });
  function renderPosts() {
    const posts = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(postPrefix)) continue;
        let entry;
        try { entry = JSON.parse(localStorage.getItem(key)); } catch { continue; }
        if (entry && typeof entry.title === "string" && typeof entry.content === "string"
            && Number.isFinite(new Date(entry.created).getTime())) {
          posts.push({ title: entry.title, content: entry.content, created: entry.created });
        }
      }
    } catch {
      el("count").textContent = "—";
      el("posts").textContent = "当前浏览器未允许本地存储。";
      return;
    }
    posts.sort((a, b) => b.created - a.created);
    el("count").textContent = posts.length + " 篇";
    const list = document.createDocumentFragment();
    for (const post of posts) {
      const item = document.createElement("article");
      item.className = "post";
      const heading = document.createElement("h3");
      heading.textContent = post.title;
      const time = document.createElement("time");
      time.className = "post-date";
      time.dateTime = new Date(post.created).toISOString();
      time.textContent = postDate.format(post.created);
      const body = document.createElement("p");
      body.className = "post-body";
      body.textContent = post.content;
      item.append(time, heading, body);
      list.append(item);
    }
    el("posts").replaceChildren(list);
  }
  el("composer").addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = el("title").value.trim();
    const content = el("content").value.trim();
    if (!title || !content) {
      el("post-status").textContent = "请填写标题和正文。";
      el(title ? "content" : "title").focus();
      return;
    }
    const created = Date.now();
    const activity = window.ActivityLinks.extractActivity(content);
    const publish = event.currentTarget.querySelector('button[type="submit"]');
    if (publish.disabled) return;
    publish.disabled = true;
    try {
      if (activity) {
        await activityQR.saveActivity(localStorage, activity, title, created);
      } else {
        const unique = crypto.getRandomValues(new Uint32Array(2)).join("-");
        localStorage.setItem(postPrefix + created + "." + unique, JSON.stringify({ title, content, created }));
      }
    } catch {
      el("post-status").textContent = "未能保存，正文已保留。请检查浏览器存储权限和剩余空间。";
      return;
    } finally {
      publish.disabled = false;
    }
    el("composer").reset();
    if (activity) {
      justSavedActivityKey = activity.key;
      const link = document.createElement("a");
      link.href = "#archive";
      link.textContent = "妖灵档案";
      el("post-status").replaceChildren("已存入", link, "。");
    } else {
      el("post-status").textContent = "已发布，可以在发帖记录中查看。";
      renderPosts();
    }
  });

  // The two views share a file URL so offline browsers read the same local history.
  function showSection() {
    const inArchive = location.hash === "#archive";
    const wasInArchive = !el("archive").hidden;
    el("top").hidden = inArchive;
    el("archive").hidden = !inArchive;
    const avatar = el("share-avatar");
    avatar.title = inArchive ? "导出活动 JSON" : "导入活动 JSON";
    avatar.setAttribute("aria-label", avatar.title);
    if (inArchive) avatar.setAttribute("aria-haspopup", "dialog");
    else avatar.removeAttribute("aria-haspopup");
    if (inArchive !== wasInArchive) {
      el("share-feedback").textContent = "";
      if (el("share-dialog").open) el("share-dialog").close();
    }
    const link = el("section-link");
    link.href = inArchive ? "#top" : "#archive";
    link.textContent = inArchive ? "返回论坛" : "妖灵档案";
    document.title = inArchive ? "妖灵档案 · 妖灵论坛" : "妖灵论坛 · 罗小黑战记";
    if (inArchive) {
      window.renderActivityArchive(justSavedActivityKey);
      justSavedActivityKey = undefined;
    } else {
      renderPosts();
    }
    if (inArchive !== wasInArchive) {
      if (inArchive) el("archive-heading").focus({ preventScroll: true });
      else link.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
  window.addEventListener("hashchange", showSection);
  window.addEventListener("storage", (event) => {
    if (!el("archive").hidden) {
      if (event.key === null || event.key === activityQR.HISTORY_KEY) window.renderActivityArchive();
    } else if (event.key === null || event.key.startsWith(postPrefix)) renderPosts();
  });
  window.addEventListener("pageshow", (event) => {
    showSelection();
    if (event.persisted) showSection();
  });
  window.addEventListener("focus", showSelection);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) showSelection();
  });
  showSelection();
  showSection();
})();
