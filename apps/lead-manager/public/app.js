const state = {
  data: null,
  selectedLeadId: "",
  outboxFocusLeadId: "",
  panel: "dashboard",
  filters: {
    area: "東京都",
    search: "",
    industry: "",
    status: "",
    contact: "",
  },
};

const elements = {
  syncDot: document.querySelector("#syncDot"),
  syncText: document.querySelector("#syncText"),
  syncMeta: document.querySelector("#syncMeta"),
  apiNotice: document.querySelector("#apiNotice"),
  pageTitle: document.querySelector("#pageTitle"),
  regionTabs: document.querySelector("#regionTabs"),
  kpiGrid: document.querySelector("#kpiGrid"),
  industryList: document.querySelector("#industryList"),
  statusList: document.querySelector("#statusList"),
  leadRows: document.querySelector("#leadRows"),
  leadDetail: document.querySelector("#leadDetail"),
  searchInput: document.querySelector("#searchInput"),
  industryFilter: document.querySelector("#industryFilter"),
  statusFilter: document.querySelector("#statusFilter"),
  contactFilter: document.querySelector("#contactFilter"),
  downloadContactsCsvButton: document.querySelector("#downloadContactsCsvButton"),
  contactsPanel: document.querySelector("#contactsPanel"),
  contactList: document.querySelector("#contactList"),
  contactCount: document.querySelector("#contactCount"),
  outboxPanel: document.querySelector("#outboxPanel"),
  outboxList: document.querySelector("#outboxList"),
  outboxCount: document.querySelector("#outboxCount"),
  generateOutboxButton: document.querySelector("#generateOutboxButton"),
  pipelineList: document.querySelector("#pipelineList"),
  pipelineCount: document.querySelector("#pipelineCount"),
  researchDialog: document.querySelector("#researchDialog"),
  quotaNote: document.querySelector("#quotaNote"),
  limitPerIndustry: document.querySelector("#limitPerIndustry"),
  enrichWebsites: document.querySelector("#enrichWebsites"),
  loginScreen: document.querySelector("#loginScreen"),
  loginForm: document.querySelector("#loginForm"),
  loginPassword: document.querySelector("#loginPassword"),
  loginError: document.querySelector("#loginError"),
  logoutButton: document.querySelector("#logoutButton"),
};

document.querySelector("#refreshButton").addEventListener("click", loadState);
document.querySelector("#researchButton").addEventListener("click", openResearchDialog);
document.querySelector("#runResearchButton").addEventListener("click", runResearch);
elements.generateOutboxButton.addEventListener("click", generateOutbox);
elements.loginForm.addEventListener("submit", login);
elements.logoutButton.addEventListener("click", logout);

for (const button of document.querySelectorAll(".nav-item")) {
  button.addEventListener("click", () => switchPanel(button.dataset.panel));
}

elements.searchInput.addEventListener("input", (event) => {
  state.filters.search = event.target.value.trim().toLowerCase();
  renderLeads();
});
elements.industryFilter.addEventListener("change", (event) => {
  state.filters.industry = event.target.value;
  renderLeads();
});
elements.statusFilter.addEventListener("change", (event) => {
  state.filters.status = event.target.value;
  renderLeads();
});
elements.contactFilter.addEventListener("change", (event) => {
  state.filters.contact = event.target.value;
  renderLeads();
});
elements.downloadContactsCsvButton.addEventListener("click", downloadContactsCsv);

connectEvents();
await loadState();

function connectEvents() {
  const events = new EventSource("/api/events");
  events.onopen = () => setSync("live", "同期中", "変更を監視中");
  events.onerror = () => setSync("warn", "再接続中", "通信を確認中");
  events.onmessage = async (message) => {
    const payload = JSON.parse(message.data);
    if (payload.event !== "connected") {
      setSync("live", "同期済み", formatTime(payload.updatedAt));
      await loadState(false);
    }
  };
}

async function loadState(showPulse = true) {
  if (showPulse) {
    setSync("busy", "取得中", "サーバー確認");
  }
  const response = await fetch("/api/state");
  if (response.status === 401) {
    showLogin();
    return;
  }
  state.data = await response.json();
  state.data.leads = state.data.leads.map(withAutomaticPriority);
  hideLogin();
  ensureSelectedArea();
  if (!state.selectedLeadId) {
    state.selectedLeadId = leadsForSelectedArea()[0]?.id || state.data.leads[0]?.id || "";
  }
  render();
  setSync("live", "同期済み", formatTime(state.data.updatedAt));
}

async function login(event) {
  event.preventDefault();
  elements.loginError.textContent = "";
  const response = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: elements.loginPassword.value }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    elements.loginError.textContent = payload.error || "ログインできませんでした。";
    return;
  }
  elements.loginPassword.value = "";
  await loadState();
}

