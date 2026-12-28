const app = document.getElementById('app');

let state = {
  authed: false,
  env: {},
  warnings: [],
  items: [],
  events: [],
  tab: 'prayletters',
  pdfFile: null,
  busy: false,
  activity: '等待操作。',
  editingEventIndex: -1,
};

const MAX_PDF_BYTES = 3 * 1024 * 1024;
const SITE_URL = 'https://galilee.org.tw';

function isLocalHost() {
  return location.hostname === 'localhost' || location.hostname === '127.0.0.1';
}

function nowTime() {
  return new Date().toLocaleTimeString('zh-TW', { hour12: false });
}

// 平台層的錯誤（檔案太大、逾時等）回的不是 JSON，要另外處理，否則只會看到「not valid JSON」
function httpError(res) {
  if (res.status === 413) return new Error('檔案太大，超過雲端後台上限。請先把 PDF 壓縮到 3MB 以內，或改用本機後台。');
  if (res.status === 429) return new Error('操作太過頻繁，請稍後再試。');
  return new Error(`請求失敗（HTTP ${res.status}）`);
}

const api = async (url, options = {}) => {
  const res = await fetch(url, {
    ...options,
    headers: { 'content-type': 'application/json', ...(options.headers || {}) },
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }
  if (!res.ok) throw data.error ? new Error(data.error) : httpError(res);
  return data;
};

function plusMonth(slug) {
  const match = String(slug || '').match(/^(\d{4})-(\d{2})$/);
  const now = new Date();
  let y = match ? Number(match[1]) : now.getFullYear();
  let m = match ? Number(match[2]) + 1 : now.getMonth() + 1;
  if (m > 12) { y += 1; m = 1; }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function titleFromSlug(slug) {
  const match = String(slug || '').match(/^(\d{4})-(\d{2})$/);
  return match ? `${match[1]}年${match[2]}月禱告信` : '';
}

function isAutoTitle(value) {
  return !value || /^\d{4}年\d{2}月禱告信$/.test(value.trim());
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',').pop());
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function pdfHref(pdfPath) {
  const value = String(pdfPath || '');
  if (!isLocalHost() && value.startsWith('/')) return `${SITE_URL}${value}`;
  return value;
}

function pageHref(slug) {
  return `${SITE_URL}/prayletter/${encodeURIComponent(slug)}/`;
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function setActivity(label, detail) {
  state.activity = `[${nowTime()}] ${label}：${detail}`;
  const el = document.getElementById('activity');
  if (el) el.innerHTML = `<b>狀態</b> ${escapeHtml(state.activity)}`;
}

function renderLogin() {
  app.innerHTML = `
    <main class="login-shell">
      <section class="login-card">
        <div class="brand">
          <div class="brand-mark">加</div>
          <div><strong>加利利傳道會</strong><span>GALILEE CLOUD ADMIN</span></div>
        </div>
        <h1 style="font-size:26px;margin:28px 0 6px">雲端後台登入</h1>
        <p class="sub">登入後可管理每月禱告信與報名活動，系統會自動發布到 GitHub。</p>
        <form id="loginForm" style="margin-top:22px">
          <div class="field">
            <label for="password">管理密碼</label>
            <input class="control" id="password" type="password" autocomplete="current-password" autofocus />
          </div>
          <button class="primary" type="submit">登入</button>
          <div class="notice" id="loginMsg"></div>
        </form>
      </section>
    </main>`;
  document.getElementById('loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const msg = document.getElementById('loginMsg');
    msg.className = 'notice show info';
    msg.textContent = '登入中...';
    try {
      await api('/api/login', { method: 'POST', body: JSON.stringify({ password: document.getElementById('password').value }) });
      state.activity = `[${nowTime()}] 已登入雲端後台。`;
      await boot();
    } catch (error) {
      msg.className = 'notice show err';
      msg.textContent = error.message;
    }
  });
}

function envRows() {
  return Object.entries(state.env).map(([key, value]) => (
    `<span><em>${key}</em><b class="${value ? 'ok' : 'bad'}">${value ? '已設定' : '未設定'}</b></span>`
  )).join('');
}

function warningRows() {
  return state.warnings.includes('weak_session_secret')
    ? '<p class="env-warn">ADMIN_SESSION_SECRET 偏短，建議換成 32 字元以上的隨機字串。</p>'
    : '';
}

function renderSidebar() {
  return `
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark">加</div>
        <div><strong>雲端後台</strong><span>GALILEE ADMIN</span></div>
      </div>
      <nav class="nav">
        <button class="${state.tab === 'prayletters' ? 'active' : ''}" data-tab="prayletters" type="button">禱告信發布</button>
        <button class="${state.tab === 'events' ? 'active' : ''}" data-tab="events" type="button">報名活動（${state.events.length}）</button>
        <a class="nav-link" href="https://app.pagescms.org" target="_blank" rel="noopener">照片管理（Pages CMS）↗</a>
      </nav>
      <div class="sidebar-foot">
        <div class="env-list">${envRows()}</div>
        ${warningRows()}
        <button class="ghost" id="logoutBtn">登出</button>
      </div>
    </aside>`;
}

function renderPraylettersMain() {
  const latest = state.items[0];
  const nextSlug = plusMonth(latest?.slug);
  return `
    <header class="topbar">
      <div>
        <h1>禱告信發布中心</h1>
        <p class="sub">新增或修改禱告信後會自動寫入 GitHub，正式網站約 1～2 分鐘後重建。</p>
      </div>
      <button class="ghost" id="refreshBtn">重新整理</button>
    </header>
    <section class="dashboard">
      <form class="panel" id="publishForm">
        <div class="panel-head">
          <div><h2 id="formHeading">新增本月禱告信</h2><p class="sub" id="formSub">系統已依最新資料建議下一個月份；按右側「沿用」可只改標題或代禱摘要。</p></div>
          <span class="chip">建議 ${nextSlug}</span>
        </div>
        <div class="field">
          <label for="slug">月份代碼</label>
          <input class="control" id="slug" value="${nextSlug}" pattern="\\d{4}-(0[1-9]|1[0-2])" />
          <small>格式固定為 YYYY-MM，例如 2026-12。</small>
        </div>
        <div class="field">
          <label for="title">標題</label>
          <input class="control" id="title" value="${titleFromSlug(nextSlug)}" />
        </div>
        <div class="field">
          <label for="summary">代禱重點摘要（選填）</label>
          <textarea class="control" id="summary" rows="2" maxlength="200" placeholder="選填 1–2 句本月代禱重點，轉傳 LINE 時會顯示於預覽卡片。"></textarea>
        </div>
        <div class="field">
          <label for="pagePreview">發布後的網頁</label>
          <input class="control" id="pagePreview" readonly />
        </div>
        <div class="field">
          <label for="pathPreview">PDF 路徑</label>
          <input class="control" id="pathPreview" readonly />
        </div>
        <div class="field">
          <label for="pdf" id="pdfLabel">PDF 檔案（可點擊或拖曳至此）</label>
          <div class="drop" id="drop">
            <input id="pdf" type="file" accept="application/pdf,.pdf" />
            <p id="fileName">點擊選擇或拖曳每月禱告信 PDF（上限 3MB）</p>
          </div>
          <small id="pdfHint">新增月份必須上傳 PDF；更新既有月份時可留空，只改標題或摘要。</small>
        </div>
        <div class="notice" id="formMsg"></div>
        <button class="primary" id="publishBtn" type="submit">發布到正式網站</button>
      </form>
      <section class="panel">
        <div class="panel-head">
          <div><h2>最新禱告信</h2><p class="sub" id="listCount">共 ${state.items.length} 篇，最新月份在最上方。</p></div>
          <div class="tools"><input class="control search" id="search" placeholder="搜尋月份、標題或摘要" /></div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>月份</th><th>標題</th><th>日期</th><th>檢視</th><th>操作</th></tr>
            </thead>
            <tbody id="rows"></tbody>
          </table>
        </div>
        <div class="activity" id="activity"><b>狀態</b> ${escapeHtml(state.activity)}</div>
      </section>
    </section>`;
}

function renderEventsMain() {
  return `
    <header class="topbar">
      <div>
        <h1>報名活動管理</h1>
        <p class="sub">管理官網「報名區」（<code>/join/</code>）的開放報名項目，儲存後自動同步到 GitHub。</p>
      </div>
      <div class="tools">
        <a class="ghost link-btn" href="${SITE_URL}/join/" target="_blank" rel="noopener">查看官網報名區 ↗</a>
        <button class="ghost" id="refreshBtn">重新整理</button>
      </div>
    </header>
    <section class="dashboard">
      <form class="panel" id="eventForm">
        <div class="panel-head">
          <div><h2 id="evFormTitle">${state.editingEventIndex >= 0 ? '編輯報名活動' : '新增報名活動'}</h2><p class="sub">新增或修改後，記得按「儲存活動清單到正式網站」。</p></div>
        </div>
        <div class="field">
          <label for="evTitle">活動名稱（必填）</label>
          <input class="control" id="evTitle" maxlength="120" placeholder="例如：2027 軍人退修會" />
        </div>
        <div class="field">
          <label for="evDate">日期與時間</label>
          <input class="control" id="evDate" maxlength="80" placeholder="例如：2027/03/15（六）09:30–16:00" />
        </div>
        <div class="field">
          <label for="evLocation">地點</label>
          <input class="control" id="evLocation" maxlength="120" placeholder="例如：新北市新店區北新路一段89號" />
        </div>
        <div class="field">
          <label for="evDesc">活動簡介</label>
          <textarea class="control" id="evDesc" rows="3" maxlength="500" placeholder="簡短說明活動對象與內容。"></textarea>
        </div>
        <div class="field">
          <label for="evUrl">報名網址（Google 表單等）</label>
          <input class="control" id="evUrl" type="url" maxlength="500" placeholder="https://forms.gle/..." />
        </div>
        <div class="notice" id="eventMsg"></div>
        <div class="btn-row">
          <button class="primary" id="eventAddBtn" type="submit">${state.editingEventIndex >= 0 ? '套用修改到清單' : '加入活動清單'}</button>
          ${state.editingEventIndex >= 0 ? '<button class="ghost" id="eventCancelBtn" type="button">取消編輯</button>' : ''}
        </div>
      </form>
      <section class="panel">
        <div class="panel-head">
          <div><h2>目前報名活動</h2><p class="sub">共 ${state.events.length} 筆活動；無活動時官網會顯示「目前尚無開放報名項目」。</p></div>
          <button class="primary compact" id="saveEventsBtn" type="button">儲存活動清單到正式網站</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>活動名稱</th><th>日期／地點</th><th>報名連結</th><th>操作</th></tr>
            </thead>
            <tbody id="eventRows"></tbody>
          </table>
        </div>
        <div class="activity" id="activity"><b>狀態</b> ${escapeHtml(state.activity)}</div>
      </section>
    </section>`;
}

function renderApp() {
  app.innerHTML = `
    <div class="app-shell">
      ${renderSidebar()}
      <main class="main">
        ${state.tab === 'events' ? renderEventsMain() : renderPraylettersMain()}
      </main>
    </div>`;
  bindCommon();
  if (state.tab === 'events') bindEventsApp();
  else {
    bindPraylettersApp();
    renderRows('');
    updatePathPreview();
  }
}

function bindCommon() {
  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await api('/api/logout', { method: 'POST' });
    await boot();
  });
  document.getElementById('refreshBtn').addEventListener('click', async () => {
    await loadAll();
    setActivity('重新整理', `已同步 ${state.items.length} 篇禱告信與 ${state.events.length} 筆報名活動。`);
  });
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tab = btn.dataset.tab;
      state.editingEventIndex = -1;
      renderApp();
    });
  });
}

