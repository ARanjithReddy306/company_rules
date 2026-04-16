import { initializeApp } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-app.js";
import { getFirestore, collection, getDocs, addDoc, deleteDoc, doc, updateDoc, query, orderBy, setDoc } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-auth.js";
import firebaseConfig from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

let currentTabId = null;
let allPolicyData = []; // Cache for editing

onAuthStateChanged(auth, (user) => {
  if (user) {
    document.getElementById("admin-login-view").style.display = "none";
    document.getElementById("admin-panel").style.display = "block";
    loadSidebar();
  } else {
    document.getElementById("admin-login-view").style.display = "flex";
    document.getElementById("admin-panel").style.display = "none";
  }
});

window.handleLogin = async (e) => {
  e.preventDefault();
  try {
    await signInWithEmailAndPassword(auth, document.getElementById("login-email").value, document.getElementById("login-password").value);
  } catch (err) {
    const errEl = document.getElementById("login-error");
    errEl.textContent = "Login failed: " + err.message;
    errEl.style.display = "block";
  }
};
window.handleLogout = () => signOut(auth);

// --- SIDEBAR & NAV ---
async function loadSidebar() {
    const menuEl = document.getElementById("sidebar-menu");
    const snap = await getDocs(query(collection(db, "menu_tabs"), orderBy("order", "asc")));
    menuEl.innerHTML = "";
    snap.forEach(d => {
        const tab = d.data();
        const div = document.createElement("div");
        div.className = `nav-item ${currentTabId === tab.id ? 'active' : ''}`;
        div.innerHTML = `<span>${tab.name}</span> <small style="font-size:0.6em;">${tab.active ? '🟢' : '⚪'}</small>`;
        div.onclick = () => switchPage(tab.id, tab.name);
        menuEl.appendChild(div);
    });
}

function switchPage(tabId, tabName) {
    currentTabId = tabId;
    loadSidebar(); // Refresh active state
    renderPage(tabId, tabName);
}

async function renderPage(tabId, tabName) {
    const root = document.getElementById("page-content-root");
    root.innerHTML = `<div style="padding: 100px; text-align:center;"><p>Loading ${tabName}...</p></div>`;

    try {
        const snap = await getDocs(query(collection(db, "policy_content"), orderBy("order", "asc")));
        root.innerHTML = `<h1 class="page-title">${tabName}</h1><p style="color:#6b7280; font-size:1.1rem; margin-bottom:40px;">Manage policy sections and rule points for this category.</p>`;
        
        let found = false;
        snap.forEach(d => {
            const c = d.data();
            if (c.tab_id !== tabId) return;
            found = true;

            const section = document.createElement("div");
            section.className = "dash-card";
            section.innerHTML = `
                <div class="section-header">
                    <div>
                        <span style="font-size:0.75rem; background:#f3f4f6; padding:4px 10px; border-radius:6px; font-weight:700; color:#4b5563; text-transform:uppercase;">${c.type}</span>
                        <h3 style="margin:10px 0 0 0; font-family:'Oswald',sans-serif; font-size:1.5rem;">${c.title || "Section Header"}</h3>
                    </div>
                    <div style="display:flex; gap:12px;">
                        <button onclick="openEditor('${d.id}')" class="adm-btn adm-btn-secondary">Edit Section</button>
                        <button onclick="deleteSection('${d.id}', '${tabId}', '${tabName}')" class="adm-btn adm-btn-danger">Delete</button>
                    </div>
                </div>
                <div style="font-size:0.95rem; color:#4b5563; line-height:1.7;">
                    ${renderPreview(c)}
                </div>
            `;
            root.appendChild(section);
        });

        if (!found) {
            root.innerHTML += `<div style="text-align:center; padding:100px; color:#9ca3af; border: 3px dashed #e5e7eb; border-radius:20px;">No sections found in this category.</div>`;
        }
    } catch (err) {
        root.innerHTML = `<p style="color:red;">Error Fetching content: ${err.message}</p>`;
    }
}

function renderPreview(content) {
    if (content.type === 'text' && content.items) {
        return content.items.map(i => `<div style="margin-bottom:10px;"><strong>${i.heading}</strong>: ${i.points ? i.points.join(", ") : i.description || ''}</div>`).join("");
    }
    if (content.type === 'table' && content.data) {
        return content.data.map(r => `• ${r.type}: ${r.allocation}`).join("<br/>");
    }
    if (content.type === 'grid' && content.data) {
        return content.data.map(h => `• ${h.name} (${h.date})`).join("<br/>");
    }
    return "Click Edit to manage detailed data structure.";
}

// --- EDITOR LOGIC ---
window.openEditor = async (docId) => {
    const snap = await getDocs(collection(db, "policy_content"));
    const docData = snap.docs.find(d => d.id === docId).data();
    
    document.getElementById("edit-doc-id").value = docId;
    document.getElementById("edit-title").value = docData.title || "";
    document.getElementById("edit-order").value = docData.order || 0;
    
    // For raw data, we'll stringify the complex parts
    const rawData = docData.type === 'text' ? docData.items : docData.data;
    document.getElementById("edit-raw-data").value = JSON.stringify(rawData, null, 2);
    
    document.getElementById("editor-overlay").style.display = "flex";
};

window.closeEditor = () => {
    document.getElementById("editor-overlay").style.display = "none";
};

document.getElementById("edit-form").onsubmit = async (e) => {
    e.preventDefault();
    const docId = document.getElementById("edit-doc-id").value;
    const title = document.getElementById("edit-title").value;
    const order = parseInt(document.getElementById("edit-order").value);
    
    try {
        const rawJson = JSON.parse(document.getElementById("edit-raw-data").value);
        
        // Fetch current type to know where to put the data
        const snap = await getDocs(collection(db, "policy_content"));
        const currentDoc = snap.docs.find(d => d.id === docId).data();
        
        const updateData = { title, order };
        if (currentDoc.type === 'text') {
            updateData.items = rawJson;
        } else {
            updateData.data = rawJson;
        }

        await updateDoc(doc(db, "policy_content", docId), updateData);
        alert("Changes saved successfully!");
        closeEditor();
        renderPage(currentTabId, currentDoc.tab_id); 
    } catch (err) {
        alert("Invalid JSON structure: " + err.message);
    }
};

// --- SYSTEM ACTIONS ---
window.clearDatabase = async () => {
    if(!confirm("Clear ALL data?")) return;
    for (const c of ["menu_tabs", "policy_content"]) {
        const snap = await getDocs(collection(db, c));
        for (const d of snap.docs) await deleteDoc(doc(db, c, d.id));
    }
    location.reload();
};

window.seedStructuredData = async () => {
    const res = await fetch('firestore-data-reference.json');
    const data = await res.json();
    for (const t of data.menu_tabs) await setDoc(doc(db, "menu_tabs", t.id), t);
    for (const c of data.policy_content) await addDoc(collection(db, "policy_content"), c);
    alert("Full Content Restored."); location.reload();
};

window.deleteSection = async (id, tabId, tabName) => {
    if(confirm("Delete this section?")) {
        await deleteDoc(doc(db, "policy_content", id));
        renderPage(tabId, tabName);
    }
};
