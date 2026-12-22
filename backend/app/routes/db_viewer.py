import json
from datetime import datetime
from typing import Any, Dict, List
from fastapi import APIRouter, HTTPException
from fastapi.responses import HTMLResponse, JSONResponse
from app.database import db_manager

router = APIRouter(tags=["Database Explorer"])

def json_serial(obj):
    """JSON serializer for objects not serializable by default json code"""
    if isinstance(obj, datetime):
        return obj.isoformat()
    return str(obj)

@router.get("/api/database/overview")
async def get_database_overview():
    """Returns overview of all collections and document counts in the database."""
    overview = {}
    is_mock = getattr(db_manager, "is_mock", True)
    
    known_collections = [
        "users", "doctors", "hospitals", "appointments",
        "surgery_care", "chat_sessions", "messages",
        "medical_reports", "notifications", "symptoms"
    ]
    
    for col_name in known_collections:
        col = db_manager.get_collection(col_name)
        if is_mock:
            docs = list(getattr(col, "documents", {}).values())
            overview[col_name] = {
                "count": len(docs),
                "sample": docs[:3] if docs else []
            }
        else:
            try:
                count = await col.count_documents({})
                cursor = col.find({}).limit(3)
                sample = await cursor.to_list(length=3)
                overview[col_name] = {
                    "count": count,
                    "sample": sample
                }
            except Exception as e:
                overview[col_name] = {"count": 0, "sample": [], "error": str(e)}
                
    payload = {
        "database_type": "In-Memory Mock Store (Rapid Prototype)" if is_mock else "MongoDB Atlas / Database",
        "is_mock": is_mock,
        "total_collections": len(overview),
        "collections": overview
    }
    clean_payload = json.loads(json.dumps(payload, default=json_serial))
    return JSONResponse(content=clean_payload)

@router.get("/api/database/collection/{col_name}")
async def get_collection_documents(col_name: str, limit: int = 100):
    """Returns all documents from a specific collection."""
    is_mock = getattr(db_manager, "is_mock", True)
    col = db_manager.get_collection(col_name)
    
    if is_mock:
        docs = list(getattr(col, "documents", {}).values())
    else:
        try:
            cursor = col.find({}).limit(limit)
            docs = await cursor.to_list(length=limit)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Database error: {e}")
            
    # Serialize datetimes and ObjectIds
    clean_docs = json.loads(json.dumps(docs, default=json_serial))
    return {
        "collection": col_name,
        "count": len(clean_docs),
        "documents": clean_docs
    }