function renderRows(query) {
  const q = query.trim().toLowerCase();
  const matched = state.items.filter((item) => `${item.slug} ${item.title} ${item.summary || ''} ${item.pdf}`.toLowerCase().includes(q));
  const countEl = document.getElementById('listCount');
  if (countEl) {
    countEl.textContent = q
      ? `符合 ${matched.length} 篇／共 ${state.items.length} 篇`
      : `共 ${state.items.length} 篇，最新月份在最上方。`;
  }
  const rows = matched
    .map((item) => `
      <tr>
        <td><strong>${escapeHtml(item.slug)}</strong></td>
        <td>
          <div>${escapeHtml(item.title)}</div>
          ${item.summary ? `<small class="row-summary">${escapeHtml(item.summary)}</small>` : ''}
        </td>
        <td>${escapeHtml(String(item.date).slice(0, 10))}</td>
        <td class="cell-links">
          <a class="link" href="${escapeHtml(pageHref(item.slug))}" target="_blank" rel="noopener">開啟網頁</a>
          <a class="link muted-link" href="${escapeHtml(pdfHref(item.pdf))}" target="_blank" rel="noopener">開啟 PDF</a>
        </td>
        <td class="cell-actions">
          <button class="ghost useItem" data-slug="${escapeHtml(item.slug)}" type="button">沿用</button>
          <button class="ghost danger-btn deleteItem" data-slug="${escapeHtml(item.slug)}" type="button">刪除</button>
        </td>
      </tr>`).join('');
  document.getElementById('rows').innerHTML = rows || '<tr><td colspan="5">找不到資料。</td></tr>';

  document.querySelectorAll('.useItem').forEach((button) => button.addEventListener('click', () => {
    const item = state.items.find((x) => x.slug === button.dataset.slug);
    if (!item) return;
    state.pdfFile = null;
    const pdfInput = document.getElementById('pdf');
    if (pdfInput) pdfInput.value = '';
    updateFileUi();
    document.getElementById('slug').value = item.slug;
    const titleInput = document.getElementById('title');
    titleInput.value = item.title;
    titleInput.dataset.touched = isAutoTitle(item.title) ? '' : '1';
    document.getElementById('summary').value = item.summary || '';
    updatePathPreview();
    showForm('info', `已帶入 ${item.slug}（${item.title}）。可直接修改標題或代禱摘要後送出，不用重傳 PDF；若要更換 PDF 再上傳即可。`);
    document.getElementById('publishForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));

  document.querySelectorAll('.deleteItem').forEach((button) => button.addEventListener('click', () => {
    const item = state.items.find((x) => x.slug === button.dataset.slug);
    if (item) removePrayletter(item);
  }));
}

function showForm(type, text, html = null) {
  const msg = document.getElementById('formMsg');
  if (!msg) return;
  msg.className = `notice show ${type}`;
  if (html !== null) msg.innerHTML = html;
  else msg.textContent = text;
}

function clearFormMsg() {
  const msg = document.getElementById('formMsg');
  if (!msg) return;
  msg.className = 'notice';
  msg.textContent = '';
}

function updateFileUi() {
  const drop = document.getElementById('drop');
  const fileName = document.getElementById('fileName');
  if (!drop || !fileName) return;
  drop.classList.toggle('has-file', Boolean(state.pdfFile));
  fileName.textContent = state.pdfFile
    ? `${state.pdfFile.name} (${Math.round(state.pdfFile.size / 1024)} KB)${state.pdfFile.size > MAX_PDF_BYTES ? ' — 超過 3MB 上限' : ''}`
    : '點擊選擇或拖曳每月禱告信 PDF（上限 3MB）';
}

function selectPdfFile(file) {
  if (!file) {
    state.pdfFile = null;
    updateFileUi();
    updatePathPreview();
    return;
  }
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    showForm('err', '請選擇副檔名為 .pdf 的檔案。');
    return;
  }
  state.pdfFile = file;
  updateFileUi();
  updatePathPreview();
  if (file.size > MAX_PDF_BYTES) {
    showForm('err', `PDF 太大（${(file.size / 1024 / 1024).toFixed(1)} MB），雲端後台上限為 3MB。請先壓縮後再上傳，或改用本機後台。`);
  }
}

function updatePathPreview() {
  const slugEl = document.getElementById('slug');
  const titleEl = document.getElementById('title');
  const pathEl = document.getElementById('pathPreview');
  const pageEl = document.getElementById('pagePreview');
  const btnEl = document.getElementById('publishBtn');
  const headingEl = document.getElementById('formHeading');
  if (!slugEl || !titleEl) return;

  const slug = slugEl.value.trim();
  const [year, month] = slug.split('-');
  const valid = /^\d{4}$/.test(year) && /^(0[1-9]|1[0-2])$/.test(month);
  const exists = state.items.find((item) => item.slug === slug);

  pathEl.value = valid
    ? (exists && !state.pdfFile ? exists.pdf : `/prayletters/${year}/${year}${month}.pdf`)
    : '';
  pageEl.value = valid ? pageHref(slug) : '';

  if (valid && (!titleEl.dataset.touched || isAutoTitle(titleEl.value))) {
    titleEl.value = titleFromSlug(slug);
    titleEl.dataset.touched = '';
  }

  if (headingEl) headingEl.textContent = exists ? `更新 ${slug} 禱告信` : '新增本月禱告信';
  if (btnEl) {
    btnEl.textContent = exists
      ? (state.pdfFile ? '更新禱告信並覆蓋 PDF' : '更新標題／摘要（保留原 PDF）')
      : '發布到正式網站';
  }

  if (exists) {
    showForm('info', `${slug} 已存在（${exists.title}）。可不選 PDF 直接更新標題或代禱摘要；若要更換檔案再選 PDF。`);
  } else {
    clearFormMsg();
  }
}

function bindPraylettersApp() {
  document.getElementById('search').addEventListener('input', (event) => renderRows(event.target.value));
  document.getElementById('slug').addEventListener('input', updatePathPreview);
  document.getElementById('title').addEventListener('input', (event) => {
    event.target.dataset.touched = isAutoTitle(event.target.value) ? '' : '1';
  });
  document.getElementById('pdf').addEventListener('change', (event) => {
    selectPdfFile(event.target.files[0] || null);
  });

  const drop = document.getElementById('drop');
  drop.addEventListener('dragover', (event) => {
    event.preventDefault();
    drop.classList.add('is-dragover');
  });
  drop.addEventListener('dragleave', (event) => {
    if (!drop.contains(event.relatedTarget)) drop.classList.remove('is-dragover');
  });
  drop.addEventListener('drop', (event) => {
    event.preventDefault();
    drop.classList.remove('is-dragover');
    const file = event.dataTransfer?.files?.[0];
    if (file) selectPdfFile(file);
  });

  document.getElementById('publishForm').addEventListener('submit', publish);
}

async function publish(event) {
  event.preventDefault();
  if (state.busy) return;
  const slug = document.getElementById('slug').value.trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(slug)) {
    return showForm('err', '月份代碼格式需為 YYYY-MM，例如 2026-12。');
  }
  const existing = state.items.find((item) => item.slug === slug);
  if (!existing && !state.pdfFile) {
    return showForm('err', '新增月份時請先選擇 PDF 檔案。');
  }
  if (state.pdfFile && state.pdfFile.size > MAX_PDF_BYTES) {
    return showForm('err', `PDF 太大（${(state.pdfFile.size / 1024 / 1024).toFixed(1)} MB），雲端後台上限為 3MB。請先壓縮後再上傳，或改用本機後台。`);
  }
  if (existing) {
    const confirmMsg = state.pdfFile
      ? `${slug} 已存在（${existing.title}）。\n確定要用新的 PDF 覆蓋這個月份嗎？`
      : `確定只更新 ${slug}（${existing.title}）的標題與代禱摘要，並保留原本的 PDF 嗎？`;
    if (!window.confirm(confirmMsg)) return;
  }

  state.busy = true;
  document.getElementById('publishBtn').disabled = true;
  showForm('info', state.pdfFile ? '正在上傳並建立 GitHub commit...' : '正在更新資料並建立 GitHub commit...');
  try {
    const payload = {
      slug,
      title: document.getElementById('title').value.trim(),
      summary: document.getElementById('summary').value.trim(),
    };
    if (state.pdfFile) payload.pdfBase64 = await fileToBase64(state.pdfFile);
    const result = await api('/api/publish', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const liveUrl = pageHref(result.entry.slug);
    const modeNote = result.metadataOnly ? '（僅更新標題／摘要，原 PDF 已保留）' : '';
    let successHtml = `已發布 <strong>${escapeHtml(result.entry.title)}</strong>${modeNote}<br>Commit: <code>${escapeHtml(result.commitSha)}</code><br>正式網頁：<a class="link" href="${escapeHtml(liveUrl)}" target="_blank" rel="noopener">${escapeHtml(liveUrl)}</a><br>網站約 1～2 分鐘後更新。`;
    state.pdfFile = null;
    setActivity('發布成功', `${result.entry.slug} ${result.entry.title}${modeNote}`);
    try {
      await loadAll();
    } catch {
      successHtml += '<br>（清單更新失敗，請按「重新整理」；發布本身已成功。）';
    }
    showForm('ok', '', successHtml);
  } catch (error) {
    showForm('err', error.message);
    setActivity('發布失敗', error.message);
  } finally {
    state.busy = false;
    const btn = document.getElementById('publishBtn');
    if (btn) btn.disabled = false;
  }
}

async function removePrayletter(item) {
  if (state.busy) return;
  const ok = window.confirm(`確定要刪除 ${item.slug}（${item.title}）嗎？\n這會同時移除該月份的網頁資料與 PDF 檔案（${item.pdf}）。`);
  if (!ok) return;
  state.busy = true;
  showForm('info', `正在刪除 ${item.slug}（${item.title}）...`);
  try {
    const result = await api('/api/delete', {
      method: 'POST',
      body: JSON.stringify({ slug: item.slug }),
    });
    setActivity('已刪除', `${item.slug}（${item.title}），Commit: ${result.commitSha}`);
    await loadAll();
    showForm('ok', `已刪除 ${item.slug}（${item.title}）。\n網站約 1～2 分鐘後更新。`);
  } catch (error) {
    showForm('err', error.message);
    setActivity('刪除失敗', error.message);
  } finally {
    state.busy = false;
  }
}

function showEventMsg(type, text) {
  const msg = document.getElementById('eventMsg');
  if (!msg) return;
  msg.className = `notice show ${type}`;
  msg.textContent = text;
}

function renderEventRows() {
  const tbody = document.getElementById('eventRows');
  if (!tbody) return;
  if (!state.events.length) {
    tbody.innerHTML = '<tr><td colspan="4">目前尚無開放報名活動。</td></tr>';
    return;
  }
  tbody.innerHTML = state.events.map((ev, idx) => `
    <tr>
      <td>
        <strong>${escapeHtml(ev.title)}</strong>
        ${ev.description ? `<small class="row-summary">${escapeHtml(ev.description)}</small>` : ''}
      </td>
      <td>${escapeHtml([ev.date, ev.location].filter(Boolean).join(' · ') || '—')}</td>
      <td>${ev.url ? `<a class="link" href="${escapeHtml(ev.url)}" target="_blank" rel="noopener">報名連結 ↗</a>` : '—'}</td>
      <td class="cell-actions">
        <button class="ghost editEvent" data-idx="${idx}" type="button">編輯</button>
        <button class="ghost danger-btn removeEvent" data-idx="${idx}" type="button">移除</button>
      </td>
    </tr>`).join('');

  document.querySelectorAll('.editEvent').forEach((btn) => btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.idx);
    const ev = state.events[idx];
    if (!ev) return;
    state.editingEventIndex = idx;
    renderApp();
    document.getElementById('evTitle').value = ev.title || '';
    document.getElementById('evDate').value = ev.date || '';
    document.getElementById('evLocation').value = ev.location || '';
    document.getElementById('evDesc').value = ev.description || '';
    document.getElementById('evUrl').value = ev.url || '';
  }));

  document.querySelectorAll('.removeEvent').forEach((btn) => btn.addEventListener('click', () => {
    const idx = Number(btn.dataset.idx);
    const ev = state.events[idx];
    if (!ev) return;
    if (!window.confirm(`確定要從清單移除「${ev.title}」嗎？（按右上角「儲存活動清單」後才會更新到正式網站）`)) return;
    state.events.splice(idx, 1);
    if (state.editingEventIndex === idx) state.editingEventIndex = -1;
    renderApp();
    showEventMsg('info', `已從暫存清單移除「${ev.title}」，請按「儲存活動清單到正式網站」生效。`);
  }));
}

