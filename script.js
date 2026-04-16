import { initializeApp } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-app.js";
import { getFirestore, collection, getDocs, query, orderBy, where } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js";
import firebaseConfig from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let activeTabId = null;

async function initPortal() {
  await loadSidebarTabs();
}

/**
 * Loads tabs. We use client-side filtering to avoid "Missing Index" errors.
 */
async function loadSidebarTabs() {
  const menuList = document.getElementById("dynamic-sidebar-menu");
  try {
    // Basic query to avoid composite index requirements
    const q = query(collection(db, "menu_tabs"), orderBy("order", "asc"));
    const snapshot = await getDocs(q);
    
    menuList.innerHTML = "";
    snapshot.forEach((doc) => {
      const tab = doc.data();
      
      // Skip inactive tabs
      if (tab.active === false) return;

      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.className = "tab-button";
      btn.textContent = tab.name;
      btn.onclick = (e) => switchTab(tab.id, btn);
      
      li.appendChild(btn);
      menuList.appendChild(li);

      if (!activeTabId) {
        activeTabId = tab.id;
        btn.classList.add("active");
        loadTabContent(tab.id);
      }
    });
  } catch (err) {
    console.error(err);
    menuList.innerHTML = `<p style="color:#ef4444; font-size:0.8em; padding:10px;">${err.message}</p>`;
  }
}

function switchTab(tabId, buttonRef) {
  if (activeTabId === tabId) return;
  activeTabId = tabId;
  document.querySelectorAll(".tab-button").forEach(b => b.classList.remove("active"));
  buttonRef.classList.add("active");
  loadTabContent(tabId);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function loadTabContent(tabId) {
  const root = document.getElementById("dynamic-content-root");
  root.innerHTML = `<div style="text-align: center; padding: 50px;"><p>Loading...</p></div>`;
  try {
    // Filter client-side to avoid index error
    const q = query(collection(db, "policy_content"), orderBy("order", "asc"));
    const snapshot = await getDocs(q);
    
    root.innerHTML = "";
    let found = false;

    snapshot.forEach((doc) => {
      const section = doc.data();
      if (section.tab_id === tabId) {
        found = true;
        renderSection(root, section);
      }
    });

    if (!found) {
       root.innerHTML = `<div style="text-align: center; padding: 100px 0;"><p style="color:#888;">No content found for this section.</p></div>`;
    }
  } catch (err) {
    root.innerHTML = `<p style="color:red;">Error: ${err.message}</p>`;
  }
}

function renderSection(parent, section) {
  const div = document.createElement("div");
  div.className = "dynamic-section";
  div.style.marginBottom = "3.5rem";

  if (section.title) {
    const title = document.createElement("h1");
    title.textContent = section.title;
    title.className = "content-title";
    div.appendChild(title);
  }

  switch (section.type) {
    case "table": renderTable(div, section.data); break;
    case "text": renderTextBlocks(div, section.items); break;
    case "grid": renderHolidayGrid(div, section.data); break;
    case "contact_list": renderContactList(div, section.data); break;
    default: div.innerHTML += `<p>${section.content || ''}</p>`;
  }
  parent.appendChild(div);
}

function renderTable(parent, data) {
  if (!data) return;
  const wrap = document.createElement("div");
  wrap.className = "summary-table-container";
  wrap.innerHTML = `
    <table class="summary-table">
      <thead><tr><th>Category</th><th>Details</th><th>Notes</th></tr></thead>
      <tbody>${data.map(r => `<tr><td class="type-cell">${r.type}</td><td class="days-cell">${r.allocation}</td><td>${r.notes}</td></tr>`).join("")}</tbody>
    </table>`;
  parent.appendChild(wrap);
}

function renderTextBlocks(parent, items) {
  if (!items) return;
  items.forEach(item => {
    const article = document.createElement("article");
    article.className = "policy-article";
    const badge = item.badge ? `<span class="badge badge-${item.badge.toLowerCase()}">${item.badge}</span>` : "";
    article.innerHTML = `
      <h3>${item.heading || ""} ${badge}</h3>
      ${item.points ? `<ul>${item.points.map(p => `<li>${p}</li>`).join("")}</ul>` : ""}
      ${item.description ? `<div class="compliance-box">${item.description}</div>` : ""}
    `;
    parent.appendChild(article);
  });
}

function renderHolidayGrid(parent, data) {
  const grid = document.createElement("div");
  grid.className = "holiday-grid";
  data.forEach(h => {
    const type = h.type?.toLowerCase() || "mandatory";
    grid.innerHTML += `
      <div class="holiday-card ${type}">
        <span class="holiday-type-badge type-${type}">${h.type}</span>
        <div class="holiday-date">${h.date}</div>
        <div class="holiday-name">${h.name}</div>
        <div class="holiday-day">${h.day}</div>
      </div>`;
  });
  parent.appendChild(grid);
}

function renderContactList(parent, data) {
  const card = document.createElement("div");
  card.className = "procedure-section";
  card.innerHTML = data.map(c => `
    <div style="margin-bottom:1.5rem;">
      <h4 style="margin:0; color:#e4473c;">${c.role}</h4>
      <p style="margin:5px 0;"><strong>${c.name}</strong> • ${c.phone} • <a href="mailto:${c.email}">${c.email}</a></p>
    </div>`).join("");
  parent.appendChild(card);
}

document.addEventListener("DOMContentLoaded", initPortal);
