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
  
  // Store unique network URLs - GLOBALLY ACCESSIBLE
  window.NETREQ_CAPTURED_URLS = new Set();
  
  // Listen for config updates from content script
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    
    if (event.data.type === 'NETREQ_CONFIG_UPDATE') {
      config = event.data.config;
      console.log('[Netreq Injected] Config updated:', config);
    } else if (event.data.type === 'NETREQ_GET_URLS') {
      // Send captured URLs back to content script
      console.log('[Netreq Injected] Sending URLs:', Array.from(window.NETREQ_CAPTURED_URLS));
      window.postMessage({
        type: 'NETREQ_URLS_RESPONSE',
        urls: Array.from(window.NETREQ_CAPTURED_URLS)
      }, '*');
    }
  });
  
  /**
   * Capture network URL (called on any fetch/XHR)
   */
  function captureUrl(url) {
    try {
      const urlStr = String(url);
      // Only capture valid http/https URLs
      if (urlStr.startsWith('http://') || urlStr.startsWith('https://')) {
        window.NETREQ_CAPTURED_URLS.add(urlStr);
        console.log('[Netreq Injected] Captured URL:', urlStr);
        // Notify content script of new URL
        window.postMessage({
          type: 'NETREQ_URL_CAPTURED',
          url: urlStr
        }, '*');
      }
    } catch (e) {
      console.error('[Netreq Injected] Error capturing URL:', e);
    }
  }
  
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
      
      console.log('[Netreq Injected] REDIRECTING:', urlStr, '→', newUrl);
      return newUrl;
    }
    
    return null;
  }
  
  /**
   * Record request to background script
   */
  function recordRequest(sourceUrl, targetUrl, method, headers, payload) {
    try {
      window.postMessage({
        type: 'NETREQ_RECORD_REQUEST',
        record: {
          sourceUrl: sourceUrl,
          targetUrl: targetUrl,
          method: method,
          headers: headers,
          payload: payload,
          timestamp: Date.now()
        }
      }, '*');
    } catch (e) {
      console.error('[Netreq Injected] Error recording request:', e);
    }
  }

  /**
   * Extract headers from Request object
   */
  function extractHeaders(requestOrHeaders) {
    const headerObj = {};
    try {
      if (requestOrHeaders && requestOrHeaders.headers) {
        requestOrHeaders.headers.forEach((value, name) => {
          headerObj[name] = value;
        });
      }
    } catch (e) {
      console.warn('[Netreq Injected] Could not extract headers:', e);
    }
    return headerObj;
  }

  /**
   * Extract payload from Request object
   */
  async function extractPayload(request) {
    try {
      if (!request.body) return null;
      
      // Clone the request to avoid consuming the body
      const cloned = request.clone();
      const text = await cloned.text();
      
      // Try to parse as JSON
      if (text) {
        try {
          return JSON.parse(text);
        } catch {
          return text.substring(0, 500); // First 500 chars if not JSON
        }
      }
    } catch (e) {
      console.warn('[Netreq Injected] Could not extract payload:', e);
    }
    return null;
  }

  /**
   * Intercept fetch
   */
  const originalFetch = window.fetch;
  window.fetch = function(...args) {
    try {
      let url = args[0];
      let method = 'GET';
      let headers = {};
      let payload = null;
      
      // Extract method and headers from options
      if (args[1] && typeof args[1] === 'object') {
        method = args[1].method || 'GET';
        headers = args[1].headers || {};
        if (args[1].body) {
          try {
            payload = JSON.parse(args[1].body);
          } catch {
            payload = args[1].body;
          }
        }
      }
      
      // Handle Request object
      if (url instanceof Request) {
        method = url.method || 'GET';
        headers = extractHeaders(url);
        url = url.url;
      }
      
      url = String(url);
      
      // ALWAYS capture the URL
      captureUrl(url);
      
      if (config.enabled && config.sourcePrefix && config.targetUrl) {
        const redirectUrl = getRedirectUrl(url);
        
        if (redirectUrl) {
          // Record the redirect
          recordRequest(url, redirectUrl, method, headers, payload);
          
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
    try {
      const urlStr = String(url);
      
      // ALWAYS capture the URL
      captureUrl(urlStr);
      
      // Store original method for later use in send
      this._netreq_method = method || 'GET';
      this._netreq_originalUrl = urlStr;
      
      if (config.enabled && config.sourcePrefix && config.targetUrl) {
        const redirectUrl = getRedirectUrl(urlStr);
        
        if (redirectUrl) {
          console.log('[Netreq Injected] XHR redirected:', method, urlStr, '→', redirectUrl);
          
          // Store both URLs for recording
          this._netreq_targetUrl = redirectUrl;
          
          return originalOpen.apply(this, [method, redirectUrl, ...rest]);
        }
      }
    } catch (e) {
      console.error('[Netreq Injected] XHR error:', e);
    }
    
    return originalOpen.apply(this, [method, url, ...rest]);
  };
  
  /**
   * Intercept XMLHttpRequest.send
   */
  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function(body) {
    try {
      // Record if this was a redirect
      if (this._netreq_targetUrl && config.enabled) {
        const headers = {};
        
        // Try to extract headers (limited due to CORS)
        // Most XHR headers can't be read, so we'll just capture what we set
        if (this._requestHeaders) {
          Object.assign(headers, this._requestHeaders);
        }
        
        let payload = null;
        if (body) {
          try {
            payload = JSON.parse(body);
          } catch {
            payload = String(body).substring(0, 500);
          }
        }
        
        recordRequest(
          this._netreq_originalUrl,
          this._netreq_targetUrl,
          this._netreq_method,
          headers,
          payload
        );
      }
    } catch (e) {
      console.error('[Netreq Injected] XHR send error:', e);
    }
    
    return originalSend.apply(this, [body]);
  };
  
  console.log('[Netreq Injected] Fetch and XHR interceptors installed');
  console.log('[Netreq Injected] Ready to capture network URLs');
  
  // Request initial config from content script
  window.postMessage({ type: 'NETREQ_REQUEST_CONFIG' }, '*');
})();
