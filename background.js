/**
 * Netreq Extension - Background Service Worker (Manifest V3)
 * Handles configuration storage and broadcasting
 */

// Store configuration settings
let config = {
  enabled: false,
  sourcePrefix: '',
  targetUrl: ''
};

console.log('[Netreq Background] Starting service worker...');

// Load configuration from storage on startup
chrome.storage.local.get(['netreqConfig'], (result) => {
  if (result.netreqConfig) {
    config = result.netreqConfig;
    console.log('[Netreq Background] Configuration loaded:', config);
  } else {
    console.log('[Netreq Background] No configuration found, using defaults');
  }
});

// Listen for configuration updates from popup/options
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('[Netreq Background] Message received:', request.action);
  
  if (request.action === 'updateConfig') {
    config = request.config;
    chrome.storage.local.set({ netreqConfig: config });
    console.log('[Netreq Background] Configuration updated:', config);
    
    // Broadcast config update to all tabs
    broadcastConfigToTabs(config);
    sendResponse({ success: true });
  } else if (request.action === 'getConfig') {
    console.log('[Netreq Background] Sending current config');
    sendResponse(config);
  }
});

/**
 * Broadcast configuration to all tabs so content scripts can update
 */
function broadcastConfigToTabs(updatedConfig) {
  console.log('[Netreq Background] Broadcasting config to all tabs');
  chrome.tabs.query({}, (tabs) => {
    console.log('[Netreq Background] Found', tabs.length, 'tabs');
    tabs.forEach((tab) => {
      chrome.tabs.sendMessage(tab.id, {
        action: 'configUpdated',
        config: updatedConfig
      }).catch(err => {
        // Tab might not have content script or be a special page
      });
    });
  });
}

/**
 * Initialize extension
 */
chrome.runtime.onInstalled.addListener(() => {
  console.log('[Netreq Background] Extension installed/updated');
});
