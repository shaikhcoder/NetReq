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

// Store request records (last 100)
let requestRecords = [];
const MAX_RECORDS = 100;

// Track if config has been loaded
let configLoaded = false;

console.log('[Netreq Background] Starting service worker...');

// Load configuration from storage on startup
chrome.storage.local.get(['netreqConfig'], (result) => {
  if (result.netreqConfig) {
    config = result.netreqConfig;
    console.log('[Netreq Background] Configuration loaded from storage:', config);
  } else {
    console.log('[Netreq Background] No configuration found, using defaults');
  }
  configLoaded = true;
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
    // Ensure config is loaded before responding
    if (!configLoaded) {
      chrome.storage.local.get(['netreqConfig'], (result) => {
        if (result.netreqConfig) {
          config = result.netreqConfig;
          console.log('[Netreq Background] Config loaded on-demand:', config);
        }
        configLoaded = true;
        console.log('[Netreq Background] Sending config:', config);
        sendResponse(config);
      });
      return true; // Keep the message channel open for async response
    } else {
      console.log('[Netreq Background] Sending cached config:', config);
      sendResponse(config);
    }
  } else if (request.action === 'getNetworkUrls') {
    // Get captured network URLs from the active tab
    console.log('[Netreq Background] Fetching network URLs...');
    
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs.length === 0) {
        console.log('[Netreq Background] No active tab found');
        sendResponse({ urls: [] });
        return;
      }

      const activeTab = tabs[0];
      console.log('[Netreq Background] Getting network URLs for tab:', activeTab.id, activeTab.url);

      // Send message to content script to get network URLs
      chrome.tabs.sendMessage(
        activeTab.id,
        { action: 'getNetworkUrls' },
        (response) => {
          if (chrome.runtime.lastError) {
            console.error('[Netreq Background] Error getting network URLs:', chrome.runtime.lastError);
            sendResponse({ urls: [] });
          } else if (response) {
            console.log('[Netreq Background] Network URLs received:', response.urls || []);
            sendResponse({ urls: response.urls || [] });
          } else {
            console.log('[Netreq Background] No response from content script');
            sendResponse({ urls: [] });
          }
        }
      );
    });
    return true; // Keep the message channel open for async response
  } else if (request.action === 'recordRequest') {
    // Record a redirected request
    console.log('[Netreq Background] Recording request:', request.record);
    
    const record = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      timestamp: request.record.timestamp || Date.now(),
      sourceUrl: request.record.sourceUrl,
      targetUrl: request.record.targetUrl,
      method: request.record.method || 'GET',
      status: request.record.status || 0,
      headers: request.record.headers || {},
      payload: request.record.payload || null,
      response: request.record.response || null,
      size: request.record.size || 0
    };

    requestRecords.unshift(record); // Add to beginning
    
    // Keep only last 100 records
    if (requestRecords.length > MAX_RECORDS) {
      requestRecords = requestRecords.slice(0, MAX_RECORDS);
    }

    // Save to storage
    chrome.storage.local.set({ netreqRecords: requestRecords }, () => {
      console.log('[Netreq Background] Record saved. Total records:', requestRecords.length);
      sendResponse({ success: true });
    });
    return true; // Keep message channel open
  } else if (request.action === 'getRecords') {
    // Return all stored records
    chrome.storage.local.get(['netreqRecords'], (result) => {
      const records = result.netreqRecords || [];
      console.log('[Netreq Background] Sending records:', records.length);
      sendResponse({ records });
    });
    return true; // Keep message channel open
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
