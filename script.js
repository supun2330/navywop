/** 
 * Document Portal Logic with Permanent IndexedDB Storage and Category View
 */

// Credentials
const CREDENTIALS = {
    USER: "SLNWOP",
    PASS: "79992",
    UPLOAD_PIN: "#s23#S/S"
};

// Database structure for IndexedDB permanent storage
const DB_NAME = "WOPDocumentSystem";
const STORE_NAME = "MasterFiles";
let db;

let uploadedFiles = [];
let isAuthenticated = false;

// Initialize Database connection on load
function initDB() {
    const request = indexedDB.open(DB_NAME, 2);

    request.onerror = (e) => console.error("Database error", e);

    request.onupgradeneeded = (e) => {
        const _db = e.target.result;
        if (!_db.objectStoreNames.contains(STORE_NAME)) {
            _db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
        }
    };

    request.onsuccess = (e) => {
        db = e.target.result;
        loadAllFilesFromDB();
    };
}
initDB();

// DOM References
const loginView = document.getElementById("login-view");
const dashboardView = document.getElementById("dashboard-view");

const uploadAuthModal = document.getElementById("upload-auth-modal");
const uploadFileModal = document.getElementById("upload-file-modal");
const downloadModal = document.getElementById("download-modal");

const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const uploadPasswordInput = document.getElementById("upload-password");

const categorySelectorView = document.getElementById("category-selector-view");
const categoryFilesView = document.getElementById("category-files-view");
const activeFileList = document.getElementById("active-file-list");
const activeCategoryTitle = document.getElementById("active-category-title");
const activeCategoryIcon = document.getElementById("active-category-icon");

// --- AUTHENTICATION --- //

function attemptLogin() {
    if (usernameInput.value.trim() === CREDENTIALS.USER && passwordInput.value === CREDENTIALS.PASS) {
        isAuthenticated = true;
        document.getElementById("login-error").style.display = "none";
        document.getElementById("user-display").innerText = CREDENTIALS.USER;
        
        loginView.classList.remove("active-panel");
        loginView.classList.add("hidden-panel");
        
        setTimeout(() => {
            dashboardView.classList.remove("hidden-panel");
            dashboardView.classList.add("active-panel");
        }, 300);

        usernameInput.value = "";
        passwordInput.value = "";
    } else {
        const errorMsg = document.getElementById("login-error");
        errorMsg.innerText = "Error: Invalid Username or Password";
        errorMsg.style.display = "block";
        
        const form = document.querySelector("#login-view .form-container");
        form.style.animation = 'none';
        form.offsetHeight; 
        form.style.animation = 'shake 0.4s ease-in-out';
    }
}

function logout() {
    isAuthenticated = false;
    closeAllModals();
    
    dashboardView.classList.remove("active-panel");
    dashboardView.classList.add("hidden-panel");
    
    setTimeout(() => {
        loginView.classList.remove("hidden-panel");
        loginView.classList.add("active-panel");
    }, 300);
}

// --- MODALS --- //
function closeModal(id) { document.getElementById(id).classList.add("hidden-panel"); }
function closeAllModals() { ["upload-auth-modal", "upload-file-modal", "download-modal"].forEach(closeModal); }

// --- UPLOAD FLOW --- //
function showUploadAuthModal() {
    uploadAuthModal.classList.remove("hidden-panel");
    uploadPasswordInput.value = "";
    document.getElementById("upload-auth-error").style.display = "none";
}

function verifyUploadAuth() {
    if (uploadPasswordInput.value === CREDENTIALS.UPLOAD_PIN) {
        document.getElementById("upload-auth-error").style.display = "none";
        closeModal("upload-auth-modal");
        
        setTimeout(() => {
            uploadFileModal.classList.remove("hidden-panel");
            resetUploadForm();
        }, 300);
    } else {
        const err = document.getElementById("upload-auth-error");
        err.innerText = "Error: Incorrect security PIN";
        err.style.display = "block";
    }
}

const fileInput = document.getElementById("file-input");
fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        document.getElementById("selected-file-name").innerHTML = `<i class="fa-solid fa-check-circle"></i> Selected: ${e.target.files[0].name}`;
        document.getElementById("upload-status").style.display = "none";
    }
});

function resetUploadForm() {
    fileInput.value = "";
    document.getElementById("selected-file-name").innerHTML = "";
    document.getElementById("upload-status").style.display = "none";
    
    const btn = document.getElementById("upload-btn");
    btn.disabled = false;
    btn.innerHTML = "Save Permanently";
}

