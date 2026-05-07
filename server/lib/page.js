'use strict';

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderDashboard(overview, commits) {
  const rows = commits.map((item) => `
    <tr>
      <td>${escapeHtml(item.created_at || '')}</td>
      <td>${escapeHtml(item.author || '')}</td>
      <td>${escapeHtml(item.project_name || '')}</td>
      <td>${escapeHtml(item.branch || '')}</td>
      <td>${escapeHtml(item.commit_msg || '')}</td>
      <td>${Number(item.ai_added || 0)}</td>
      <td>${Number(item.ai_deleted || 0)}</td>
      <td>${Number(item.human_added || 0)}</td>
      <td>${Number(item.human_deleted || 0)}</td>
      <td>${Number(item.unknown_added || 0)}</td>
      <td>${Number(item.unknown_deleted || 0)}</td>
      <td>${Number(item.ai_percent || 0).toFixed(2)}%</td>
    </tr>
  `).join('\n');

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>CodeCalc Dashboard</title>
  <style>
    :root {
      --bg: #f5efe2;
      --panel: rgba(255,255,255,0.78);
      --text: #1d1a16;
      --muted: #6f655b;
      --line: rgba(29,26,22,0.12);
      --accent: #b5542f;
      --accent-2: #22577a;
      --shadow: 0 18px 60px rgba(82, 56, 34, 0.16);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: var(--text);
      font-family: "Avenir Next", "PingFang SC", "Helvetica Neue", sans-serif;
      background:
        radial-gradient(circle at top left, rgba(181, 84, 47, 0.22), transparent 36%),
        radial-gradient(circle at top right, rgba(34, 87, 122, 0.18), transparent 30%),
        linear-gradient(180deg, #fbf6ed 0%, var(--bg) 100%);
    }
    .page {
      max-width: 1280px;
      margin: 0 auto;
      padding: 40px 20px 80px;
    }
    .hero {
      display: grid;
      gap: 18px;
      margin-bottom: 28px;
    }
    .hero h1 {
      margin: 0;
      font-size: 48px;
      line-height: 1;
      letter-spacing: -0.04em;
    }
    .hero p {
      margin: 0;
      max-width: 780px;
      color: var(--muted);
      font-size: 16px;
      line-height: 1.7;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 14px;
      margin-bottom: 28px;
    }
    .card {
      background: var(--panel);
      backdrop-filter: blur(10px);
      border: 1px solid rgba(255,255,255,0.55);
      border-radius: 18px;
      padding: 18px;
      box-shadow: var(--shadow);
    }
    .card .label {
      color: var(--muted);
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    .card .value {
      font-size: 34px;
      margin-top: 8px;
      font-weight: 700;
    }
    .table-wrap {
      overflow: auto;
      border-radius: 22px;
      background: var(--panel);
      box-shadow: var(--shadow);
      border: 1px solid rgba(255,255,255,0.55);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      min-width: 1100px;
    }
    th, td {
      padding: 14px 16px;
      border-bottom: 1px solid var(--line);
      text-align: left;
      vertical-align: top;
      font-size: 14px;
    }
    th {
      color: var(--muted);
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      background: rgba(255,255,255,0.36);
    }
    tr:hover td {
      background: rgba(255,255,255,0.4);
    }
    @media (max-width: 720px) {
      .hero h1 { font-size: 34px; }
      .page { padding-top: 26px; }
    }
  </style>
</head>
<body>
  <div class="page">
    <section class="hero">
      <h1>CodeCalc</h1>
      <p>这个页面展示基于 patch 事件结算的 AI / Human / Unknown 代码归属统计。它不是靠风格猜测，而是靠提交前记录的编辑事件与 staged patch 对齐。</p>
    </section>

    <section class="stats">
      <article class="card"><div class="label">Commits</div><div class="value">${Number(overview.commit_count || 0)}</div></article>
      <article class="card"><div class="label">AI Added</div><div class="value">${Number(overview.ai_added || 0)}</div></article>
      <article class="card"><div class="label">Human Added</div><div class="value">${Number(overview.human_added || 0)}</div></article>
      <article class="card"><div class="label">Unknown Added</div><div class="value">${Number(overview.unknown_added || 0)}</div></article>
      <article class="card"><div class="label">AI Percent</div><div class="value">${Number(overview.avg_ai_percent || 0).toFixed(2)}%</div></article>
    </section>

    <section class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Time</th>
            <th>Author</th>
            <th>Project</th>
            <th>Branch</th>
            <th>Message</th>
            <th>AI+</th>
            <th>AI-</th>
            <th>Human+</th>
            <th>Human-</th>
            <th>Unknown+</th>
            <th>Unknown-</th>
            <th>AI%</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </section>
  </div>
</body>
</html>`;
}

module.exports = {
  renderDashboard
};
