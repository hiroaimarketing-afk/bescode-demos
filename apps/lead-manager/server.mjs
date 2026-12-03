import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { existsSync, createReadStream } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..", "..");
const publicDir = path.join(__dirname, "public");
const dataDir = path.join(__dirname, "data");
const statePath = path.join(dataDir, "state.json");
const logoPath = path.join(rootDir, "site", "assets", "bescode-logo.png");
const preferredPort = Number(process.env.PORT || 4273);

const placesApiKey = process.env.GOOGLE_MAPS_API_KEY || "";
const managerPassword = process.env.LEAD_MANAGER_PASSWORD || "";
const authCookieName = "lead_manager_session";
const authCookieValue = managerPassword
  ? crypto.createHash("sha256").update(`lead-manager:${managerPassword}`).digest("hex")
  : "";
const textSearchUrl = "https://places.googleapis.com/v1/places:searchText";
const textSearchFieldMask = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.googleMapsUri",
  "places.businessStatus",
  "places.rating",
  "places.userRatingCount",
  "places.primaryType",
  "places.types",
  "nextPageToken",
].join(",");

const targetDefinitions = [
  {
    industry: "フィットネスジム",
    area: "東京都",
    regionCode: "TOKYO",
    query: "パーソナルジム 東京都",
    includedType: "gym",
    strictTypeFiltering: true,
    maxResults: 50,
    priority: "高",
    code: "GYM",
  },
  {
    industry: "美容室",
    area: "東京都",
    regionCode: "TOKYO",
    query: "美容室 東京都",
    includedType: "hair_salon",
    strictTypeFiltering: true,
    maxResults: 50,
    priority: "中",
    code: "SALON",
  },
  {
    industry: "飲食店",
    area: "東京都",
    regionCode: "TOKYO",
    query: "レストラン 東京都",
    includedType: "restaurant",
    strictTypeFiltering: true,
    maxResults: 50,
    priority: "中",
    code: "FOOD",
  },
  {
    industry: "タクシー会社",
    area: "大阪府",
    regionCode: "OSAKA",
    query: "タクシー会社 大阪府",
    includedType: "",
    strictTypeFiltering: false,
    maxResults: 50,
    priority: "中",
    code: "TAXI",
  },
];

const statusOptions = [
  "取得待ち",
  "未接触",
  "接触中",
  "返信あり",
  "商談調整",
  "商談済",
  "診断提案",
  "診断受注",
  "開発提案",
  "開発成約",
  "保留",
  "対象外",
];

const clients = new Set();
let researchRunning = false;

await fs.mkdir(dataDir, { recursive: true });
let state = normalizeState(await loadState());

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);

    if (url.pathname === "/api/events") {
      handleEvents(response);
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
      return;
    }

    if (url.pathname === "/assets/bescode-logo.png") {
      await sendFile(response, logoPath, "image/png");
      return;
    }

    await handleStatic(response, url.pathname);
  } catch (error) {
    sendJson(response, 500, { error: error.message || "Internal server error" });
  }
});

listenWithFallback(server, preferredPort);

function listenWithFallback(targetServer, requestedPort, attemptsLeft = 10) {
  targetServer.once("error", (error) => {
    if (error.code === "EADDRINUSE" && attemptsLeft > 0) {
      const nextPort = requestedPort + 1;
      console.log(`Port ${requestedPort} is already in use. Trying ${nextPort}...`);
      listenWithFallback(targetServer, nextPort, attemptsLeft - 1);
      return;
    }
    throw error;
  });
  targetServer.listen(requestedPort, () => {
    console.log(`Lead Manager running at http://localhost:${requestedPort}`);
  });
}