async function logout() {
  await fetch("/api/logout", { method: "POST" });
  showLogin();
}

function showLogin() {
  elements.loginScreen.classList.remove("hidden");
  elements.loginPassword.focus();
  setSync("warn", "未ログイン", "ログインしてください");
}

function hideLogin() {
  elements.loginScreen.classList.add("hidden");
}

function render() {
  renderRegionTabs();
  renderNotice();
  renderFilters();
  renderDashboard();
  renderLeads();
  renderOutbox();
  renderContacts();
  renderPipeline();
}

function ensureSelectedArea() {
  const regions = availableRegions();
  if (!regions.includes(state.filters.area)) {
    state.filters.area = regions[0] || "東京都";
  }
}

function availableRegions() {
  const targetRegions = (state.data.settings.targets || []).map((target) => target.area).filter(Boolean);
  const leadRegions = state.data.leads.map((lead) => lead.area).filter(Boolean);
  return [...new Set([...targetRegions, ...leadRegions])];
}

function regionLabel(area) {
  if (area === "東京都") return "東京";
  if (area === "大阪府") return "大阪";
  return area || "全地域";
}

function leadsForSelectedArea() {
  return state.data.leads.filter((lead) => lead.area === state.filters.area);
}

function targetsForSelectedArea() {
  return (state.data.settings.targets || []).filter((target) => target.area === state.filters.area);
}

function renderRegionTabs() {
  const regions = availableRegions();
  elements.regionTabs.innerHTML = regions.map((area) => {
    const leads = state.data.leads.filter((lead) => lead.area === area);
    const fetched = leads.filter((lead) => lead.status !== "取得待ち").length;
    return `
      <button class="region-tab ${area === state.filters.area ? "active" : ""}" data-area="${escapeHtml(area)}">
        <strong>${escapeHtml(regionLabel(area))}</strong>
        <span>${fetched} / ${leads.length}件</span>
      </button>
    `;
  }).join("");
  elements.pageTitle.textContent = `${regionLabel(state.filters.area)} 営業リード管理`;

  for (const button of elements.regionTabs.querySelectorAll("[data-area]")) {
    button.addEventListener("click", () => {
      state.filters.area = button.dataset.area;
      state.filters.industry = "";
      state.selectedLeadId = "";
      render();
    });
  }
}

function renderNotice() {
  const runtime = state.data.runtime;
  const usage = state.data.apiUsage;
  const limit = state.data.settings.dailyTextSearchLimit;
  elements.apiNotice.innerHTML = runtime.apiKeyConfigured
    ? `<strong>APIキー接続済み</strong><span>本日のText Search: ${usage.textSearchRequests} / ${limit} リクエスト</span>`
    : `<strong>APIキー未設定</strong><span>GOOGLE_MAPS_API_KEYをサーバー環境変数に設定すると、画面から取得できます。</span>`;
}

function renderFilters() {
  const areaLeads = leadsForSelectedArea();
  const industries = ["", ...new Set(areaLeads.map((lead) => lead.industry))];
  if (!industries.includes(state.filters.industry)) {
    state.filters.industry = "";
  }
  elements.industryFilter.innerHTML = industries
    .map((industry) => `<option value="${escapeHtml(industry)}">${industry || "業種すべて"}</option>`)
    .join("");
  elements.industryFilter.value = state.filters.industry;

  const statuses = ["", ...state.data.settings.statusOptions];
  elements.statusFilter.innerHTML = statuses
    .map((status) => `<option value="${escapeHtml(status)}">${status || "状態すべて"}</option>`)
    .join("");
  elements.statusFilter.value = state.filters.status;
}

function renderDashboard() {
  const stats = statsForSelectedArea();
  const kpis = [
    ["総リード", stats.total, "取得枠を含む"],
    ["取得済み", stats.fetched, `${percent(stats.fetched, stats.total)}%`],
    ["Instagram", stats.instagram, "DM候補"],
    ["メール", stats.email, "直送候補"],
    ["送付待ち", stats.outboxDrafts || 0, `本日送付 ${stats.outboxSentToday || 0}`],
    ["期限超過", stats.overdue, "要確認"],
  ];
  elements.kpiGrid.innerHTML = kpis
    .map(([label, value, meta]) => `
      <article class="kpi">
        <span>${label}</span>
        <strong>${value}</strong>
        <small>${meta}</small>
      </article>
    `)
    .join("");

  elements.industryList.innerHTML = stats.byIndustry
    .map((item) => `
      <div class="progress-row">
        <div>
          <strong>${item.industry}</strong>
          <small>${item.fetched} / ${item.total} 取得済み ・ IG ${item.instagram} ・ Mail ${item.email}</small>
        </div>
        <div class="bar"><span style="width:${percent(item.fetched, item.total)}%"></span></div>
      </div>
    `)
    .join("");

  elements.statusList.innerHTML = stats.byStatus
    .filter((item) => item.count > 0 || ["取得待ち", "未接触", "接触中"].includes(item.status))
    .map((item) => `
      <div class="status-row">
        <span>${item.status}</span>
        <strong>${item.count}</strong>
      </div>
    `)
    .join("");
}

