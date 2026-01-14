/**
 * Netreq Extension - Popup Script
 * Handles user interaction with the popup interface
 */

// DOM Elements
const enableToggle = document.getElementById('enableToggle');
const sourcePrefix = document.getElementById('sourcePrefix');
const targetUrl = document.getElementById('targetUrl');
const saveBtn = document.getElementById('saveBtn');
const resetBtn = document.getElementById('resetBtn');
const statusText = document.getElementById('statusText');
const configDisplay = document.getElementById('configDisplay');
const refreshUrlsBtn = document.getElementById('refreshUrlsBtn');
const urlDropdown = document.getElementById('urlDropdown');
const urlDropdownContainer = document.getElementById('urlDropdownContainer');
const urlCount = document.getElementById('urlCount');
const dashboardBtn = document.getElementById('dashboardBtn');
const savedTargetsDropdown = document.getElementById('savedTargetsDropdown');
const savedTargetsCount = document.getElementById('savedTargetsCount');

// Load current configuration on popup open
loadConfiguration();
loadSavedTargets();

/**
 * Load active tab network URLs on popup open
 */
function loadActiveTabUrls() {
  console.log('[Netreq Popup] Requesting network URLs...');
  
  chrome.runtime.sendMessage({ action: 'getNetworkUrls' }, (response) => {
    console.log('[Netreq Popup] Response received:', response);
    
    if (chrome.runtime.lastError) {
      console.error('[Netreq Popup] Error loading network URLs:', chrome.runtime.lastError);
      urlCount.innerHTML = `
        <div class="error-message">
          <strong>Couldn't connect to page</strong><br>
          <small>
            <strong>Troubleshooting steps:</strong><br>
            <span style="margin-left: 12px; display: block;">
              1. Make sure extension is <strong>Enabled</strong><br>
              2. <strong>Refresh</strong> the page you're on<br>
              3. Click <strong>Fetch</strong> again
            </span>
          </small>
        </div>
      `;
      return;
    }

    if (response && response.urls && response.urls.length > 0) {
      console.log('[Netreq Popup] Loaded', response.urls.length, 'network URLs from current tab');
      populateUrlDropdown(response.urls);
      urlCount.textContent = `✓ Found ${response.urls.length} unique API endpoint${response.urls.length !== 1 ? 's' : ''}`;
    } else {
      console.log('[Netreq Popup] No network URLs captured in current tab');
      urlCount.innerHTML = `
        <div class="warning-message">
          <strong>No network requests captured yet</strong><br>
          <small>
            <strong>Steps to capture API calls:</strong><br>
            <span style="margin-left: 12px; display: block;">
              1. Enable the extension (toggle switch at top)<br>
              2. Refresh the page you're monitoring<br>
              3. Perform actions that trigger API calls<br>
              4. Click the <strong>Fetch</strong> button above
            </span>
          </small>
        </div>
      `;
    }
  });
}

/**
 * Populate the URL dropdown with fetched network URLs
 */
function populateUrlDropdown(urls) {
  // Clear existing options except the first one
  while (urlDropdown.options.length > 1) {
    urlDropdown.remove(1);
  }

  // Extract unique base URLs (origin) and /api paths
  const uniqueUrls = new Set();
  
  urls.forEach((url) => {
    try {
      const urlObj = new URL(url);
      const origin = urlObj.origin; // e.g., https://us-dev.getnudged.app
      
      // Add origin
      uniqueUrls.add(origin);
      
      // If URL has /api in pathname, also add origin + /api
      if (urlObj.pathname.includes('/api')) {
        uniqueUrls.add(origin + '/api');
      }
    } catch (e) {
      console.error('[Netreq Popup] Error parsing URL:', url, e);
    }
  });

  // Sort for better display
  const sortedUrls = Array.from(uniqueUrls).sort();
  
  // Add to dropdown
  sortedUrls.forEach((url) => {
    const option = document.createElement('option');
    option.value = url;
    option.textContent = url;
    urlDropdown.appendChild(option);
  });
  
  console.log('[Netreq Popup] Populated dropdown with', sortedUrls.length, 'unique URLs');
}

// Load URLs on popup open
loadActiveTabUrls();

/**
 * Load configuration from background service worker
 */
function loadConfiguration() {
  chrome.runtime.sendMessage({ action: 'getConfig' }, (config) => {
    // Handle errors
    if (chrome.runtime.lastError) {
      console.error('[Netreq Popup] Error loading config:', chrome.runtime.lastError);
      console.log('[Netreq Popup] Using default config');
      config = {
        enabled: false,
        sourcePrefix: '',
        targetUrl: ''
      };
    }
    
    if (!config) {
      console.warn('[Netreq Popup] Config is undefined, using defaults');
      config = {
        enabled: false,
        sourcePrefix: '',
        targetUrl: ''
      };
    }
    
    console.log('[Netreq Popup] Config loaded:', config);
    enableToggle.checked = config.enabled || false;
    sourcePrefix.value = config.sourcePrefix || '';
    targetUrl.value = config.targetUrl || '';
    updateUI();
    displayStatus();
  });
}

/**
 * Update UI state based on enable toggle
 */
function updateUI() {
  const isEnabled = enableToggle.checked;
  sourcePrefix.disabled = !isEnabled;
  targetUrl.disabled = !isEnabled;
  saveBtn.disabled = !isEnabled;
  refreshUrlsBtn.disabled = !isEnabled;
  urlDropdown.disabled = !isEnabled;
  // Note: savedTargetsDropdown should ALWAYS be enabled to allow target selection
}

/**
 * Display current status
 */
