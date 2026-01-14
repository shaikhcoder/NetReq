/**
 * Netreq Extension - Options Page Script
 * Handles advanced configuration and debugging
 */

// DOM Elements
const sourcePrefix = document.getElementById('sourcePrefix');
const targetUrl = document.getElementById('targetUrl');
const enableExtension = document.getElementById('enableExtension');
const saveBtn = document.getElementById('saveBtn');
const resetBtn = document.getElementById('resetBtn');
const exportBtn = document.getElementById('exportBtn');
const clearLogBtn = document.getElementById('clearLogBtn');
const debugLog = document.getElementById('debugLog');

// Store logs in memory
let logs = [];

// Load configuration on page load
window.addEventListener('DOMContentLoaded', () => {
  loadConfiguration();
  startListeningForLogs();
});

/**
 * Load configuration from background service worker
 */
function loadConfiguration() {
  chrome.runtime.sendMessage({ action: 'getConfig' }, (config) => {
    // Handle errors
    if (chrome.runtime.lastError) {
      console.error('[Netreq Options] Error loading config:', chrome.runtime.lastError);
      config = {
        enabled: false,
        sourcePrefix: '',
        targetUrl: ''
      };
    }
    
    if (!config) {
      console.warn('[Netreq Options] Config is undefined, using defaults');
      config = {
        enabled: false,
        sourcePrefix: '',
        targetUrl: ''
      };
    }
    
    console.log('[Netreq Options] Configuration loaded:', config);
    sourcePrefix.value = config.sourcePrefix || '';
    targetUrl.value = config.targetUrl || '';
    enableExtension.checked = config.enabled || false;
    addLog('Configuration loaded from storage', 'info');
  });
}

/**
 * Save configuration
 */
saveBtn.addEventListener('click', () => {
  if (!sourcePrefix.value || !targetUrl.value) {
    alert('Please enter both Source URL Prefix and Target URL');
    return;
  }

  // Validate URLs
  try {
    new URL(sourcePrefix.value);
    new URL(targetUrl.value);
  } catch (e) {
    alert('Please enter valid URLs');
    addLog('Invalid URL format', 'error');
    return;
  }

  const config = {
    enabled: enableExtension.checked,
    sourcePrefix: sourcePrefix.value,
    targetUrl: targetUrl.value
  };

  chrome.runtime.sendMessage(
    { action: 'updateConfig', config: config },
    (response) => {
      if (response.success) {
        addLog('Configuration saved successfully', 'success');
        alert('Configuration saved!');
      }
    }
  );
});

/**
 * Reset configuration
 */
resetBtn.addEventListener('click', () => {
  if (confirm('Are you sure you want to reset all settings?')) {
    const config = {
      enabled: false,
      sourcePrefix: '',
      targetUrl: ''
    };

    chrome.runtime.sendMessage(
      { action: 'updateConfig', config: config },
      (response) => {
        if (response.success) {
          sourcePrefix.value = '';
          targetUrl.value = '';
          enableExtension.checked = false;
          addLog('All settings reset', 'info');
          alert('Settings reset!');
        }
      }
    );
  }
});

/**
 * Export configuration as JSON
 */
exportBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ action: 'getConfig' }, (config) => {
    const dataStr = JSON.stringify(config, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `netreq-config-${new Date().getTime()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    addLog('Configuration exported', 'success');
  });
});

/**
 * Clear debug log
 */
clearLogBtn.addEventListener('click', () => {
  logs = [];
  debugLog.innerHTML = '<div class="log-entry log-info">Log cleared</div>';
  addLog('Debug log cleared', 'info');
});

/**
 * Add log entry to UI
 */
function addLog(message, type = 'info') {
  const timestamp = new Date().toLocaleTimeString();
  const logClass = `log-entry log-${type}`;
  const logElement = document.createElement('div');
  logElement.className = logClass;
  logElement.textContent = `[${timestamp}] ${message}`;
  
  debugLog.appendChild(logElement);
  debugLog.scrollTop = debugLog.scrollHeight;

  // Keep only last 100 logs
  const entries = debugLog.querySelectorAll('.log-entry');
  if (entries.length > 100) {
    entries[0].remove();
  }

  logs.push({ timestamp, message, type });
}

/**
 * Listen for background service worker messages
 * This allows us to capture logs from the background script
 */
function startListeningForLogs() {
  // Listen for messages from background script
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'log') {
      addLog(request.message, request.type || 'info');
    }
  });

  addLog('Netreq extension initialized', 'success');
  addLog('Listening for network activity...', 'info');
}

/**
 * Export/Import configuration helper functions
 */

/**
 * Import configuration from JSON
 */
function importConfiguration(jsonString) {
  try {
    const config = JSON.parse(jsonString);
    if (!config.sourcePrefix || !config.targetUrl) {
      throw new Error('Invalid configuration format');
    }
    
    chrome.runtime.sendMessage(
      { action: 'updateConfig', config: config },
      (response) => {
        if (response.success) {
          loadConfiguration();
          addLog('Configuration imported', 'success');
          alert('Configuration imported successfully!');
        }
      }
    );
  } catch (e) {
    addLog(`Import failed: ${e.message}`, 'error');
    alert('Failed to import configuration: ' + e.message);
  }
}