function bindEventsApp() {
  renderEventRows();
  document.getElementById('eventCancelBtn')?.addEventListener('click', () => {
    state.editingEventIndex = -1;
    renderApp();
  });
  document.getElementById('eventForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const title = document.getElementById('evTitle').value.trim();
    const date = document.getElementById('evDate').value.trim();
    const location = document.getElementById('evLocation').value.trim();
    const description = document.getElementById('evDesc').value.trim();
    const url = document.getElementById('evUrl').value.trim();
    if (!title) return showEventMsg('err', '請填寫活動名稱。');
    if (url && !/^https?:\/\//i.test(url)) return showEventMsg('err', '報名網址需以 https:// 或 http:// 開頭。');
    const item = {
      title,
      ...(date ? { date } : {}),
      ...(location ? { location } : {}),
      ...(description ? { description } : {}),
      ...(url ? { url } : {}),
    };
    if (state.editingEventIndex >= 0) {
      state.events[state.editingEventIndex] = item;
      state.editingEventIndex = -1;
    } else {
      state.events.unshift(item);
    }
    renderApp();
    showEventMsg('info', '已更新暫存清單，請按右上角「儲存活動清單到正式網站」發布。');
  });

  document.getElementById('saveEventsBtn').addEventListener('click', async () => {
    if (state.busy) return;
    state.busy = true;
    const btn = document.getElementById('saveEventsBtn');
    btn.disabled = true;
    showEventMsg('info', '正在儲存報名活動到 GitHub...');
    try {
      const result = await api('/api/events', {
        method: 'POST',
        body: JSON.stringify({ events: state.events }),
      });
      state.events = result.events || state.events;
      setActivity('已儲存報名活動', `共 ${state.events.length} 筆，Commit: ${result.commitSha}`);
      renderApp();
      showEventMsg('ok', `已儲存 ${state.events.length} 筆報名活動！網站約 1～2 分鐘後更新。`);
    } catch (error) {
      showEventMsg('err', error.message);
      setActivity('儲存活動失敗', error.message);
    } finally {
      state.busy = false;
      const b = document.getElementById('saveEventsBtn');
      if (b) b.disabled = false;
    }
  });
}

async function loadAll() {
  const [prayData, evData] = await Promise.all([
    api('/api/prayletters'),
    api('/api/events').catch(() => ({ events: [] })),
  ]);
  state.items = prayData.items || [];
  state.events = evData.events || [];
  renderApp();
}

async function boot() {
  const session = await api('/api/session');
  state.authed = session.authenticated;
  state.env = session.env || {};
  state.warnings = session.warnings || [];
  if (!state.authed) return renderLogin();
  if (!state.env.GITHUB_TOKEN && !isLocalHost()) {
    state.items = [];
    state.events = [];
    renderApp();
    showForm('err', 'GITHUB_TOKEN 未設定：請先到 Vercel Production 新增 GitHub token，才能讀取與發布禱告信。');
    setActivity('待設定', 'GITHUB_TOKEN 未設定。');
    return;
  }
  await loadAll();
  setActivity('已載入', `共 ${state.items.length} 篇禱告信、${state.events.length} 筆報名活動。`);
}

boot().catch((error) => {
  app.innerHTML = `<main class="login-shell"><section class="login-card"><h1>後台載入失敗</h1><p>${escapeHtml(error.message)}</p></section></main>`;
});