async function handleApi(request, response, url) {
  if (request.method === "GET" && url.pathname === "/api/health") {
    sendJson(response, 200, {
      ok: true,
      apiKeyConfigured: Boolean(placesApiKey),
      researchRunning,
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/session") {
    sendJson(response, 200, {
      authRequired: Boolean(managerPassword),
      authenticated: isAuthenticated(request),
    });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/login") {
    const body = await readJson(request);
    if (!managerPassword) {
      sendJson(response, 200, { authenticated: true });
      return;
    }
    if (body.password !== managerPassword) {
      sendJson(response, 401, { error: "パスワードが違います。" });
      return;
    }
    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Set-Cookie": `${authCookieName}=${authCookieValue}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`,
    });
    response.end(JSON.stringify({ authenticated: true }));
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/logout") {
    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Set-Cookie": `${authCookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
    });
    response.end(JSON.stringify({ authenticated: false }));
    return;
  }

  if (!isAuthenticated(request)) {
    sendJson(response, 401, { error: "ログインが必要です。" });
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/state") {
    sendJson(response, 200, publicState());
    return;
  }

  if (request.method === "GET" && url.pathname === "/api/leads/contact-csv") {
    sendContactCsv(response, url);
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/outreach/generate") {
    const body = await readJson(request);
    const leadIds = Array.isArray(body.leadIds) && body.leadIds.length
      ? new Set(body.leadIds)
      : null;
    const leads = state.leads.filter((lead) => {
      if (leadIds && !leadIds.has(lead.id)) {
        return false;
      }
      if (lead.status === "取得待ち" || lead.status === "対象外") {
        return false;
      }
      return lead.instagram || lead.email || lead.contactUrl;
    });
    const created = [];
    for (const lead of leads) {
      const drafts = createOutreachDrafts(lead);
      for (const draft of drafts) {
        const existingIndex = state.outbox.findIndex((item) => (
          item.leadId === lead.id
          && item.status === "draft"
          && item.channel === draft.channel
          && (item.patternId === draft.patternId || (!item.patternId && ["pattern1", "mail", "form"].includes(draft.patternId)))
        ));
        if (existingIndex >= 0) {
          state.outbox[existingIndex] = { ...state.outbox[existingIndex], ...draft, id: state.outbox[existingIndex].id };
          created.push(state.outbox[existingIndex]);
        } else {
          state.outbox.unshift(draft);
          created.push(draft);
        }
      }
    }
    await saveAndBroadcast("outreach:generate");
    sendJson(response, 201, { created: created.length, drafts: created });
    return;
  }

  if (request.method === "PUT" && url.pathname.startsWith("/api/outbox/")) {
    const draftId = decodeURIComponent(url.pathname.replace("/api/outbox/", ""));
    const body = await readJson(request);
    const draft = state.outbox.find((item) => item.id === draftId);
    if (!draft) {
      sendJson(response, 404, { error: "Draft not found" });
      return;
    }
    for (const key of ["subject", "message", "status", "note"]) {
      if (Object.prototype.hasOwnProperty.call(body, key)) {
        draft[key] = body[key];
      }
    }
    draft.updatedAt = new Date().toISOString();
    await saveAndBroadcast("outreach:update");
    sendJson(response, 200, { draft });
    return;
  }

  if (request.method === "POST" && url.pathname.startsWith("/api/outbox/") && url.pathname.endsWith("/mark-sent")) {
    const draftId = decodeURIComponent(url.pathname.replace("/api/outbox/", "").replace("/mark-sent", ""));
    const draft = state.outbox.find((item) => item.id === draftId);
    if (!draft) {
      sendJson(response, 404, { error: "Draft not found" });
      return;
    }
    if (draft.status === "sent") {
      sendJson(response, 200, { draft });
      return;
    }
    draft.status = "sent";
    draft.sentAt = new Date().toISOString();
    draft.updatedAt = draft.sentAt;
    const lead = state.leads.find((item) => item.id === draft.leadId);
    if (lead) {
      if (lead.status === "未接触") {
        lead.status = "接触中";
      }
      lead.firstContactDate ||= today();
      lead.nextActionDate = addDays(7);
      lead.nextAction = "未返信なら追客";
      lead.updatedAt = new Date().toISOString();
    }
    state.contacts.unshift({
      id: `CONTACT-${Date.now()}`,
      leadId: draft.leadId,
      leadName: draft.leadName,
      date: today(),
      channel: draft.channelLabel,
      count: 1,
      note: `送付済み: ${draft.subject || draft.message.slice(0, 40)}`,
      reaction: "未返信",
      nextActionDate: addDays(7),
      nextAction: "未返信なら追客",
      owner: lead?.owner || "",
      createdAt: new Date().toISOString(),
    });
    await saveAndBroadcast("outreach:sent");
    sendJson(response, 200, { draft });
    return;
  }

  if (request.method === "PUT" && url.pathname.startsWith("/api/leads/")) {
    const leadId = decodeURIComponent(url.pathname.replace("/api/leads/", ""));
    const body = await readJson(request);
    const lead = state.leads.find((item) => item.id === leadId);
    if (!lead) {
      sendJson(response, 404, { error: "Lead not found" });
      return;
    }
    const editable = [
      "name",
      "website",
      "instagram",
      "contactUrl",
      "email",
      "phone",
      "priority",
      "status",
      "firstContactDate",
      "nextActionDate",
      "nextAction",
      "owner",
      "hypothesis",
      "memo",
    ];
    for (const key of editable) {
      if (Object.prototype.hasOwnProperty.call(body, key)) {
        lead[key] = body[key];
      }
    }
    applyAutomaticPriority(lead);
    lead.updatedAt = new Date().toISOString();
    await saveAndBroadcast("lead:update");
    sendJson(response, 200, { lead });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/contacts") {
    const body = await readJson(request);
    const contact = {
      id: `CONTACT-${Date.now()}`,
      leadId: body.leadId || "",
      leadName: body.leadName || "",
      date: body.date || today(),
      channel: body.channel || "Instagram DM",
      count: Number(body.count || 1),
      note: body.note || "",
      reaction: body.reaction || "未返信",
      nextActionDate: body.nextActionDate || "",
      nextAction: body.nextAction || "",
      owner: body.owner || "",
      createdAt: new Date().toISOString(),
    };
    state.contacts.unshift(contact);
    const lead = state.leads.find((item) => item.id === contact.leadId);
    if (lead && lead.status === "未接触") {
      lead.status = "接触中";
      lead.firstContactDate ||= contact.date;
      lead.nextActionDate = contact.nextActionDate || lead.nextActionDate;
      lead.nextAction = contact.nextAction || lead.nextAction;
      lead.updatedAt = new Date().toISOString();
    }
    await saveAndBroadcast("contact:create");
    sendJson(response, 201, { contact });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/pipeline") {
    const body = await readJson(request);
    const pipeline = {
      id: `PIPE-${Date.now()}`,
      leadId: body.leadId || "",
      leadName: body.leadName || "",
      industry: body.industry || "",
      meetingDate: body.meetingDate || "",
      issue: body.issue || "",
      diagnosisProposalDate: body.diagnosisProposalDate || "",
      diagnosisWonDate: body.diagnosisWonDate || "",
      diagnosisAmount: Number(body.diagnosisAmount || 0),
      proposalDate: body.proposalDate || "",
      wonDate: body.wonDate || "",
      developmentAmount: Number(body.developmentAmount || 0),
      monthlyMaintenance: Number(body.monthlyMaintenance || 0),
      status: body.status || "商談調整",
      memo: body.memo || "",
      createdAt: new Date().toISOString(),
    };
    state.pipeline.unshift(pipeline);
    const lead = state.leads.find((item) => item.id === pipeline.leadId);
    if (lead) {
      lead.status = pipeline.status;
      lead.updatedAt = new Date().toISOString();
    }
    await saveAndBroadcast("pipeline:create");
    sendJson(response, 201, { pipeline });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/research/run") {
    const body = await readJson(request);
    if (!placesApiKey) {
      sendJson(response, 400, { error: "GOOGLE_MAPS_API_KEY が未設定です。サーバー環境変数に設定してください。" });
      return;
    }
    if (researchRunning) {
      sendJson(response, 409, { error: "取得処理がすでに実行中です。" });
      return;
    }

    researchRunning = true;
    try {
      const limitPerIndustry = Math.min(Number(body.limitPerIndustry || 50), state.settings.maxResultsPerIndustry);
      const selectedIndustries = Array.isArray(body.industries) && body.industries.length
        ? new Set(body.industries)
        : new Set(targetDefinitions.map((target) => target.industry));
      const targets = targetDefinitions.filter((target) => selectedIndustries.has(target.industry));
      const estimatedRequests = targets.reduce((sum, target) => sum + Math.ceil(Math.min(limitPerIndustry, target.maxResults) / 20), 0);
      ensureDailyQuota(estimatedRequests);
      const summary = await runResearch(targets, limitPerIndustry, Boolean(body.enrichWebsites));
      state.apiUsage.lastRunAt = new Date().toISOString();
      state.apiUsage.lastRunSummary = summary;
      await saveAndBroadcast("research:complete");
      sendJson(response, 200, { summary });
    } finally {
      researchRunning = false;
    }
    return;
  }

  sendJson(response, 404, { error: "Not found" });
}

