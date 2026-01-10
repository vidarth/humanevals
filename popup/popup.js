document.addEventListener('DOMContentLoaded', () => {
  const urlInput = document.getElementById('urlInput');
  const openBtn = document.getElementById('openBtn');
  const errorMsg = document.getElementById('errorMsg');

  // Focus input on popup open
  urlInput.focus();

  // Handle button click
  openBtn.addEventListener('click', handleOpen);

  // Handle Enter key
  urlInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      handleOpen();
    }
  });

  // Clear error on input
  urlInput.addEventListener('input', () => {
    hideError();
  });

  async function handleOpen() {
    const url = urlInput.value.trim();
    
    if (!url) {
      showError('Please enter a URL');
      return;
    }

    // Add https:// if no protocol specified
    let finalUrl = url;
    if (!url.match(/^https?:\/\//i)) {
      finalUrl = 'https://' + url;
    }

    // Validate URL
    if (!isValidUrl(finalUrl)) {
      showError('Please enter a valid URL');
      return;
    }

    try {
      // Get current window first
      const currentWindow = await chrome.windows.getCurrent();
      
      // Store the URL to open (for the background script to handle)
      await chrome.storage.local.set({ pendingUrl: finalUrl });
      
      // Create tab first (this is fast)
      const tabPromise = chrome.tabs.create({ url: finalUrl });
      
      // Open side panel (while we still have user gesture context)
      const panelPromise = chrome.sidePanel.open({ windowId: currentWindow.id });
      
      // Wait for both
      await Promise.all([tabPromise, panelPromise]);
      
      // Close popup
      window.close();
    } catch (error) {
      console.error('Error:', error);
      showError('Failed to open: ' + error.message);
    }
  }

  function isValidUrl(string) {
    try {
      const url = new URL(string);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch (_) {
      return false;
    }
  }

  function showError(message) {
    errorMsg.textContent = message;
    errorMsg.classList.remove('hidden');
  }

  function hideError() {
    errorMsg.classList.add('hidden');
  }
});
