/**
 * Netreq Extension - Injected Script
 * This script runs in the page context to intercept fetch and XHR
 */

(function() {
  console.log('[Netreq Injected] Script loaded');
  
  let config = {
    enabled: false,
    sourcePrefix: '',
    targetUrl: ''
  };
  
  // Listen for config updates from content script
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.data.type === 'NETREQ_CONFIG_UPDATE') {
      config = event.data.config;
      console.log('[Netreq Injected] Config updated:', config);
    }
  });
  
  /**
   * Helper function to get redirect URL
   */
  function getRedirectUrl(originalUrl) {
    if (!config.enabled || !config.sourcePrefix || !config.targetUrl) {
      return null;
    }
    
    const urlStr = String(originalUrl);
    
    if (urlStr.includes(config.sourcePrefix)) {
      // Handle URLs with sourcePrefix anywhere (not just at start)
      const idx = urlStr.indexOf(config.sourcePrefix);
      const endpoint = urlStr.substring(idx + config.sourcePrefix.length);
      let newUrl = config.targetUrl;
      
      if (!newUrl.endsWith('/') && endpoint && !endpoint.startsWith('/')) {
        newUrl += '/';
      }
      newUrl += endpoint;
      
      console.log('[Netreq Injected] ✓ REDIRECTING:', urlStr, '→', newUrl);
      return newUrl;
    }
    
    return null;
  }
  
  /**
   * Intercept fetch
   */
  const originalFetch = window.fetch;
  window.fetch = function(...args) {
    if (!config.enabled || !config.sourcePrefix || !config.targetUrl) {
      return originalFetch.apply(this, args);
    }
    
    try {
      let url = args[0];
      
      // Handle Request object
      if (url instanceof Request) {
        url = url.url;
      }
      
      url = String(url);
      
      const redirectUrl = getRedirectUrl(url);
      
      if (redirectUrl) {
        // Replace URL in args
        if (args[0] instanceof Request) {
          const req = args[0];
          const newReq = new Request(redirectUrl, {
            method: req.method,
            headers: req.headers,
            body: req.body,
            mode: req.mode,
            credentials: req.credentials,
            cache: req.cache,
            redirect: req.redirect,
            referrer: req.referrer,
            integrity: req.integrity
          });
          args[0] = newReq;
        } else {
          args[0] = redirectUrl;
        }
        console.log('[Netreq Injected] Fetch redirected successfully');
      }
    } catch (e) {
      console.error('[Netreq Injected] Fetch error:', e);
    }
    
    return originalFetch.apply(this, args);
  };
  
  /**
   * Intercept XMLHttpRequest.open
   */
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    if (!config.enabled || !config.sourcePrefix || !config.targetUrl) {
      return originalOpen.apply(this, [method, url, ...rest]);
    }
    
    try {
      const urlStr = String(url);
      const redirectUrl = getRedirectUrl(urlStr);
      
      if (redirectUrl) {
        console.log('[Netreq Injected] XHR redirected:', method, urlStr, '→', redirectUrl);
        return originalOpen.apply(this, [method, redirectUrl, ...rest]);
      }
    } catch (e) {
      console.error('[Netreq Injected] XHR error:', e);
    }
    
    return originalOpen.apply(this, [method, url, ...rest]);
  };
  
  console.log('[Netreq Injected] Fetch and XHR interceptors installed');
  
  // Request initial config from content script
  window.postMessage({ type: 'NETREQ_REQUEST_CONFIG' }, '*');
})();