function isAuthenticated(request) {
  if (!managerPassword) {
    return true;
  }
  const cookies = parseCookies(request.headers.cookie || "");
  return cookies[authCookieName] === authCookieValue;
}

function parseCookies(header) {
  const cookies = {};
  for (const part of header.split(";")) {
    const [rawKey, ...rawValue] = part.trim().split("=");
    if (!rawKey) {
      continue;
    }
    cookies[rawKey] = decodeURIComponent(rawValue.join("=") || "");
  }
  return cookies;
}

async function runResearch(targets, limitPerIndustry, enrichWebsites) {
  const summary = [];
  const seenPlaceIds = new Set(state.leads.map((lead) => lead.placeId).filter(Boolean));

  for (const target of targets) {
    let fetched = 0;
    let pageToken = "";
    const rows = [];

    while (fetched < limitPerIndustry) {
      const pageSize = Math.min(20, limitPerIndustry - fetched);
      const body = {
        textQuery: target.query,
        languageCode: "ja",
        regionCode: "JP",
        pageSize,
      };
      if (target.includedType) {
        body.includedType = target.includedType;
        body.strictTypeFiltering = target.strictTypeFiltering !== false;
      }
      if (pageToken) {
        body.pageToken = pageToken;
      }

      ensureDailyQuota(1);
      const payload = await placesTextSearch(body);
      state.apiUsage.textSearchRequests += 1;

      for (const place of payload.places || []) {
        if (fetched >= limitPerIndustry) {
          break;
        }
        if (place.id && seenPlaceIds.has(place.id)) {
          continue;
        }
        if (place.id) {
          seenPlaceIds.add(place.id);
        }
        const contacts = enrichWebsites && place.websiteUri
          ? await inspectWebsite(place.websiteUri)
          : { emails: [], instagramUrls: [], contactUrls: [] };
        const lead = buildLeadFromPlace(place, target, contacts);
        upsertLead(target, fetched, lead);
        rows.push(lead.id);
        fetched += 1;
        await sleep(state.settings.requestDelayMs);
      }

      pageToken = payload.nextPageToken || "";
      if (!pageToken) {
        break;
      }
      await sleep(Math.max(state.settings.requestDelayMs, 1600));
    }

    summary.push({ industry: target.industry, fetched: rows.length });
  }

  return summary;
}