function displayStatus() {
  const isEnabled = enableToggle.checked;
  const hasConfig = sourcePrefix.value && targetUrl.value;
  
  if (isEnabled && hasConfig) {
    statusText.textContent = '✓ Redirection Active';
    statusText.className = 'status-text active';
    configDisplay.innerHTML = `
      <strong>Current Configuration:</strong><br>
      Source: ${sourcePrefix.value}<br>
      Target: ${targetUrl.value}
    `;
  } else if (isEnabled && !hasConfig) {
    statusText.textContent = 'Enabled but not configured';
    statusText.className = 'status-text warning';
    configDisplay.textContent = 'Please enter source and target URLs';
  } else {
    statusText.textContent = 'Disabled';
    statusText.className = 'status-text disabled';
    configDisplay.textContent = 'Configure and enable to start redirecting requests';
  }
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
    return;
  }

  const config = {
    enabled: enableToggle.checked,
    sourcePrefix: sourcePrefix.value,
    targetUrl: targetUrl.value
  };

  console.log('[Netreq Popup] Saving config:', config);

  chrome.runtime.sendMessage(
    { action: 'updateConfig', config: config },
    (response) => {
      console.log('[Netreq Popup] Config save response:', response);
      if (response && response.success) {
        // Show success feedback
        const originalBg = saveBtn.style.backgroundColor;
        const originalText = saveBtn.textContent;
        
        saveBtn.textContent = '✓ Saved!';
        saveBtn.style.backgroundColor = '#4CAF50';
        
        setTimeout(() => {
          saveBtn.textContent = originalText;
          saveBtn.style.backgroundColor = originalBg;
        }, 2000);
        
        displayStatus();
      }
    }
  );
});

/**
 * Reset configuration
 */
resetBtn.addEventListener('click', () => {
  if (confirm('Are you sure you want to reset all configuration?')) {
    const config = {
      enabled: false,
      sourcePrefix: '',
      targetUrl: ''
    };

    chrome.runtime.sendMessage(
      { action: 'updateConfig', config: config },
      (response) => {
        if (response.success) {
          loadConfiguration();
          alert('Configuration reset successfully!');
        }
      }
    );
  }
});

/**
 * Enable/disable toggle
 */
enableToggle.addEventListener('change', () => {
  updateUI();
  
  // Auto-save when toggling
  if (sourcePrefix.value && targetUrl.value) {
    const config = {
      enabled: enableToggle.checked,
      sourcePrefix: sourcePrefix.value,
      targetUrl: targetUrl.value
    };

    chrome.runtime.sendMessage(
      { action: 'updateConfig', config: config },
      (response) => {
        if (response.success) {
          displayStatus();
        }
      }
    );
  }
});

/**
 * Enable save button when inputs change
 */
sourcePrefix.addEventListener('input', () => {
  displayStatus();
});

targetUrl.addEventListener('input', () => {
  displayStatus();
});

/**
 * Handle URL dropdown selection
 */
urlDropdown.addEventListener('change', () => {
  if (urlDropdown.value) {
    sourcePrefix.value = urlDropdown.value;
    displayStatus();
    console.log('[Netreq Popup] Selected URL:', urlDropdown.value);
    // Reset dropdown to default after selection
    urlDropdown.value = '';
  }
});

/**
 * Refresh URLs from open tabs
 */
refreshUrlsBtn.addEventListener('click', () => {
  console.log('[Netreq Popup] Refreshing URLs from open tabs...');
  refreshUrlsBtn.disabled = true;
  refreshUrlsBtn.classList.add('loading');
  
  loadActiveTabUrls();
  
  setTimeout(() => {
    refreshUrlsBtn.disabled = !enableToggle.checked;
    refreshUrlsBtn.classList.remove('loading');
  }, 500);
});

/**
 * Load saved targets from storage
 */
function loadSavedTargets() {
  chrome.storage.local.get(['netreqTargets'], (result) => {
    const targets = result.netreqTargets || [];
    console.log('[Netreq Popup] Loaded saved targets:', targets.length);

    // Update saved targets dropdown
    savedTargetsDropdown.innerHTML = '<option value="">-- Or select from saved targets --</option>';
    
    targets.forEach((target) => {
      const option = document.createElement('option');
      option.value = target.url;
      option.textContent = `${target.name} (${truncateUrl(target.url, 25)})`;
      savedTargetsDropdown.appendChild(option);
    });

    // Update count display
    if (targets.length > 0) {
      savedTargetsCount.textContent = `${targets.length} saved target${targets.length !== 1 ? 's' : ''}`;
    } else {
      savedTargetsCount.textContent = 'Pro Tip: Save frequently used targets in Dashboard for quick selection';
    }
  });
}

/**
 * Handle saved targets dropdown selection
 */
savedTargetsDropdown.addEventListener('change', () => {
  if (savedTargetsDropdown.value) {
    targetUrl.value = savedTargetsDropdown.value;
    displayStatus();
    console.log('[Netreq Popup] Selected saved target:', savedTargetsDropdown.value);
    // Reset dropdown to default after selection
    savedTargetsDropdown.value = '';
  }
});

/**
 * Open dashboard in new tab
 */
dashboardBtn.addEventListener('click', () => {
  console.log('[Netreq Popup] Opening dashboard...');
  chrome.tabs.create({
    url: chrome.runtime.getURL('dashboard.html'),
    active: true
  });
});

/**
 * Listen for changes to saved targets from other scripts
 */
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.netreqTargets) {
    console.log('[Netreq Popup] Saved targets updated');
    loadSavedTargets();
  }
});

/**
 * Utility function to truncate URL
 */
function truncateUrl(url, length) {
  return url.length > length ? url.substring(0, length) + '...' : url;
}