function statsForSelectedArea() {
  const leads = leadsForSelectedArea();
  const count = (predicate) => leads.filter(predicate).length;
  const targets = targetsForSelectedArea();
  const byIndustry = targets.map((target) => {
    const industryLeads = leads.filter((lead) => lead.industry === target.industry);
    return {
      industry: target.industry,
      total: industryLeads.length,
      fetched: industryLeads.filter((lead) => lead.status !== "取得待ち").length,
      instagram: industryLeads.filter((lead) => lead.instagram).length,
      email: industryLeads.filter((lead) => lead.email).length,
      contactUrl: industryLeads.filter((lead) => lead.contactUrl).length,
      active: industryLeads.filter((lead) => !["取得待ち", "対象外"].includes(lead.status)).length,
    };
  });
  const todayDate = new Date().toISOString().slice(0, 10);
  return {
    total: leads.length,
    fetched: count((lead) => lead.status !== "取得待ち"),
    pending: count((lead) => lead.status === "取得待ち"),
    instagram: count((lead) => lead.instagram),
    email: count((lead) => lead.email),
    contactUrl: count((lead) => lead.contactUrl),
    outboxDrafts: (state.data.outbox || []).filter((item) => item.status === "draft" && leads.some((lead) => lead.id === item.leadId)).length,
    outboxSentToday: (state.data.outbox || []).filter((item) => item.status === "sent" && item.sentAt?.startsWith(todayDate) && leads.some((lead) => lead.id === item.leadId)).length,
    overdue: count((lead) => lead.nextActionDate && lead.nextActionDate < todayDate && lead.status !== "開発成約"),
    byIndustry,
    byStatus: state.data.settings.statusOptions.map((status) => ({
      status,
      count: count((lead) => lead.status === status),
    })),
  };
}

function renderLeads() {
  const leads = filteredLeads();
  if (!leads.some((lead) => lead.id === state.selectedLeadId)) {
    state.selectedLeadId = leads[0]?.id || leadsForSelectedArea()[0]?.id || "";
  }

  elements.leadRows.innerHTML = leads
    .map((lead) => `
      <tr class="${lead.id === state.selectedLeadId ? "selected" : ""}" data-lead-id="${escapeHtml(lead.id)}">
        <td>
          <strong>${escapeHtml(lead.name || lead.id)}</strong>
          <small>${escapeHtml(lead.area)} / ${escapeHtml(lead.rating ? `★${lead.rating}` : "評価未取得")}</small>
        </td>
        <td>${escapeHtml(lead.industry)}</td>
        <td>
          <span class="pill ${priorityClass(lead.priority)}">${escapeHtml(lead.priority || "-")}</span>
          <small>${escapeHtml(Number.isFinite(Number(lead.priorityScore)) ? `${lead.priorityScore}点` : "")}</small>
        </td>
        <td>${contactBadges(lead)}</td>
        <td><span class="pill ${statusClass(lead.status)}">${escapeHtml(lead.status)}</span></td>
        <td>${escapeHtml(lead.nextActionDate || "-")}</td>
        <td>${escapeHtml(lead.owner || "-")}</td>
      </tr>
    `)
    .join("");

  for (const row of elements.leadRows.querySelectorAll("tr")) {
    row.addEventListener("click", () => {
      state.selectedLeadId = row.dataset.leadId;
      renderLeads();
    });
  }

  renderDetail();
}