async function placesTextSearch(body) {
  const response = await fetch(textSearchUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": placesApiKey,
      "X-Goog-FieldMask": textSearchFieldMask,
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Google Places API error: HTTP ${response.status} ${await response.text()}`);
  }
  return response.json();
}

async function inspectWebsite(url) {
  const html = await fetchHtml(url);
  if (!html) {
    return { emails: [], instagramUrls: [], contactUrls: [] };
  }
  const contactUrls = unique(findContactLinks(url, html)).slice(0, 3);
  const emails = extractEmails(html);
  const instagramUrls = extractInstagramUrls(html);
  for (const contactUrl of contactUrls) {
    const contactHtml = await fetchHtml(contactUrl);
    if (contactHtml) {
      emails.push(...extractEmails(contactHtml));
      instagramUrls.push(...extractInstagramUrls(contactHtml));
    }
    await sleep(250);
  }
  return {
    emails: unique(emails),
    instagramUrls: unique(instagramUrls),
    contactUrls,
  };
}

async function fetchHtml(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(normalizeUrl(url), {
      headers: {
        "User-Agent": "bescode-lead-manager/1.0 (+manual sales research)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: controller.signal,
    });
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || (!contentType.includes("text/html") && !contentType.includes("application/xhtml"))) {
      return "";
    }
    return response.text();
  } catch {
    return "";
  } finally {
    clearTimeout(timeout);
  }
}

function buildLeadFromPlace(place, target, contacts) {
  const sequence = nextIndustrySequence(target.code);
  const lead = {
    id: `${target.regionCode || "TOKYO"}-${target.code}-${String(sequence).padStart(4, "0")}`,
    name: place.displayName?.text || "",
    industry: target.industry,
    area: target.area,
    website: place.websiteUri || "",
    instagram: contacts.instagramUrls[0] || "",
    contactUrl: contacts.contactUrls[0] || "",
    email: contacts.emails[0] || "",
    phone: place.nationalPhoneNumber || place.internationalPhoneNumber || "",
    address: place.formattedAddress || "",
    googleMapsUrl: place.googleMapsUri || "",
    rating: place.rating || "",
    reviewCount: place.userRatingCount || "",
    priority: target.priority,
    status: "未接触",
    firstContactDate: "",
    nextActionDate: "",
    nextAction: "公式サイト/Instagramを確認して初回接触",
    owner: "",
    hypothesis: hypothesisFor(target.industry),
    memo: `検索クエリ: ${target.query}`,
    fetchedAt: today(),
    placeId: place.id || "",
    source: "Google Places API + 公式Webサイト",
    updatedAt: new Date().toISOString(),
  };
  return applyAutomaticPriority(lead);
}

function upsertLead(target, index, newLead) {
  const existingByPlace = state.leads.findIndex((lead) => lead.placeId && lead.placeId === newLead.placeId);
  if (existingByPlace >= 0) {
    state.leads[existingByPlace] = { ...state.leads[existingByPlace], ...newLead, id: state.leads[existingByPlace].id };
    return;
  }

  const placeholders = state.leads.filter((lead) => lead.area === target.area && lead.industry === target.industry && lead.status === "取得待ち");
  const placeholder = placeholders[index] || placeholders[0];
  if (placeholder) {
    Object.assign(placeholder, newLead, { id: placeholder.id });
  } else {
    state.leads.push(newLead);
  }
}

function nextIndustrySequence(code) {
  const target = targetDefinitions.find((item) => item.code === code);
  const prefix = `${target?.regionCode || "TOKYO"}-${code}-`;
  const numbers = state.leads
    .filter((lead) => lead.id.startsWith(prefix))
    .map((lead) => Number(lead.id.replace(prefix, "")))
    .filter(Number.isFinite);
  return numbers.length ? Math.max(...numbers) + 1 : 1;
}

function ensureDailyQuota(requestsToAdd) {
  const currentDate = today();
  if (state.apiUsage.date !== currentDate) {
    state.apiUsage.date = currentDate;
    state.apiUsage.textSearchRequests = 0;
  }
  if (state.apiUsage.textSearchRequests + requestsToAdd > state.settings.dailyTextSearchLimit) {
    throw new Error(`日次API上限に達します。現在 ${state.apiUsage.textSearchRequests} / 上限 ${state.settings.dailyTextSearchLimit}`);
  }
}

function publicState() {
  return {
    ...state,
    runtime: {
      apiKeyConfigured: Boolean(placesApiKey),
      researchRunning,
    },
    stats: calculateStats(),
  };
}

function sendContactCsv(response, url) {
  const area = url.searchParams.get("area") || "";
  const industry = url.searchParams.get("industry") || "";
  const status = url.searchParams.get("status") || "";
  const contact = url.searchParams.get("contact") || "";
  const rows = state.leads
    .filter((lead) => lead.status !== "取得待ち")
    .filter((lead) => !area || lead.area === area)
    .filter((lead) => !industry || lead.industry === industry)
    .filter((lead) => !status || lead.status === status)
    .filter((lead) => {
      if (contact === "email") return Boolean(lead.email);
      if (contact === "phone") return Boolean(lead.phone);
      if (contact === "emailOrPhone") return Boolean(lead.email || lead.phone);
      if (contact === "missing") return !lead.email && !lead.phone;
      return true;
    });
  const headers = ["会社名", "業種", "地域", "メールアドレス", "電話番号", "Webサイト", "問い合わせURL", "住所", "Google Maps", "ステータス", "メモ"];
  const csvRows = [
    headers,
    ...rows.map((lead) => [
      lead.name,
      lead.industry,
      lead.area,
      lead.email,
      lead.phone,
      lead.website,
      lead.contactUrl,
      lead.address,
      lead.googleMapsUrl,
      lead.status,
      lead.memo,
    ]),
  ];
  const csv = `\uFEFF${csvRows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
  const filename = contactCsvFilename(area, industry);
  response.writeHead(200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filename}"`,
  });
  response.end(csv);
}

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function contactCsvFilename(area, industry) {
  const areaPart = area ? area.replaceAll(/\s/g, "") : "all";
  const industryPart = industry ? industry.replaceAll(/\s/g, "") : "contacts";
  return encodeURIComponent(`${areaPart}_${industryPart}_contacts.csv`);
}

