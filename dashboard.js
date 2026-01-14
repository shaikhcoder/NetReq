/**
 * Netreq Extension - Dashboard Script
 * Manages targets and request records
 */

// State
let allRecords = [];
let savedTargets = [];
let currentPage = 1;
const recordsPerPage = 10;
let filteredRecords = [];
let modalData = null;

// DOM Elements
const tabButtons = document.querySelectorAll('.tab-button');
const tabContents = document.querySelectorAll('.tab-content');
const addTargetForm = document.getElementById('addTargetForm');
const targetsList = document.getElementById('targetsList');
const recordsTableBody = document.getElementById('recordsTableBody');
const exportJsonBtn = document.getElementById('exportJsonBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const clearRecordsBtn = document.getElementById('clearRecordsBtn');
const searchRecords = document.getElementById('searchRecords');
const recordCount = document.getElementById('recordCount');
const detailsModal = document.getElementById('detailsModal');
const copyDetailsBtn = document.getElementById('copyDetailsBtn');
const pageInfo = document.getElementById('pageInfo');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const toast = document.getElementById('toast');

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
  console.log('[Dashboard] Initializing...');
  loadTargets();
  loadRecords();
  attachEventListeners();
});

/**
 * Attach event listeners
 */
function attachEventListeners() {
  // Tab switching
  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Add target form
  addTargetForm.addEventListener('submit', handleAddTarget);

  // Records controls
  exportJsonBtn.addEventListener('click', exportAsJson);
  exportCsvBtn.addEventListener('click', exportAsCsv);
  clearRecordsBtn.addEventListener('click', clearRecords);
  searchRecords.addEventListener('input', handleSearch);

  // Pagination
  prevBtn.addEventListener('click', () => previousPage());
  nextBtn.addEventListener('click', () => nextPage());

  // Modal
  document.querySelectorAll('.close-modal-btn, .close-btn').forEach((btn) => {
    btn.addEventListener('click', closeModal);
  });

  detailsModal.addEventListener('click', (e) => {
    if (e.target === detailsModal) closeModal();
  });

  copyDetailsBtn.addEventListener('click', copyModalDetails);
}

/**
 * Switch between tabs
 */
function switchTab(tabName) {
  console.log('[Dashboard] Switching to tab:', tabName);

  // Update button states
  tabButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });

  // Update content visibility
  tabContents.forEach((content) => {
    content.classList.toggle('active', content.id === `${tabName}-tab`);
  });
}

/**
 * Load targets from storage
 */
async function loadTargets() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['netreqTargets'], (result) => {
      savedTargets = result.netreqTargets || [];
      console.log('[Dashboard] Loaded targets:', savedTargets);
      renderTargets();
      resolve();
    });
  });
}

/**
 * Render targets list
 */
function renderTargets() {
  if (savedTargets.length === 0) {
    targetsList.innerHTML = '<p class="empty-state">No targets saved yet. Create your first target above!</p>';
    return;
  }

  targetsList.innerHTML = savedTargets
    .map(
      (target) => `
    <div class="target-item">
      <div class="target-item-header">
        <span class="target-item-name">${escapeHtml(target.name)}</span>
        <div>
          <button class="btn btn-small" onclick="copyToClipboard('${escapeHtml(target.url)}')">
            <i class="fas fa-copy"></i> Copy
          </button>
          <button class="btn btn-small btn-danger" onclick="deleteTarget('${target.id}')">
            <i class="fas fa-trash"></i> Delete
          </button>
        </div>
      </div>
      <div class="target-item-url">${escapeHtml(target.url)}</div>
      ${target.description ? `<div class="target-item-description">${escapeHtml(target.description)}</div>` : ''}
      <div style="font-size: 0.8rem; color: #999; margin-top: 0.5rem;">
        Added: ${new Date(target.createdAt).toLocaleString()}
      </div>
    </div>
  `
    )
    .join('');
}

/**
 * Handle add target form submission
 */
function handleAddTarget(e) {
  e.preventDefault();

  const name = document.getElementById('targetName').value.trim();
  const url = document.getElementById('targetUrl').value.trim();
  const description = document.getElementById('targetDescription').value.trim();

  if (!name || !url) {
    showToast('Please fill in target name and URL', 'error');
    return;
  }

  // Validate URL
  try {
    new URL(url);
  } catch (err) {
    showToast('Invalid URL format', 'error');
    return;
  }

  // Check for duplicates
  if (savedTargets.some((t) => t.url === url)) {
    showToast('This URL is already saved', 'warning');
    return;
  }

  const newTarget = {
    id: Date.now().toString(),
    name,
    url,
    description,
    createdAt: new Date().toISOString(),
  };

  savedTargets.push(newTarget);

  // Save to storage
  chrome.storage.local.set({ netreqTargets: savedTargets }, () => {
    console.log('[Dashboard] Target saved:', newTarget);
    showToast('Target saved successfully!');
    addTargetForm.reset();
    renderTargets();
  });
}

