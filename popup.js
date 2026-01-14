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

// Load current configuration on popup open
loadConfiguration();

/**
 * Load configuration from background service worker
 */
function loadConfiguration() {
  chrome.runtime.sendMessage({ action: 'getConfig' }, (config) => {
    console.log('[Netreq Popup] Config loaded:', config);
    enableToggle.checked = config.enabled;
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
    statusText.textContent = '⚠ Enabled but not configured';
    statusText.className = 'status-text warning';
    configDisplay.textContent = 'Please enter source and target URLs';
  } else {
    statusText.textContent = '✗ Disabled';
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
        alert('Configuration saved successfully!');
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