function calculateStats() {
  const leads = state.leads;
  const count = (predicate) => leads.filter(predicate).length;
  const byIndustry = targetDefinitions.map((target) => {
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
  const byStatus = statusOptions.map((status) => ({
    status,
    count: count((lead) => lead.status === status),
  }));
  const todayDate = today();
  return {
    total: leads.length,
    fetched: count((lead) => lead.status !== "取得待ち"),
    pending: count((lead) => lead.status === "取得待ち"),
    instagram: count((lead) => lead.instagram),
    email: count((lead) => lead.email),
    contactUrl: count((lead) => lead.contactUrl),
    outboxDrafts: state.outbox.filter((item) => item.status === "draft").length,
    outboxSentToday: state.outbox.filter((item) => item.status === "sent" && item.sentAt?.startsWith(todayDate)).length,
    overdue: count((lead) => lead.nextActionDate && lead.nextActionDate < todayDate && lead.status !== "開発成約"),
    meetings: count((lead) => ["商談調整", "商談済", "診断提案", "診断受注", "開発提案", "開発成約"].includes(lead.status)),
    won: count((lead) => lead.status === "開発成約"),
    byIndustry,
    byStatus,
  };
}

async function loadState() {
  if (existsSync(statePath)) {
    const text = await fs.readFile(statePath, "utf8");
    return JSON.parse(text);
  }
  const initial = createInitialState();
  await fs.writeFile(statePath, JSON.stringify(initial, null, 2), "utf8");
  return initial;
}

function createInitialState() {
  const leads = [];
  for (const target of targetDefinitions) {
    for (let index = 1; index <= target.maxResults; index += 1) {
      leads.push(createPlaceholderLead(target, index));
    }
  }
  return {
    version: 1,
    settings: {
      targets: targetDefinitions,
      statusOptions,
      dailyTextSearchLimit: 12,
      maxResultsPerIndustry: 50,
      requestDelayMs: 450,
    },
    apiUsage: {
      date: today(),
      textSearchRequests: 0,
      lastRunAt: "",
      lastRunSummary: [],
    },
    leads,
    contacts: [],
    pipeline: [],
    outbox: [],
    updatedAt: new Date().toISOString(),
  };
}

function createPlaceholderLead(target, index) {
  return {
    id: `${target.regionCode || "TOKYO"}-${target.code}-${String(index).padStart(4, "0")}`,
    name: "",
    industry: target.industry,
    area: target.area,
    website: "",
    instagram: "",
    contactUrl: "",
    email: "",
    phone: "",
    address: "",
    googleMapsUrl: "",
    rating: "",
    reviewCount: "",
    priority: target.priority,
    status: "取得待ち",
    firstContactDate: "",
    nextActionDate: "",
    nextAction: "Google Places APIで候補取得",
    owner: "",
    hypothesis: hypothesisFor(target.industry),
    memo: `${target.query} / API取得待ち`,
    fetchedAt: today(),
    placeId: "",
    source: "取得枠",
    updatedAt: new Date().toISOString(),
  };
}

function normalizeState(loadedState) {
  const normalized = {
    ...loadedState,
    settings: {
      ...createInitialState().settings,
      ...(loadedState.settings || {}),
      targets: targetDefinitions,
      statusOptions,
    },
    apiUsage: loadedState.apiUsage || {
      date: today(),
      textSearchRequests: 0,
      lastRunAt: "",
      lastRunSummary: [],
    },
    leads: Array.isArray(loadedState.leads) ? loadedState.leads : [],
    contacts: Array.isArray(loadedState.contacts) ? loadedState.contacts : [],
    pipeline: Array.isArray(loadedState.pipeline) ? loadedState.pipeline : [],
    outbox: Array.isArray(loadedState.outbox) ? loadedState.outbox : [],
  };
  ensureTargetPlaceholders(normalized.leads);
  normalized.leads = normalized.leads.map((lead) => applyAutomaticPriority(lead));
  return normalized;
}

function ensureTargetPlaceholders(leads) {
  for (const target of targetDefinitions) {
    const existingCount = leads.filter((lead) => lead.area === target.area && lead.industry === target.industry).length;
    for (let index = existingCount + 1; index <= target.maxResults; index += 1) {
      leads.push(createPlaceholderLead(target, index));
    }
  }
}

function applyAutomaticPriority(lead) {
  const result = calculateLeadPriority(lead);
  lead.priority = result.priority;
  lead.priorityScore = result.score;
  lead.priorityReason = result.reason;
  return lead;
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
  if (includesAny(name, ["エニタイム", "anytime", "chocozap", "チョコザップ", "コナミ", "ルネサンス", "セントラル", "fastgym", "vansan", "24/7", "ホットヨガスタジオlaver", "lAVA".toLowerCase()])) {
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

  const priority = score >= 70 ? "高" : score >= 45 ? "中" : "低";
  return {
    priority,
    score,
    reason: `${score}点: ${reasons.slice(0, 8).join(" / ")}`,
  };
}

function includesAny(text, keywords) {
  return keywords.some((keyword) => text.includes(keyword.toLowerCase()));
}

function createOutreachDrafts(lead) {
  const channel = lead.instagram ? "instagram" : lead.email ? "email" : "form";
  const destination = channel === "instagram" ? lead.instagram : channel === "email" ? lead.email : lead.contactUrl;
  if (channel === "instagram") {
    return instagramMessageTemplatesFor(lead.industry).map((template) => createOutreachDraft({
      lead,
      channel,
      destination,
      subject: "",
      message: template.message,
      patternId: template.id,
      patternTitle: template.title,
    }));
  }
  return [createOutreachDraft({
    lead,
    channel,
    destination,
    subject: "予約・問い合わせ対応の整理について",
    message: buildMailMessage(lead),
    patternId: channel === "form" ? "form" : "mail",
    patternTitle: channel === "form" ? "問い合わせフォーム本文" : "メール本文",
  })];
}

function createOutreachDraft({ lead, channel, destination, subject, message, patternId, patternTitle }) {
  return {
    id: `OUT-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
    leadId: lead.id,
    leadName: lead.name || lead.id,
    industry: lead.industry,
    channel,
    channelLabel: channel === "instagram" ? "Instagram DM" : channel === "email" ? "メール" : "問い合わせフォーム",
    patternId,
    patternTitle,
    destination,
    subject,
    message,
    status: "draft",
    note: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function instagramMessageTemplatesFor(industry) {
  const lpUrl = lpUrlFor(industry);

  if (industry.includes("美容")) {
    return [
      {
        id: "pattern1",
        title: "パターン1: 事務作業・管理の負担軽減",
        message: `突然のご連絡失礼します。
bescodeの青木です。

美容室の運営では、
・予約の変更
・スタッフごとの空き状況
・施術メモ
・日々の売上確認
など、営業中も営業後も確認することが多いですよね✂️

そうした作業をスマホ1つでまとめられる、
美容室専用のシンプルなアプリをご提案しています。

毎日の事務作業を1時間ほど減らし、
施術や接客に集中できる時間を増やせます。

ご興味があれば、他店の改善事例（スマホで見られるデモ画面）をお送りします。
詳しい内容はこちらにもまとめています。
${lpUrl}
スタンプ1つでもお気軽にご返信ください！`,
      },
      {
        id: "pattern2",
        title: "パターン2: 顧客管理・リピート施策の効率化",
        message: `突然のご連絡失礼します。
bescodeの青木です。

美容室では、
・カラーや施術の履歴
・前回の会話メモ
・来店周期
・次回おすすめしたいメニュー
など、お客さまごとの情報が増えていきますよね✂️

そうした情報をスマホ1つでまとめられる、
美容室専用のシンプルなアプリをご提案しています。

次回来店の声かけや、好みに合わせたご案内がしやすくなり、
再来店づくりに使える時間を増やせます。

ご興味があれば、他店の改善事例（スマホで見られるデモ画面）をお送りします。
詳しい内容はこちらにもまとめています。
${lpUrl}
スタンプ1つでもお気軽にご返信ください！`,
      },
    ];
  }
  if (industry.includes("飲食")) {
    return [
      {
        id: "pattern1",
        title: "パターン1: 事務作業・管理の負担軽減",
        message: `突然のご連絡失礼します。
bescodeの青木です。

飲食店の運営では、
・予約台帳
・仕込み数
・売上確認
・スタッフへの共有
など、紙やメモでの管理が増えがちですよね🍽️

そうした作業をスマホ1つでまとめられる、
飲食店専用のシンプルなアプリをご提案しています。

毎日の事務作業を1時間ほど減らし、
仕込みや接客に使える時間を増やせます。

ご興味があれば、他店の改善事例（スマホで見られるデモ画面）をお送りします。
詳しい内容はこちらにもまとめています。
${lpUrl}
スタンプ1つでもお気軽にご返信ください！`,
      },
      {
        id: "pattern2",
        title: "パターン2: 顧客管理・リピート施策の効率化",
        message: `突然のご連絡失礼します。
bescodeの青木です。

飲食店では、
・来店履歴
・好きな席
・苦手な食材
・記念日
・次回の声かけ
など、常連さまの情報を覚えておくのも大切ですよね🍽️

そうした情報をスマホ1つでまとめられる、
飲食店専用のシンプルなアプリをご提案しています。

再来店につながるご案内や接客がしやすくなり、
リピートづくりに使える時間を増やせます。

ご興味があれば、他店の改善事例（スマホで見られるデモ画面）をお送りします。
詳しい内容はこちらにもまとめています。
${lpUrl}
スタンプ1つでもお気軽にご返信ください！`,
      },
    ];
  }
  return [
    {
      id: "pattern1",
      title: "パターン1: 事務作業・管理の負担軽減",
      message: `突然のご連絡失礼します。
bescodeの青木です。

ジム運営では、
・体験予約
・入会申込
・回数券の残数
・日々の売上確認
など、細かな管理が多くなりがちですよね🏋️

そうした作業をスマホ1つでまとめられる、
ジム専用のシンプルなアプリをご提案しています。

毎日の事務作業を1時間ほど減らし、
会員さま対応やトレーニング指導に使える時間を増やせます。

ご興味があれば、他店の改善事例（スマホで見られるデモ画面）をお送りします。
詳しい内容はこちらにもまとめています。
${lpUrl}
スタンプ1つでもお気軽にご返信ください！`,
    },
    {
      id: "pattern2",
      title: "パターン2: 顧客管理・リピート施策の効率化",
      message: `突然のご連絡失礼します。
bescodeの青木です。

ジム運営では、
・体験後のご連絡
・来店履歴
・回数券の残数
・休会中の方への声かけ
など、会員さまごとの管理が大変になりがちですよね🏋️

そうした情報をスマホ1つでまとめられる、
ジム専用のシンプルなアプリをご提案しています。

次回案内や再来店の声かけがしやすくなり、
継続して通っていただくための時間を増やせます。

ご興味があれば、他店の改善事例（スマホで見られるデモ画面）をお送りします。
詳しい内容はこちらにもまとめています。
${lpUrl}
スタンプ1つでもお気軽にご返信ください！`,
    },
  ];
}

function buildMailMessage(lead) {
  const name = lead.name || "ご担当者";
  const painLine = outreachPainLine(lead.industry);
  const lpUrl = lpUrlFor(lead.industry);
  return `${name}
ご担当者様

突然のご連絡失礼いたします。bescodeの青木と申します。
東京都内の小〜中規模店舗向けに、予約・問い合わせ・顧客フォローを一元管理する業務用Webアプリを制作しています。

貴店の情報を拝見し、${painLine}を整理できる余地があるのではと思い、ご連絡しました。

例えば、以下のような内容を店舗ごとの運用に合わせて小さく構築できます。
・問い合わせや予約の対応状況を一覧化
・初回接触、追客、来店後フォローの抜け漏れ防止
・スタッフ間で同じ進捗を見られる管理画面

業種別の詳しい内容はこちらにまとめています。
${lpUrl}

もし現在の管理で少しでも手間があれば、10分ほど現状を伺い、改善できそうかだけ無料で整理します。
ご興味があれば、このメールに「詳しく聞きたい」とだけご返信ください。

不要でしたら、この一通で連絡を止めます。
よろしくお願いいたします。

bescode
青木`;
}

function outreachPainLine(industry) {
  if (industry.includes("美容")) {
    return "予約、カルテ、再来店フォロー";
  }
  if (industry.includes("飲食")) {
    return "予約、問い合わせ、再来店フォロー";
  }
  if (industry.includes("タクシー")) {
    return "問い合わせ、配車依頼、法人顧客フォロー";
  }
  return "体験予約、入会前後のフォロー";
}

function lpUrlFor(industry) {
  if (industry.includes("フィットネス")) {
    return "https://bescode.jp/lp/fitness";
  }
  if (industry.includes("美容")) {
    return "https://bescode.jp/lp/beauty";
  }
  if (industry.includes("飲食")) {
    return "https://bescode.jp/lp/food_service";
  }
  return "https://bescode.jp/";
}

async function saveAndBroadcast(eventName) {
  state.updatedAt = new Date().toISOString();
  await fs.writeFile(statePath, JSON.stringify(state, null, 2), "utf8");
  broadcast({ event: eventName, updatedAt: state.updatedAt, stats: calculateStats() });
}

function handleEvents(response) {
  response.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  response.write(`data: ${JSON.stringify({ event: "connected", updatedAt: state.updatedAt })}\n\n`);
  clients.add(response);
  response.on("close", () => clients.delete(response));
}

function broadcast(payload) {
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    client.write(data);
  }
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

async function handleStatic(response, pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(publicDir, safePath));
  if (!filePath.startsWith(publicDir)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }
  const extension = path.extname(filePath).toLowerCase();
  const contentType = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
  }[extension] || "application/octet-stream";
  await sendFile(response, filePath, contentType);
}

async function sendFile(response, filePath, contentType) {
  if (!existsSync(filePath)) {
    sendJson(response, 404, { error: "Not found" });
    return;
  }
  response.writeHead(200, { "Content-Type": contentType });
  createReadStream(filePath).pipe(response);
}

function sendJson(response, status, payload) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

function hypothesisFor(industry) {
  if (industry.includes("美容")) {
    return "予約、カルテ、再来店フォローが分散していないか確認";
  }
  if (industry.includes("飲食")) {
    return "予約、注文、会計、顧客フォローの管理方法を確認";
  }
  if (industry.includes("タクシー")) {
    return "電話問い合わせ、配車依頼、法人顧客対応の管理方法を確認";
  }
  return "体験予約から入会フォローまでの手作業を確認";
}

function findContactLinks(baseUrl, pageHtml) {
  const links = [];
  const hrefPattern = /<a\s+[^>]*href=["']([^"']+)["']/gi;
  const hints = ["contact", "inquiry", "toiawase", "otoiawase", "reserve", "reservation", "booking", "mail", "form", "お問い合わせ", "予約"];
  let match;
  while ((match = hrefPattern.exec(pageHtml)) !== null) {
    const href = decodeHtml(match[1]).trim();
    if (href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("#") || href.startsWith("javascript:")) {
      continue;
    }
    if (!hints.some((hint) => href.toLowerCase().includes(hint) || href.includes(hint))) {
      continue;
    }
    try {
      const absolute = new URL(href, normalizeUrl(baseUrl)).toString();
      if (sameHost(baseUrl, absolute)) {
        links.push(absolute);
      }
    } catch {
      // Ignore malformed links.
    }
  }
  return links;
}

function extractEmails(pageHtml) {
  const emails = decodeHtml(pageHtml).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
  return unique(emails.map((email) => email.toLowerCase())).filter((email) => !/\.(png|jpe?g|gif|webp|svg)$/i.test(email));
}

function extractInstagramUrls(pageHtml) {
  const urls = [];
  const pattern = /https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9_.]+)\/?/gi;
  let match;
  while ((match = pattern.exec(decodeHtml(pageHtml))) !== null) {
    const username = match[1];
    if (!["p", "reel", "explore", "accounts"].includes(username.toLowerCase())) {
      urls.push(`https://www.instagram.com/${username}/`);
    }
  }
  return unique(urls);
}

function sameHost(baseUrl, candidateUrl) {
  const base = new URL(normalizeUrl(baseUrl)).host.replace(/^www\./, "");
  const candidate = new URL(candidateUrl).host.replace(/^www\./, "");
  return base === candidate;
}

function normalizeUrl(url) {
  if (!url) {
    return "";
  }
  if (url.startsWith("//")) {
    return `https:${url}`;
  }
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return `https://${url}`;
  }
  return url;
}

function decodeHtml(text) {
  return String(text || "")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", "\"")
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function unique(values) {
  const seen = new Set();
  const result = [];
  for (const value of values) {
    const normalized = String(value || "").trim();
    const key = normalized.toLowerCase();
    if (normalized && !seen.has(key)) {
      seen.add(key);
      result.push(normalized);
    }
  }
  return result;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