/**
 * Delete a target
 */
function deleteTarget(targetId) {
  if (!confirm('Are you sure you want to delete this target?')) {
    return;
  }

  savedTargets = savedTargets.filter((t) => t.id !== targetId);

  chrome.storage.local.set({ netreqTargets: savedTargets }, () => {
    console.log('[Dashboard] Target deleted:', targetId);
    showToast('Target deleted');
    renderTargets();
  });
}

/**
 * Load records from storage
 */
async function loadRecords() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['netreqRecords'], (result) => {
      allRecords = (result.netreqRecords || []).sort((a, b) => b.timestamp - a.timestamp);
      console.log('[Dashboard] Loaded records:', allRecords.length);
      filteredRecords = [...allRecords];
      updateRecordCount();
      renderRecords();
      resolve();
    });
  });
}

/**
 * Render records table
 */
function renderRecords() {
  if (filteredRecords.length === 0) {
    recordsTableBody.innerHTML =
      '<tr><td colspan="7" class="empty-state"><i class="fas fa-inbox"></i> No request records yet. Records appear here when requests are redirected.</td></tr>';
    updatePagination();
    return;
  }

  const start = (currentPage - 1) * recordsPerPage;
  const end = start + recordsPerPage;
  const pageRecords = filteredRecords.slice(start, end);

  recordsTableBody.innerHTML = pageRecords
    .map(
      (record) => `
    <tr>
      <td>${new Date(record.timestamp).toLocaleString()}</td>
      <td><span class="method-badge method-${record.method}">${record.method}</span></td>
      <td><small>${truncateUrl(record.sourceUrl, 30)}</small></td>
      <td><small>${truncateUrl(record.targetUrl, 30)}</small></td>
      <td><span class="status-badge status-${record.status}">${record.status}</span></td>
      <td>${formatBytes(record.size || 0)}</td>
      <td>
        <button class="btn btn-small" onclick="viewDetails('${record.id}')">
          <i class="fas fa-eye"></i> View
        </button>
      </td>
    </tr>
  `
    )
    .join('');

  updatePagination();
}

/**
 * Handle search
 */
function handleSearch(e) {
  const query = e.target.value.toLowerCase();

  if (query.trim() === '') {
    filteredRecords = [...allRecords];
  } else {
    filteredRecords = allRecords.filter((record) => {
      return (
        record.sourceUrl.toLowerCase().includes(query) ||
        record.targetUrl.toLowerCase().includes(query) ||
        record.method.toLowerCase().includes(query) ||
        record.status.toString().includes(query)
      );
    });
  }

  currentPage = 1;
  updateRecordCount();
  renderRecords();
}

/**
 * Update record count display
 */
function updateRecordCount() {
  recordCount.textContent = `${filteredRecords.length} record${filteredRecords.length !== 1 ? 's' : ''}`;
}

/**
 * View record details
 */
function viewDetails(recordId) {
  console.log('[Dashboard] Viewing record:', recordId);
  console.log('[Dashboard] All records:', allRecords);
  
  const record = allRecords.find((r) => r.id === recordId);
  
  if (!record) {
    console.warn('[Dashboard] Record not found:', recordId);
    // Show a simple "No data" modal so the user gets feedback
    modalData = null;
    const requestInfo = document.getElementById('requestInfo');
    requestInfo.innerHTML = `
      <div class="empty-state" style="padding:2rem; text-align:center;">
        <i class="fas fa-inbox" style="font-size:24px; display:block; margin-bottom:8px; color:var(--primary-red);"></i>
        <strong>No data</strong>
        <div style="margin-top:8px; color:var(--text-secondary);">No details available for this record.</div>
      </div>
    `;

    document.getElementById('headersDetails').textContent = '';
    document.getElementById('payloadDetails').textContent = '';
    document.getElementById('responseDetails').textContent = '';
    openModal();
    return;
  }

  console.log('[Dashboard] Opening modal for record:', record);
  modalData = record;

  // Populate request info
  const requestInfo = document.getElementById('requestInfo');
  requestInfo.innerHTML = `
    <div class="info-item">
      <span class="info-label">Timestamp</span>
      <span class="info-value">${new Date(record.timestamp).toLocaleString()}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Method</span>
      <span class="info-value"><span class="method-badge method-${record.method}">${record.method}</span></span>
    </div>
    <div class="info-item">
      <span class="info-label">Source URL</span>
      <span class="info-value">${escapeHtml(record.sourceUrl)}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Target URL</span>
      <span class="info-value">${escapeHtml(record.targetUrl)}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Status Code</span>
      <span class="info-value"><span class="status-badge status-${record.status}">${record.status}</span></span>
    </div>
    <div class="info-item">
      <span class="info-label">Response Size</span>
      <span class="info-value">${formatBytes(record.size || 0)}</span>
    </div>
  `;

  // Populate headers
  document.getElementById('headersDetails').textContent = record.headers
    ? JSON.stringify(record.headers, null, 2)
    : '(No headers captured)';

  // Populate payload
  document.getElementById('payloadDetails').textContent = record.payload
    ? typeof record.payload === 'string'
      ? record.payload
      : JSON.stringify(record.payload, null, 2)
    : '(No payload)';

  // Populate response
  document.getElementById('responseDetails').textContent = record.response
    ? typeof record.response === 'string'
      ? record.response.substring(0, 2000)
      : JSON.stringify(record.response, null, 2)
    : '(No response captured)';

  openModal();
}