function renderDetail() {
  const lead = state.data.leads.find((item) => item.id === state.selectedLeadId);
  if (!lead) {
    elements.leadDetail.innerHTML = `<div class="empty">リードを選択してください</div>`;
    return;
  }
  elements.leadDetail.innerHTML = `
    <div class="detail-head">
      <span>${escapeHtml(lead.id)}</span>
      <strong>${escapeHtml(lead.name || "店舗名未取得")}</strong>
    </div>
    <div class="detail-grid">
      ${inputField("name", "店舗名", lead.name)}
      ${selectField("status", "ステージ", lead.status, state.data.settings.statusOptions)}
      ${readonlyField("優先度", `${lead.priority || "-"}${Number.isFinite(Number(lead.priorityScore)) ? `（${lead.priorityScore}点）` : ""}`)}
      ${inputField("owner", "担当", lead.owner)}
      ${inputField("nextActionDate", "次回アクション日", lead.nextActionDate, "date")}
      ${inputField("nextAction", "次回アクション", lead.nextAction)}
      ${inputField("website", "Webサイト", lead.website)}
      ${inputField("instagram", "Instagram", lead.instagram)}
      ${inputField("contactUrl", "問い合わせURL", lead.contactUrl)}
      ${inputField("email", "メール", lead.email, "email")}
      ${inputField("phone", "電話番号", lead.phone)}
      ${textareaField("hypothesis", "営業仮説", lead.hypothesis)}
      ${readonlyTextarea("優先度の自動判定理由", lead.priorityReason || "")}
      ${textareaField("memo", "メモ", lead.memo)}
    </div>
    <div class="detail-actions">
      <button class="ghost" id="addContactButton">接触記録</button>
      <button class="ghost" id="addPipelineButton">商談化</button>
      <button class="ghost" id="openOutboxButton" ${lead.instagram || lead.email || lead.contactUrl ? "" : "disabled"}>送付キュー</button>
      <button class="primary" id="saveLeadButton">保存</button>
    </div>
  `;
  document.querySelector("#saveLeadButton").addEventListener("click", () => saveLead(lead.id));
  document.querySelector("#addContactButton").addEventListener("click", () => addContact(lead));
  document.querySelector("#addPipelineButton").addEventListener("click", () => addPipeline(lead));
  document.querySelector("#openOutboxButton").addEventListener("click", () => openLeadOutbox(lead));
}

function renderContacts() {
  elements.contactCount.textContent = `${state.data.contacts.length}件`;
  elements.contactList.innerHTML = state.data.contacts.length
    ? state.data.contacts.map((item) => `
      <article class="history-item">
        <strong>${escapeHtml(item.leadName || item.leadId)}</strong>
        <span>${escapeHtml(item.date)} / ${escapeHtml(item.channel)} / ${escapeHtml(item.reaction)}</span>
        <p>${escapeHtml(item.note || item.nextAction || "")}</p>
      </article>
    `).join("")
    : `<div class="empty">まだ接触履歴はありません</div>`;
}

function renderPipeline() {
  elements.pipelineCount.textContent = `${state.data.pipeline.length}件`;
  elements.pipelineList.innerHTML = state.data.pipeline.length
    ? state.data.pipeline.map((item) => `
      <article class="history-item">
        <strong>${escapeHtml(item.leadName || item.leadId)}</strong>
        <span>${escapeHtml(item.status)} / ${escapeHtml(item.meetingDate || "日程未定")}</span>
        <p>${escapeHtml(item.issue || item.memo || "")}</p>
      </article>
    `).join("")
    : `<div class="empty">まだ商談はありません</div>`;
}

