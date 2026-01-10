// Background service worker for EvalPlugin

console.log('EvalPlugin background script loaded');

// Enable side panel by default when extension is installed
chrome.runtime.onInstalled.addListener(() => {
  console.log('Extension installed, setting default side panel options');
  chrome.sidePanel.setOptions({
    path: 'sidepanel/sidepanel.html',
    enabled: true
  });
});

// Also enable side panel on startup
chrome.runtime.onStartup.addListener(() => {
  console.log('Extension started');
});