/**
 * Copy details to clipboard
 */
function copyModalDetails() {
  if (!modalData) return;

  const details = {
    timestamp: new Date(modalData.timestamp).toLocaleString(),
    method: modalData.method,
    sourceUrl: modalData.sourceUrl,
    targetUrl: modalData.targetUrl,
    status: modalData.status,
    headers: modalData.headers || {},
    payload: modalData.payload || {},
    response: modalData.response || {},
  };

  const text = JSON.stringify(details, null, 2);
  navigator.clipboard.writeText(text).then(() => {
    showToast('Copied to clipboard!');
  });
}

/**
 * Export as JSON
 */
function exportAsJson() {
  const data = {
    exportDate: new Date().toISOString(),
    totalRecords: filteredRecords.length,
    records: filteredRecords,
  };

  const json = JSON.stringify(data, null, 2);
  downloadFile(json, 'netreq-records.json', 'application/json');
}

/**
 * Export as CSV
 */
function exportAsCsv() {
  const headers = ['Timestamp', 'Method', 'Source URL', 'Target URL', 'Status', 'Size (bytes)'];

  const rows = filteredRecords.map((record) => [
    new Date(record.timestamp).toLocaleString(),
    record.method,
    record.sourceUrl,
    record.targetUrl,
    record.status,
    record.size || 0,
  ]);

  const csvContent = [headers.join(','), ...rows.map((row) => row.map((cell) => `"${cell}"`).join(','))].join('\n');

  downloadFile(csvContent, 'netreq-records.csv', 'text/csv');
}

/**
 * Download file
 */
function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`Exported as ${filename}`);
}

/**
 * Clear all records
 */
function clearRecords() {
  if (!confirm('Are you sure you want to delete ALL request records? This cannot be undone.')) {
    return;
  }

  allRecords = [];
  filteredRecords = [];
  currentPage = 1;

  chrome.storage.local.set({ netreqRecords: [] }, () => {
    console.log('[Dashboard] All records cleared');
    updateRecordCount();
    renderRecords();
    showToast('All records cleared');
  });
}

/**
 * Pagination
 */
function previousPage() {
  if (currentPage > 1) {
    currentPage--;
    renderRecords();
    window.scrollTo(0, 0);
  }
}

function nextPage() {
  const maxPage = Math.ceil(filteredRecords.length / recordsPerPage);
  if (currentPage < maxPage) {
    currentPage++;
    renderRecords();
    window.scrollTo(0, 0);
  }
}

function updatePagination() {
  const maxPage = Math.ceil(filteredRecords.length / recordsPerPage);
  pageInfo.textContent = `Page ${currentPage} of ${maxPage || 1}`;
  prevBtn.disabled = currentPage <= 1;
  nextBtn.disabled = currentPage >= maxPage;
}

/**
 * Modal functions
 */
function openModal() {
  detailsModal.classList.add('active');
}

function closeModal() {
  detailsModal.classList.remove('active');
  modalData = null;
}

/**
 * Utility functions
 */
function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function truncateUrl(url, length) {
  return url.length > length ? url.substring(0, length) + '...' : url;
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast('Copied to clipboard!');
  });
}

function showToast(message, type = 'success') {
  toast.textContent = message;
  toast.style.backgroundColor = type === 'error' ? '#DC3545' : type === 'warning' ? '#FFC107' : '#28A745';
  toast.classList.add('show');

  setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}

/**
 * Listen for new records from background script
 */
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.netreqRecords) {
    console.log('[Dashboard] Records updated from storage');
    loadRecords();
  }
});

/**
 * Create test record (for debugging)
 */
function createTestRecord() {
  const testRecord = {
    id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
    timestamp: Date.now(),
    sourceUrl: 'https://api.example.com/users',
    targetUrl: 'http://localhost:3000/users',
    method: 'GET',
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    payload: null,
    response: '{"message": "Test response"}',
    size: 128
  };
  
  allRecords.unshift(testRecord);
  chrome.storage.local.set({ netreqRecords: allRecords }, () => {
    console.log('[Dashboard] Test record created');
    loadRecords();
    showToast('Test record created!');
  });
}

console.log('[Dashboard] Script loaded');
