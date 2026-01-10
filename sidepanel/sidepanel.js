// Update page info when side panel loads
document.addEventListener('DOMContentLoaded', () => {
  updatePageInfo();
  
  // Listen for tab changes to update info
  chrome.tabs.onActivated.addListener(updatePageInfo);
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete') {
      updatePageInfo();
    }
  });
});

async function updatePageInfo() {
  const pageTitle = document.getElementById('pageTitle');
  const pageUrl = document.getElementById('pageUrl');
  
  try {
    // Get the current active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (tab) {
      pageTitle.textContent = tab.title || 'No title';
      pageUrl.textContent = tab.url || 'No URL';
    } else {
      pageTitle.textContent = 'No active tab';
      pageUrl.textContent = '-';
    }
  } catch (error) {
    console.error('Error getting tab info:', error);
    pageTitle.textContent = 'Error loading page info';
    pageUrl.textContent = error.message;
  }
}

// Listen for messages from background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'pageUpdated') {
    updatePageInfo();
  }
});
