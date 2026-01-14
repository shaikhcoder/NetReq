/**
 * Netreq Extension - Content Script
 * Loads injected.js file to intercept fetch and XHR at page level
 * Also acts as bridge to communicate with background service worker
 */

console.log('[Netreq Content] Starting...');

let config = {
  enabled: false,
  sourcePrefix: '',
  targetUrl: ''
};

// Store captured network URLs for this tab
const capturedNetworkUrls = new Set();

// Load configuration from storage
chrome.storage.local.get(['netreqConfig'], (result) => {
  if (result.netreqConfig) {
    config = result.netreqConfig;
    console.log('[Netreq Content] Config loaded:', config);
    injectScript();
  } else {
    console.log('[Netreq Content] No config found yet');
    injectScript();
  }
});

// Listen for config updates from background
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('[Netreq Content] Message received:', request.action);
  
  if (request.action === 'configUpdated') {
    config = request.config;
    console.log('[Netreq Content] Config updated:', config);
    // Notify injected script of config change
    window.postMessage({
      type: 'NETREQ_CONFIG_UPDATE',
      config: config
    }, '*');
    sendResponse({ success: true });
  } else if (request.action === 'getNetworkUrls') {
    // Get captured URLs directly from injected script's window object
    console.log('[Netreq Content] Getting network URLs...');
    
    // Access URLs captured by injected.js
    const capturedUrls = window.NETREQ_CAPTURED_URLS ? Array.from(window.NETREQ_CAPTURED_URLS) : [];
    console.log('[Netreq Content] Captured URLs from injected.js:', capturedUrls);
    
    // Also request from injected script to ensure we have the latest
    window.postMessage({ type: 'NETREQ_GET_URLS' }, '*');
    
    // Combine with any already captured URLs
    const allUrls = capturedUrls.length > 0 ? capturedUrls : Array.from(capturedNetworkUrls);
    console.log('[Netreq Content] Sending URLs:', allUrls);
    sendResponse({ urls: allUrls });
    return true;
  }
});

// Listen for messages from injected script
window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  
  if (event.data.type === 'NETREQ_URL_CAPTURED') {
    // Add captured URL
    capturedNetworkUrls.add(event.data.url);
    console.log('[Netreq Content] URL captured:', event.data.url);
  } else if (event.data.type === 'NETREQ_URLS_RESPONSE') {
    // Injected script sending all captured URLs
    if (event.data.urls) {
      event.data.urls.forEach(url => capturedNetworkUrls.add(url));
      console.log('[Netreq Content] Received URLs from injected script:', event.data.urls);
    }
  } else if (event.data.type === 'NETREQ_RECORD_REQUEST') {
    // Relay recorded request to background script
    console.log('[Netreq Content] Recording request via background:', event.data.record);
    chrome.runtime.sendMessage({
      action: 'recordRequest',
      record: event.data.record
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('[Netreq Content] Error recording request:', chrome.runtime.lastError);
      } else if (response && response.success) {
        console.log('[Netreq Content] Request recorded successfully');
      }
    });
  }
});

/**
 * Inject the external interception script into the page context
 */
function injectScript() {
  try {
    const script = document.createElement('script');
    script.src = chrome.runtime.getURL('injected.js');
    script.onload = function() {
      console.log('[Netreq Content] Injected script loaded successfully');
      this.remove();
      // Send config to injected script
      notifyInjectedScript();
    };
    script.onerror = function() {
      console.error('[Netreq Content] Failed to load injected script');
      this.remove();
    };
    
    // Insert at document start
    if (document.documentElement) {
      document.documentElement.insertBefore(script, document.documentElement.firstChild);
    } else {
      document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.insertBefore(script, document.documentElement.firstChild);
      });
    }
  } catch (e) {
    console.error('[Netreq Content] Error injecting script:', e);
  }
}

/**
 * Notify injected script of current config
 */
function notifyInjectedScript() {
  window.postMessage({
    type: 'NETREQ_CONFIG_UPDATE',
    config: config
  }, '*');
}

console.log('[Netreq Content] Ready');