@router.get("/db-viewer", response_class=HTMLResponse)
async def html_database_viewer():
    """Interactive visual Web Dashboard to browse and inspect the database."""
    html_content = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>HealthSync — Database Explorer</title>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', sans-serif;
      background: #0b1329;
      color: #e2e8f0;
      display: flex;
      height: 100vh;
      overflow: hidden;
    }
    #sidebar {
      width: 300px;
      background: #0f172a;
      border-right: 1px solid #1e293b;
      display: flex;
      flex-direction: column;
    }
    .brand {
      padding: 20px 24px;
      border-bottom: 1px solid #1e293b;
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-icon {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: linear-gradient(135deg, #0d9488, #0284c7);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
      color: white;
      font-size: 18px;
    }
    .brand-title {
      font-size: 16px;
      font-weight: 700;
      color: #f8fafc;
    }
    .brand-sub {
      font-size: 11px;
      color: #0d9488;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .status-badge {
      margin: 16px 20px;
      padding: 10px 14px;
      background: rgba(13, 148, 136, 0.12);
      border: 1px solid rgba(13, 148, 136, 0.3);
      border-radius: 8px;
      font-size: 12px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 8px #10b981;
    }
    .col-list-title {
      padding: 8px 24px;
      font-size: 11px;
      color: #64748b;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .col-list {
      flex: 1;
      overflow-y: auto;
      padding: 0 12px;
    }
    .col-item {
      padding: 12px 14px;
      border-radius: 8px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 4px;
      transition: all 0.15s ease;
      color: #94a3b8;
      font-weight: 500;
      font-size: 13.5px;
    }
    .col-item:hover {
      background: #1e293b;
      color: #f8fafc;
    }
    .col-item.active {
      background: #1e293b;
      color: #38bdf8;
      border-left: 3px solid #38bdf8;
      font-weight: 600;
    }
    .col-badge {
      background: #0f172a;
      padding: 2px 8px;
      border-radius: 12px;
      font-size: 11px;
      border: 1px solid #334155;
      color: #cbd5e1;
    }
    #main {
      flex: 1;
      display: flex;
      flex-direction: column;
      background: #0b1329;
      overflow: hidden;
    }
    .topbar {
      padding: 18px 28px;
      border-bottom: 1px solid #1e293b;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: #0f172a;
    }
    .current-col-name {
      font-size: 20px;
      font-weight: 700;
      color: #f8fafc;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .search-input {
      padding: 8px 14px;
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 6px;
      color: white;
      font-size: 13px;
      width: 260px;
      outline: none;
    }
    .search-input:focus {
      border-color: #38bdf8;
    }
    .refresh-btn {
      padding: 8px 16px;
      background: #0d9488;
      color: white;
      border: none;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .refresh-btn:hover { background: #0f766e; }
    #content-area {
      flex: 1;
      padding: 24px 28px;
      overflow-y: auto;
    }
    .doc-card {
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 10px;
      margin-bottom: 16px;
      overflow: hidden;
      transition: border-color 0.15s ease;
    }
    .doc-card:hover {
      border-color: #334155;
    }
    .doc-header {
      padding: 12px 18px;
      background: rgba(30, 41, 59, 0.4);
      border-bottom: 1px solid #1e293b;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      font-family: 'JetBrains Mono', monospace;
      color: #38bdf8;
    }
    .doc-body {
      padding: 16px 18px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 12.5px;
      line-height: 1.6;
      color: #cbd5e1;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 380px;
      overflow-y: auto;
    }
    .empty-msg {
      text-align: center;
      padding: 60px 20px;
      color: #64748b;
      font-size: 15px;
    }
    .json-key { color: #f472b6; }
    .json-string { color: #a5f3fc; }
    .json-number { color: #facc15; }
    .json-bool { color: #4ade80; }
  </style>
</head>
<body>
  <div id="sidebar">
    <div class="brand">
      <div class="brand-icon">HS</div>
      <div>
        <div class="brand-title">HealthSync</div>
        <div class="brand-sub">Database Explorer</div>
      </div>
    </div>
    
    <div class="status-badge">
      <div class="status-dot"></div>
      <div id="db-type-label">Connecting to Database...</div>
    </div>

    <div class="col-list-title">Collections</div>
    <div class="col-list" id="collection-list">
      <!-- Collection items loaded via JS -->
    </div>
  </div>

  <div id="main">
    <div class="topbar">
      <div class="current-col-name" id="selected-title">
        <span>Select a collection</span>
      </div>
      <div style="display: flex; gap: 12px; align-items: center;">
        <input type="text" class="search-input" id="search-box" placeholder="Filter documents..." oninput="filterDocs()">
        <button class="refresh-btn" onclick="loadOverview(currentCol)">
          <span>↻ Refresh</span>
        </button>
      </div>
    </div>

    <div id="content-area">
      <div class="empty-msg">Select a collection on the left to view database records.</div>
    </div>
  </div>

  <script>
    let overviewData = {};
    let currentCol = null;
    let allCurrentDocs = [];

    async function loadOverview(selectCol = null) {
      try {
        const res = await fetch('/api/database/overview');
        const data = await res.json();
        overviewData = data.collections;
        
        document.getElementById('db-type-label').innerText = data.database_type;
        
        const listEl = document.getElementById('collection-list');
        listEl.innerHTML = '';
        
        const keys = Object.keys(overviewData);
        keys.forEach((colKey, idx) => {
          const colInfo = overviewData[colKey];
          const div = document.createElement('div');
          div.className = 'col-item' + (currentCol === colKey ? ' active' : '');
          div.innerHTML = `<span>📂 ${colKey}</span><span class="col-badge">${colInfo.count}</span>`;
          div.onclick = () => selectCollection(colKey);
          listEl.appendChild(div);
        });

        if (selectCol && keys.includes(selectCol)) {
          selectCollection(selectCol);
        } else if (!currentCol && keys.length > 0) {
          selectCollection('users');
        }
      } catch (err) {
        console.error(err);
      }
    }

    async function selectCollection(colName) {
      currentCol = colName;
      document.querySelectorAll('.col-item').forEach(el => el.classList.remove('active'));
      document.querySelectorAll('.col-item').forEach(el => {
        if (el.innerText.includes(colName)) el.classList.add('active');
      });

      document.getElementById('selected-title').innerHTML = `<span>📂 ${colName}</span> <span style="font-size: 13px; color: #94a3b8; font-weight: normal;">(${overviewData[colName]?.count || 0} documents)</span>`;

      try {
        const res = await fetch(`/api/database/collection/${colName}`);
        const data = await res.json();
        allCurrentDocs = data.documents || [];
        renderDocs(allCurrentDocs);
      } catch (err) {
        document.getElementById('content-area').innerHTML = `<div class="empty-msg">Error loading collection: ${err}</div>`;
      }
    }

    function renderDocs(docs) {
      const container = document.getElementById('content-area');
      if (!docs || docs.length === 0) {
        container.innerHTML = `<div class="empty-msg">No documents found in <strong>${currentCol}</strong>.</div>`;
        return;
      }

      container.innerHTML = docs.map((doc, idx) => {
        const docId = doc._id || `record-${idx+1}`;
        const jsonStr = syntaxHighlight(JSON.stringify(doc, null, 2));
        return `
          <div class="doc-card">
            <div class="doc-header">
              <span>Document #${idx+1} &nbsp;·&nbsp; ID: ${docId}</span>
              <span style="color: #64748b;">${doc.role || doc.specialty || doc.status || ''}</span>
            </div>
            <div class="doc-body">${jsonStr}</div>
          </div>
        `;
      }).join('');
    }

    function filterDocs() {
      const q = document.getElementById('search-box').value.toLowerCase();
      if (!q) {
        renderDocs(allCurrentDocs);
        return;
      }
      const filtered = allCurrentDocs.filter(d => JSON.stringify(d).toLowerCase().includes(q));
      renderDocs(filtered);
    }

    function syntaxHighlight(json) {
      return json.replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g, function (match) {
        let cls = 'json-number';
        if (/^"/.test(match)) {
          if (/:$/.test(match)) {
            cls = 'json-key';
          } else {
            cls = 'json-string';
          }
        } else if (/true|false/.test(match)) {
          cls = 'json-bool';
        }
        return '<span class="' + cls + '">' + match + '</span>';
      });
    }

    loadOverview();
  </script>
</body>
</html>"""
    return HTMLResponse(content=html_content)
