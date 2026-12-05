(() => {
  "use strict";

  const el = id => document.getElementById(id);
  const activities = window.ActivityQR;
  const avatar = el("share-avatar");
  const fileInput = el("share-file");
  const dialog = el("share-dialog");
  const list = el("share-list");
  const all = el("share-all");
  const downloadButton = el("export-selected");
  const feedback = el("share-feedback");
  let entries = [];

  function updateSelection() {
    const selectedCount = list.querySelectorAll("input:checked").length;
    all.checked = selectedCount > 0 && selectedCount === entries.length;
    all.indeterminate = selectedCount > 0 && selectedCount < entries.length;
    el("share-count").textContent = "已选 " + selectedCount + " / " + entries.length;
    downloadButton.disabled = selectedCount === 0;
  }

  function openExport() {
    feedback.textContent = "";
    try {
      const history = activities.readStoredHistory(localStorage);
      entries = history.filter(entry => entry.url);
      if (!entries.length) {
        feedback.textContent = history.length ? "请先在发新帖时粘贴旧活动的原链接并发布，再导出。" : "档案中暂无可导出的活动。";
        return;
      }
    } catch (error) {
      feedback.textContent = error.name === "SecurityError" ? "浏览器未允许读取本机活动档案。" : error.message;
      return;
    }
    const rows = document.createDocumentFragment();
    for (const entry of entries) {
      const row = document.createElement("label");
      row.className = "share-row";
      const check = document.createElement("input");
      check.type = "checkbox";
      check.value = activities.entryKey(entry);
      const text = document.createElement("span");
      const name = document.createElement("span");
      name.className = "share-name";
      name.textContent = activities.displayTitle(entry);
      const address = document.createElement("small");
      const id = new URL(entry.url).searchParams.get("id");
      address.textContent = id.slice(0, 8) + "…" + id.slice(-8);
      address.title = entry.url;
      text.append(name, address);
      row.append(check, text);
      rows.append(row);
    }
    list.replaceChildren(rows);
    el("export-status").textContent = "";
    updateSelection();
    dialog.showModal();
  }

  avatar.addEventListener("click", () => {
    if (location.hash === "#archive") openExport();
    else fileInput.click();
  });
  list.addEventListener("change", updateSelection);
  all.addEventListener("change", () => {
    for (const checkbox of list.querySelectorAll("input")) checkbox.checked = all.checked;
    updateSelection();
  });
  dialog.querySelector(".share-close").addEventListener("click", () => dialog.close());
  el("export-form").addEventListener("submit", event => {
    event.preventDefault();
    const selected = new Set(Array.from(list.querySelectorAll("input:checked"), box => box.value));
    if (!selected.size) return;
    try {
      const data = activities.exportActivities(entries.filter(entry => selected.has(activities.entryKey(entry))));
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "妖灵档案-活动分享.json";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      dialog.close();
    } catch {
      el("export-status").textContent = "导出失败，请重试。";
    }
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    if (!file) return;
    fileInput.value = "";
    avatar.disabled = true;
    try {
      const result = await activities.importActivities(localStorage, await file.text());
      const parts = ["已导入 " + result.added + " 个活动"];
      if (result.restored) parts.push("已补全 " + result.restored + " 条旧活动链接");
      if (result.duplicates) parts.push("跳过 " + result.duplicates + " 个重复活动");
      if (result.invalid) parts.push(result.invalid + " 条记录无效");
      if (result.overflow) parts.push("档案已满，另有 " + result.overflow + " 个活动未导入");
      feedback.textContent = parts.join("，") + "。";
      if (location.hash === "#archive") window.renderActivityArchive();
    } catch (error) {
      feedback.textContent = error.name === "QuotaExceededError" ? "设备存储空间不足，导入失败。" :
        error.name === "SecurityError" ? "浏览器未允许读写本机档案。" :
        "导入失败。" + (error.message || "请检查所选的 JSON 文件。");
    } finally {
      avatar.disabled = false;
    }
  });
})();