function renderOutbox() {
  const drafts = state.data.outbox || [];
  const sortedDrafts = drafts.slice().sort((a, b) => {
    const leadCompare = (a.leadName || a.leadId || "").localeCompare(b.leadName || b.leadId || "", "ja");
    if (leadCompare !== 0) return leadCompare;
    const patternOrder = { pattern1: 1, pattern2: 2, mail: 3, form: 4 };
    return (patternOrder[a.patternId] || 9) - (patternOrder[b.patternId] || 9);
  });
  const groups = groupOutboxDrafts(sortedDrafts);
  elements.outboxCount.textContent = `${groups.length}店舗 / ${drafts.length}文面`;
  elements.outboxList.innerHTML = drafts.length
    ? groups.map((group) => `
      <article class="outbox-item outbox-store ${group.leadId === state.outboxFocusLeadId ? "focused" : ""}" data-lead-id="${escapeHtml(group.leadId)}">
        <div class="outbox-head">
          <div>
            <strong>${escapeHtml(group.leadName || group.leadId)}</strong>
            <span>${escapeHtml(group.industry || "")} / ${escapeHtml(group.channelLabel || group.channel)} / ${group.drafts.length}文面</span>
          </div>
          <span class="pill ${group.allSent ? "green" : ""}">${escapeHtml(group.allSent ? "送付済み" : "下書き")}</span>
        </div>
        <div class="outbox-meta">
          <span>${escapeHtml(group.destination || "宛先未設定")}</span>
          ${group.sentAt ? `<span>最新送付日 ${escapeHtml(group.sentAt.slice(0, 10))}</span>` : ""}
        </div>
        <div class="outbox-variants">
          ${group.drafts.map((draft) => {
            const message = outboxMessageWithLp(draft);
            return `
            <section class="outbox-variant" data-draft-id="${escapeHtml(draft.id)}">
              <div class="variant-head">
                <strong>${escapeHtml(draft.patternTitle || draft.channelLabel || "文面")}</strong>
                <span class="pill ${draft.status === "sent" ? "green" : ""}">${escapeHtml(outboxStatusLabel(draft.status))}</span>
              </div>
              ${draft.subject ? `
                <label>
                  <span>件名</span>
                  <input data-draft-field="subject" value="${escapeAttribute(draft.subject)}" />
                </label>
              ` : ""}
              <label>
                <span>本文</span>
                <textarea data-draft-field="message" rows="9">${escapeHtml(message)}</textarea>
              </label>
              <label>
                <span>メモ</span>
                <input data-draft-field="note" value="${escapeAttribute(draft.note || "")}" />
              </label>
              <div class="outbox-actions">
                <button class="ghost" data-action="copy">本文コピー</button>
                <button class="ghost" data-action="open">宛先を開く</button>
                <button class="ghost" data-action="save">下書き保存</button>
                <button class="primary" data-action="sent" ${draft.status === "sent" ? "disabled" : ""}>送付済みにする</button>
              </div>
            </section>
          `;
          }).join("")}
        </div>
      </article>
    `).join("")
    : `<div class="empty">文面作成を押すと、連絡先がある未接触リードから送付下書きを作成します。</div>`;

  for (const button of elements.outboxList.querySelectorAll("[data-action]")) {
    button.addEventListener("click", () => handleOutboxAction(button));
  }

  if (state.outboxFocusLeadId) {
    const focused = elements.outboxList.querySelector(`[data-lead-id="${cssEscape(state.outboxFocusLeadId)}"]`);
    focused?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function groupOutboxDrafts(drafts) {
  const groups = new Map();
  for (const draft of drafts) {
    const key = draft.leadId || draft.id;
    if (!groups.has(key)) {
      groups.set(key, {
        leadId: draft.leadId,
        leadName: draft.leadName,
        industry: draft.industry,
        channel: draft.channel,
        channelLabel: draft.channelLabel,
        destination: draft.destination,
        sentAt: draft.sentAt || "",
        drafts: [],
      });
    }
    const group = groups.get(key);
    group.drafts.push(draft);
    if (draft.sentAt && (!group.sentAt || draft.sentAt > group.sentAt)) {
      group.sentAt = draft.sentAt;
    }
  }
  const patternOrder = { pattern1: 1, pattern2: 2, mail: 3, form: 4 };
  return Array.from(groups.values()).map((group) => ({
    ...group,
    allSent: group.drafts.every((draft) => draft.status === "sent"),
    drafts: group.drafts.sort((a, b) => (patternOrder[a.patternId] || 9) - (patternOrder[b.patternId] || 9)),
  }));
}

async function saveLead(leadId) {
  const payload = {};
  for (const field of elements.leadDetail.querySelectorAll("[data-field]")) {
    payload[field.dataset.field] = field.value;
  }
  const response = await fetch(`/api/leads/${encodeURIComponent(leadId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    alert((await response.json()).error || "保存に失敗しました");
    return;
  }
  await loadState(false);
}

async function addContact(lead) {
  const note = prompt("接触メモ", "初回接触");
  if (note === null) return;
  await fetch("/api/contacts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      leadId: lead.id,
      leadName: lead.name || lead.id,
      channel: lead.instagram ? "Instagram DM" : lead.contactUrl ? "問い合わせフォーム" : "メール",
      note,
      nextActionDate: addDays(7),
      nextAction: "未返信なら追客",
      owner: lead.owner,
    }),
  });
  await loadState(false);
}

async function addPipeline(lead) {
  const issue = prompt("主な課題", lead.hypothesis || "");
  if (issue === null) return;
  await fetch("/api/pipeline", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      leadId: lead.id,
      leadName: lead.name || lead.id,
      industry: lead.industry,
      issue,
      status: "商談調整",
    }),
  });
  await loadState(false);
}

async function openLeadOutbox(lead) {
  if (!lead.instagram && !lead.email && !lead.contactUrl) {
    setSync("warn", "連絡先なし", "Instagram、メール、問い合わせURLを確認してください");
    return;
  }
  state.outboxFocusLeadId = lead.id;
  const hasDraft = (state.data.outbox || []).some((draft) => draft.leadId === lead.id);
  if (!hasDraft) {
    setSync("busy", "文面作成中", lead.name || lead.id);
    const response = await fetch("/api/outreach/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leadIds: [lead.id] }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setSync("warn", "生成失敗", payload.error || "送付キューを作成できませんでした");
      return;
    }
    await loadState(false);
  }
  switchPanel("outbox");
  renderOutbox();
}

function openResearchDialog() {
  const usage = state.data.apiUsage;
  const settings = state.data.settings;
  const targets = targetsForSelectedArea();
  const targetNames = targets.map((target) => target.industry).join("、") || "対象なし";
  const estimatedRequests = targets.reduce((sum, target) => sum + Math.ceil(Math.min(Number(elements.limitPerIndustry.value || 50), target.maxResults || 50) / 20), 0);
  elements.quotaNote.textContent = `${regionLabel(state.filters.area)}: ${targetNames} を取得します。本日の使用量 ${usage.textSearchRequests} / ${settings.dailyTextSearchLimit}。目安 ${estimatedRequests}リクエストです。`;
  elements.researchDialog.showModal();
}

async function runResearch(event) {
  event.preventDefault();
  const response = await fetch("/api/research/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      limitPerIndustry: Number(elements.limitPerIndustry.value || 50),
      enrichWebsites: elements.enrichWebsites.checked,
      industries: targetsForSelectedArea().map((target) => target.industry),
    }),
  });
  const payload = await response.json();
  if (!response.ok) {
    alert(payload.error || "取得に失敗しました");
    return;
  }
  elements.researchDialog.close();
  await loadState(false);
}

function downloadContactsCsv() {
  const params = new URLSearchParams();
  params.set("area", state.filters.area);
  if (state.filters.industry) {
    params.set("industry", state.filters.industry);
  }
  if (state.filters.status) {
    params.set("status", state.filters.status);
  }
  params.set("contact", "emailOrPhone");
  window.location.href = `/api/leads/contact-csv?${params.toString()}`;
}

async function generateOutbox() {
  elements.generateOutboxButton.disabled = true;
  setSync("busy", "文面作成中", "送付キューを作成");
  const response = await fetch("/api/outreach/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const payload = await response.json().catch(() => ({}));
  elements.generateOutboxButton.disabled = false;
  if (!response.ok) {
    setSync("warn", "生成失敗", payload.error || "文面生成に失敗しました");
    return;
  }
  await loadState(false);
  switchPanel("outbox");
  setSync("live", "生成済み", `${payload.created || 0}件の下書き`);
}

async function handleOutboxAction(button) {
  const card = button.closest("[data-draft-id]");
  const draftId = card.dataset.draftId;
  const draft = (state.data.outbox || []).find((item) => item.id === draftId);
  if (!draft) {
    return;
  }
  const action = button.dataset.action;
  if (action === "copy") {
    const text = card.querySelector('[data-draft-field="message"]').value;
    await navigator.clipboard.writeText(text);
    setSync("live", "コピー済み", draft.leadName || draft.leadId);
    return;
  }
  if (action === "open") {
    openOutboxDestination(draft, card);
    return;
  }
  if (action === "save") {
    await saveOutboxDraft(card);
    return;
  }
  if (action === "sent") {
    const saved = await saveOutboxDraft(card, false);
    if (!saved) {
      return;
    }
    button.disabled = true;
    const response = await fetch(`/api/outbox/${encodeURIComponent(draftId)}/mark-sent`, { method: "POST" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      button.disabled = false;
      setSync("warn", "記録失敗", payload.error || "送付済みにできませんでした");
      return;
    }
    await loadState(false);
    setSync("live", "送付記録済み", draft.leadName || draft.leadId);
  }
}

async function saveOutboxDraft(card, showMessage = true) {
  const draftId = card.dataset.draftId;
  const subject = card.querySelector('[data-draft-field="subject"]')?.value || "";
  const message = card.querySelector('[data-draft-field="message"]')?.value || "";
  const note = card.querySelector('[data-draft-field="note"]')?.value || "";
  const response = await fetch(`/api/outbox/${encodeURIComponent(draftId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subject, message, note }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    setSync("warn", "保存失敗", payload.error || "下書きを保存できませんでした");
    return false;
  }
  if (showMessage) {
    setSync("live", "下書き保存済み", payload.draft?.leadName || "");
    await loadState(false);
  }
  return true;
}

function openOutboxDestination(draft, card) {
  if (!draft.destination) {
    setSync("warn", "宛先なし", "リードの連絡先を確認してください");
    return;
  }
  const subject = card.querySelector('[data-draft-field="subject"]')?.value || draft.subject || "";
  const message = card.querySelector('[data-draft-field="message"]')?.value || draft.message || "";
  if (draft.channel === "email") {
    window.location.href = `mailto:${draft.destination}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
    return;
  }
  window.open(draft.destination, "_blank", "noopener");
}

function filteredLeads() {
  const priorityWeight = { 高: 3, 中: 2, 低: 1 };
  return state.data.leads.filter((lead) => {
    if (lead.area !== state.filters.area) return false;
    if (state.filters.industry && lead.industry !== state.filters.industry) return false;
    if (state.filters.status && lead.status !== state.filters.status) return false;
    if (state.filters.contact === "instagram" && !lead.instagram) return false;
    if (state.filters.contact === "email" && !lead.email) return false;
    if (state.filters.contact === "phone" && !lead.phone) return false;
    if (state.filters.contact === "contactUrl" && !lead.contactUrl) return false;
    if (state.filters.contact === "missing" && (lead.instagram || lead.email || lead.contactUrl || lead.phone)) return false;
    if (state.filters.search) {
      const haystack = [lead.name, lead.website, lead.instagram, lead.contactUrl, lead.email, lead.phone, lead.address, lead.memo, lead.hypothesis].join(" ").toLowerCase();
      if (!haystack.includes(state.filters.search)) return false;
    }
    return true;
  }).sort((a, b) => {
    const priorityDiff = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
    if (priorityDiff !== 0) return priorityDiff;
    return Number(b.priorityScore || 0) - Number(a.priorityScore || 0);
  });
}

function switchPanel(panel) {
  state.panel = panel;
  for (const button of document.querySelectorAll(".nav-item")) {
    button.classList.toggle("active", button.dataset.panel === panel);
  }
  document.querySelector("#dashboardPanel").classList.toggle("hidden", panel !== "dashboard");
  document.querySelector("#leadsPanel").classList.toggle("hidden", panel !== "leads");
  document.querySelector("#outboxPanel").classList.toggle("hidden", panel !== "outbox");
  document.querySelector("#contactsPanel").classList.toggle("hidden", panel !== "contacts");
  document.querySelector("#pipelinePanel").classList.toggle("hidden", panel !== "pipeline");
}

function inputField(field, label, value, type = "text") {
  return `
    <label>
      <span>${label}</span>
      <input data-field="${field}" type="${type}" value="${escapeAttribute(value || "")}" />
    </label>
  `;
}

function selectField(field, label, value, options) {
  return `
    <label>
      <span>${label}</span>
      <select data-field="${field}">
        ${options.map((option) => `<option value="${escapeAttribute(option)}" ${option === value ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}
      </select>
    </label>
  `;
}

function textareaField(field, label, value) {
  return `
    <label class="wide">
      <span>${label}</span>
      <textarea data-field="${field}" rows="3">${escapeHtml(value || "")}</textarea>
    </label>
  `;
}

function readonlyField(label, value) {
  return `
    <label>
      <span>${label}</span>
      <div class="readonly-value">${escapeHtml(value || "-")}</div>
    </label>
  `;
}

function readonlyTextarea(label, value) {
  return `
    <label class="wide">
      <span>${label}</span>
      <div class="readonly-note">${escapeHtml(value || "-")}</div>
    </label>
  `;
}

function contactBadges(lead) {
  const badges = [];
  if (lead.instagram) badges.push("IG");
  if (lead.email) badges.push("Mail");
  if (lead.phone) badges.push("TEL");
  if (lead.contactUrl) badges.push("Form");
  return badges.length ? badges.map((badge) => `<span class="mini">${badge}</span>`).join("") : `<span class="muted">未取得</span>`;
}

function statusClass(status) {
  if (status === "取得待ち") return "neutral";
  if (["返信あり", "商談調整", "商談済"].includes(status)) return "blue";
  if (["診断提案", "診断受注", "開発提案"].includes(status)) return "amber";
  if (status === "開発成約") return "green";
  if (["対象外", "保留"].includes(status)) return "red";
  return "";
}

function priorityClass(priority) {
  if (priority === "高") return "green";
  if (priority === "中") return "amber";
  if (priority === "低") return "neutral";
  return "";
}

function withAutomaticPriority(lead) {
  const result = calculateLeadPriority(lead);
  return {
    ...lead,
    priority: result.priority,
    priorityScore: result.score,
    priorityReason: result.reason,
  };
}

function calculateLeadPriority(lead) {
  if (lead.status === "取得待ち" || (!lead.name && !lead.placeId)) {
    return { priority: "低", score: 0, reason: "0点: まだ候補未取得のため判定対象外" };
  }
  if (lead.status === "対象外") {
    return { priority: "低", score: 0, reason: "0点: 対象外ステータス" };
  }

  let score = 0;
  const reasons = [];
  const add = (points, label) => {
    score += points;
    reasons.push(`${points > 0 ? "+" : ""}${points} ${label}`);
  };

  if (lead.industry?.includes("フィットネス")) add(22, "継続課金・体験予約がありアプリ化相性が高い");
  else if (lead.industry?.includes("美容")) add(20, "再来店・顧客メモが重要でアプリ化相性が高い");
  else if (lead.industry?.includes("飲食")) add(16, "予約・常連管理の余地がある");
  else if (lead.industry?.includes("タクシー")) add(14, "地域密着・配車/問い合わせ導線の整理余地がある");
  else add(10, "店舗業態");

  const directContacts = [lead.instagram, lead.email, lead.contactUrl, lead.phone].filter(Boolean).length;
  if (lead.instagram) add(28, "Instagramありで初回接触しやすい");
  if (lead.email) add(18, "メールあり");
  if (lead.contactUrl) add(16, "問い合わせフォームあり");
  if (lead.website) add(8, "公式サイトあり");
  if (lead.phone) add(10, "電話番号あり");
  if (directContacts >= 2) add(6, "複数チャネルで接触可能");
  if (directContacts === 0) add(-25, "DM/メール/フォーム未取得");

  const rating = Number(lead.rating || 0);
  const reviewCount = Number(lead.reviewCount || 0);
  if (rating >= 4.5) add(10, "評価4.5以上で満足度が高い");
  else if (rating >= 4.0) add(7, "評価4.0以上");
  else if (rating >= 3.5) add(3, "評価3.5以上");
  else if (rating > 0 && rating < 3.2) add(-6, "評価が低く提案温度が読みにくい");

  if (reviewCount >= 20 && reviewCount <= 300) add(12, "口コミ20〜300件で小〜中規模かつ稼働感あり");
  else if (reviewCount >= 8) add(8, "口コミ8件以上で営業中の実態が見える");
  else if (reviewCount > 300 && reviewCount <= 1000) add(6, "口コミ多数で集客量あり");
  else if (reviewCount > 1000) add(2, "口コミが非常に多く大型/チェーンの可能性あり");
  else if (reviewCount > 0) add(2, "口コミあり");
  else add(-6, "口コミ未取得/少数で温度感が読みにくい");

  const name = [lead.name, lead.website, lead.memo].join(" ").toLowerCase();
  if (includesAny(name, ["パーソナル", "personal", "private", "プライベート", "個室", "隠れ家", "hair room", "salon"])) {
    add(8, "個店・専門店らしく意思決定者に届きやすい");
  }
  if (includesAny(name, ["エニタイム", "anytime", "chocozap", "チョコザップ", "コナミ", "ルネサンス", "セントラル", "fastgym", "vansan", "24/7", "ホットヨガスタジオlaver", "lava"])) {
    add(-12, "大型チェーン/本部決裁の可能性");
  }
  if ((lead.industry?.includes("美容") || lead.industry?.includes("フィットネス")) && lead.instagram) {
    add(6, "ビジュアル訴求業態でInstagram接触と相性が良い");
  }
  if (lead.industry?.includes("飲食") && !lead.instagram && !lead.contactUrl) {
    add(-8, "飲食店でDM/フォーム導線が弱い");
  }

  if (directContacts === 0) {
    score = Math.min(score, 39);
  }

  return {
    priority: score >= 70 ? "高" : score >= 45 ? "中" : "低",
    score,
    reason: `${score}点: ${reasons.slice(0, 8).join(" / ")}`,
  };
}

function includesAny(text, keywords) {
  return keywords.some((keyword) => text.includes(keyword.toLowerCase()));
}

function outboxStatusLabel(status) {
  if (status === "sent") return "送付済み";
  if (status === "skipped") return "見送り";
  return "下書き";
}

function outboxMessageWithLp(draft) {
  const message = draft.message || "";
  const lpUrl = lpUrlForIndustry(draft.industry || "");
  if (!lpUrl || message.includes(lpUrl)) {
    return message;
  }

  const isMailLike = draft.channel === "email" || draft.channel === "form";
  if (isMailLike) {
    const mailCta = "\nもし現在の管理で少しでも手間があれば";
    const lpBlock = `\n業種別の詳しい内容はこちらにまとめています。\n${lpUrl}\n`;
    return message.includes(mailCta)
      ? message.replace(mailCta, `${lpBlock}${mailCta}`)
      : `${message}\n\n業種別の詳しい内容はこちらにまとめています。\n${lpUrl}`;
  }

  const dmCta = "\nスタンプ1つでもお気軽にご返信ください！";
  const lpBlock = `\n詳しい内容はこちらにもまとめています。\n${lpUrl}`;
  return message.includes(dmCta)
    ? message.replace(dmCta, `${lpBlock}${dmCta}`)
    : `${message}\n\n詳しい内容はこちらにもまとめています。\n${lpUrl}`;
}

function lpUrlForIndustry(industry) {
  if (industry.includes("フィットネス")) {
    return "https://bescode.jp/lp/fitness";
  }
  if (industry.includes("美容")) {
    return "https://bescode.jp/lp/beauty";
  }
  if (industry.includes("飲食")) {
    return "https://bescode.jp/lp/food_service";
  }
  return "";
}

function setSync(kind, text, meta) {
  elements.syncDot.className = `sync-dot ${kind}`;
  elements.syncText.textContent = text;
  elements.syncMeta.textContent = meta;
}

function percent(value, total) {
  return total ? Math.round((value / total) * 100) : 0;
}

function formatTime(value) {
  if (!value) return "";
  return new Date(value).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function addDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replaceAll("\n", " ");
}

function cssEscape(value) {
  if (window.CSS?.escape) {
    return window.CSS.escape(value);
  }
  return String(value).replaceAll('"', '\\"');
}