function handleFileUpload() {
    if (!db) return showUploadStatus("Storage is getting ready...", false);
    if (fileInput.files.length === 0) return showUploadStatus("Please select a file to permanently store.", false);

    const file = fileInput.files[0];
    const fileName = file.name;
    const fileExt = fileName.split('.').pop().toLowerCase();
    
    let type = null, iconClass = "";
    if (fileExt === "pdf") { type = "PDF"; iconClass = "fa-file-pdf pdf-icon"; } 
    else if (["doc", "docx"].includes(fileExt)) { type = "Word"; iconClass = "fa-file-word word-icon"; } 
    else if (["xls", "xlsx"].includes(fileExt)) { type = "Excel"; iconClass = "fa-file-excel excel-icon"; }

    if (!type) return showUploadStatus("Unsupported format. Only PDF, Word, Excel allowed.", false);

    const btn = document.getElementById("upload-btn");
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving Permanently...';

    const transaction = db.transaction([STORE_NAME], "readwrite");
    const objectStore = transaction.objectStore(STORE_NAME);
    
    const record = {
        name: fileName,
        type: type,
        icon: iconClass,
        fileBlob: file, // Blobs perfectly persist across Android/iOS IndexedDB mapping!
        timestamp: new Date().getTime()
    };

    const request = objectStore.add(record);

    request.onsuccess = () => {
        record.id = request.result; 
        uploadedFiles.push(record);
        updateDashboardCounts();
        showUploadStatus(`"${fileName}" permanently saved!`, true);
        
        setTimeout(() => { resetUploadForm(); closeModal('upload-file-modal'); }, 2000);
    };

    request.onerror = () => {
        showUploadStatus("Error saving file. File too large or storage full.", false);
        resetUploadForm();
    };
}

function showUploadStatus(msg, isSuccess) {
    const el = document.getElementById("upload-status");
    el.innerText = msg;
    el.className = `status-msg ${isSuccess ? 'status-success' : 'status-error'}`;
    el.style.display = "block";
}

// Memory boot loading from local IndexedDB
function loadAllFilesFromDB() {
    if(!db) return;
    uploadedFiles = [];
    const request = db.transaction([STORE_NAME], "readonly").objectStore(STORE_NAME).openCursor();
    request.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
            uploadedFiles.push(cursor.value);
            cursor.continue();
        } else {
            updateDashboardCounts(); // Update UI badges once finish loading
        }
    };
}

function updateDashboardCounts() {
    document.getElementById("count-pdf").innerText = uploadedFiles.filter(f => f.type === "PDF").length;
    document.getElementById("count-word").innerText = uploadedFiles.filter(f => f.type === "Word").length;
    document.getElementById("count-excel").innerText = uploadedFiles.filter(f => f.type === "Excel").length;
}

// --- DOWNLOAD & VIEW FLOW --- //

function showDownloadModal() {
    downloadModal.classList.remove("hidden-panel");
    backToCategories(); // Reset to root view
    updateDashboardCounts();
}

function backToCategories() {
    categoryFilesView.style.display = "none";
    categorySelectorView.style.display = "grid";
}

function openCategoryView(type) {
    // Hide categories, show files list
    categorySelectorView.style.display = "none";
    categoryFilesView.style.display = "block";

    // Setup Header UI
    if(type === 'PDF') {
        activeCategoryTitle.innerText = "PDF Documents";
        activeCategoryIcon.className = "fa-solid fa-file-pdf pdf-icon";
    } else if (type === 'Word') {
        activeCategoryTitle.innerText = "Word Documents";
        activeCategoryIcon.className = "fa-solid fa-file-word word-icon";
    } else if (type === 'Excel') {
        activeCategoryTitle.innerText = "Excel Spreadsheets";
        activeCategoryIcon.className = "fa-solid fa-file-excel excel-icon";
    }

    // Filter, Sort alphabetically and Render
    const files = uploadedFiles.filter(f => f.type === type).sort((a,b) => a.name.localeCompare(b.name));
    activeFileList.innerHTML = "";

    if (files.length === 0) {
        activeFileList.innerHTML = `<div class="empty-state"><i class="fa-solid fa-folder-open"></i> No ${type} documents found.</div>`;
        return;
    }

    files.forEach(file => {
        const li = document.createElement("li");
        
        // Creating robust object URLs for iOS and Android downloads reliably
        const fileUrl = URL.createObjectURL(file.fileBlob);

        li.innerHTML = `
            <div class="file-info">
                <i class="fa-solid ${file.icon} file-icon"></i>
                <span class="file-name" title="${file.name}">${file.name}</span>
            </div>
            <div class="action-buttons">
                <!-- Open in new tab natively handles viewing PDFs directly on phones -->
                <button class="view-btn" onclick="window.open('${fileUrl}', '_blank')">
                    <i class="fa-solid fa-eye"></i> View
                </button>
                <a href="${fileUrl}" download="${file.name}" class="download-link">
                    <i class="fa-solid fa-download"></i> Download
                </a>
            </div>
        `;
        activeFileList.appendChild(li);
    });
}

// Interactions
passwordInput.addEventListener("keydown", (e) => { if (e.key === "Enter") attemptLogin(); });
uploadPasswordInput.addEventListener("keydown", (e) => { if (e.key === "Enter") verifyUploadAuth(); });
