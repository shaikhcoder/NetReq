/**
 * Netreq Extension - Content Script
 * Loads injected.js file to intercept fetch and XHR at page level
 */

console.log('[Netreq Content] Starting...');

let config = {
  enabled: false,
  sourcePrefix: '',
  targetUrl: ''
};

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

// Listen for config updates
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'configUpdated') {
    config = request.config;
    console.log('[Netreq Content] Config updated:', config);
    // Notify injected script of config change
    window.postMessage({
      type: 'NETREQ_CONFIG_UPDATE',
      config: config
    }, '*');
    sendResponse({ success: true });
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
