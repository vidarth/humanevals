/**
 * Popup script for EvalPlugin
 * Entry point with 3 options: Create Eval, Evaluate Existing, My Prompts
 */

document.addEventListener('DOMContentLoaded', () => {
  const linkInput = document.getElementById('linkInput');
  const createEvalBtn = document.getElementById('createEvalBtn');
  const evaluateExistingCard = document.getElementById('evaluateExistingCard');
  const myPromptsCard = document.getElementById('myPromptsCard');
  const errorMsg = document.getElementById('errorMsg');
  const statusMsg = document.getElementById('statusMsg');

  // Focus input on popup open
  linkInput.focus();

  // Option 1: Create New Eval
  createEvalBtn.addEventListener('click', handleCreateEval);
  
  // Handle Ctrl+Enter in textarea
  linkInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleCreateEval();
    }
  });

  // Option 2: Evaluate Existing Prompts
  evaluateExistingCard.addEventListener('click', handleEvaluateExisting);

  // Option 3: My Prompts
  myPromptsCard.addEventListener('click', handleMyPrompts);

  // Clear messages on input
  linkInput.addEventListener('input', () => {
    hideError();
    hideStatus();
  });

  /**
   * Handle Create New Eval flow
   */
  async function handleCreateEval() {
    const input = linkInput.value.trim();
    
    if (!input) {
      showError('Please paste a URL or conversation');
      linkInput.focus();
      return;
    }

    try {
      // Parse the input
      const parsed = parseM365CopilotInput(input);
      
      console.log('[EvalPlugin] Parsed data:', parsed);
      console.log('[EvalPlugin] Prompt text:', parsed.prompt_text);
      console.log('[EvalPlugin] Response length:', parsed.response_markdown?.length || 0);
      
      // Store parsed data FIRST, then set view mode
      // This ensures data is available before sidepanel reads it
      await chrome.storage.local.set({ 
        parsedData: parsed,
        timestamp: Date.now()
      });
      
      // Small delay to ensure storage is committed
      await new Promise(resolve => setTimeout(resolve, 50));
      
      // Now set viewMode (this triggers the sidepanel if already open)
      await chrome.storage.local.set({ 
        viewMode: 'create_eval'
      });
      
      // Get current window and open side panel
      const currentWindow = await chrome.windows.getCurrent();
      await chrome.sidePanel.open({ windowId: currentWindow.id });
      
      // Close popup
      window.close();
      
    } catch (error) {
      console.error('Error:', error);
      showError('Failed: ' + error.message);
    }
  }

  /**
   * Handle Evaluate Existing Prompts flow
   */
  async function handleEvaluateExisting() {
    try {
      await chrome.storage.local.set({ viewMode: 'evaluate_existing' });
      
      const currentWindow = await chrome.windows.getCurrent();
      await chrome.sidePanel.open({ windowId: currentWindow.id });
      
      window.close();
    } catch (error) {
      console.error('Error:', error);
      showError('Failed to open');
    }
  }

  /**
   * Handle My Prompts flow
   */
  async function handleMyPrompts() {
    try {
      await chrome.storage.local.set({ viewMode: 'my_prompts' });
      
      const currentWindow = await chrome.windows.getCurrent();
      await chrome.sidePanel.open({ windowId: currentWindow.id });
      
      window.close();
    } catch (error) {
      console.error('Error:', error);
      showError('Failed to open');
    }
  }

  function showError(message) {
    errorMsg.textContent = message;
    errorMsg.classList.remove('hidden');
  }

  function hideError() {
    errorMsg.classList.add('hidden');
  }

  function showStatus(message) {
    statusMsg.textContent = message;
    statusMsg.classList.remove('hidden');
  }

  function hideStatus() {
    statusMsg.classList.add('hidden');
  }
});

// ============================================
// INLINE PARSER
// ============================================

function parseM365CopilotInput(input) {
  if (!input || typeof input !== 'string') {
    return createEmptyResult();
  }
  
  const trimmedInput = input.trim();
  
  if (isUrlOnly(trimmedInput)) {
    return parseUrlOnly(trimmedInput);
  }
  
  return parseFullBlob(trimmedInput);
}

function isUrlOnly(input) {
  const lines = input.split('\n').filter(line => line.trim().length > 0);
  if (lines.length === 1) {
    return /^https?:\/\//.test(input.trim());
  }
  return false;
}

function parseUrlOnly(url) {
  const isM365Link = url.includes('m365.cloud.microsoft/chat');
  
  return {
    copilot_link: isM365Link ? url : null,
    prompt_title: null,
    prompt_text: '',
    response_text: '',
    response_markdown: '',
    metadata: {
      source: 'm365_copilot',
      contains_links: false,
      contains_lists: false,
      input_type: 'url_only'
    }
  };
}

function parseFullBlob(blob) {
  const copilotLink = extractCopilotLink(blob);
  const promptTitle = extractPromptTitle(blob);
  const promptText = extractPromptText(blob);
  const { responseMarkdown, responseText } = extractResponse(blob);
  
  return {
    copilot_link: copilotLink,
    prompt_title: promptTitle,
    prompt_text: promptText,
    response_text: responseText,
    response_markdown: responseMarkdown,
    metadata: {
      source: 'm365_copilot',
      contains_links: containsLinks(responseMarkdown),
      contains_lists: containsLists(responseMarkdown),
      input_type: 'full_blob'
    }
  };
}

function extractCopilotLink(blob) {
  const linkPattern = /\[.*?\]\((https:\/\/m365\.cloud\.microsoft\/chat\/[^)]+)\)/;
  const match = blob.match(linkPattern);
  
  if (match && match[1]) {
    return match[1];
  }
  
  const bareUrlPattern = /(https:\/\/m365\.cloud\.microsoft\/chat\/[^\s)>\]]+)/;
  const bareMatch = blob.match(bareUrlPattern);
  
  return bareMatch ? bareMatch[1] : null;
}

function extractPromptTitle(blob) {
  const titlePattern = /\*\*Prompt \[([^\|\]]+)/;
  const match = blob.match(titlePattern);
  
  if (match && match[1]) {
    return match[1].trim();
  }
  
  return null;
}

function extractPromptText(blob) {
  const lines = blob.split('\n');
  let promptLines = [];
  let foundHeader = false;
  let foundResponse = false;
  
  for (const line of lines) {
    if (line.trim().startsWith('**Prompt [')) {
      foundHeader = true;
      continue;
    }
    
    if (line.trim() === '**Response**' || line.trim().startsWith('**Response**')) {
      foundResponse = true;
      break;
    }
    
    if (foundHeader && !foundResponse) {
      promptLines.push(line);
    }
  }
  
  if (!foundHeader) {
    const responseIndex = blob.indexOf('**Response**');
    if (responseIndex > 0) {
      let beforeResponse = blob.substring(0, responseIndex);
      beforeResponse = beforeResponse.replace(/\*\*Prompt \[.*?\]\(.*?\)\*\*\s*/s, '');
      return beforeResponse.trim();
    }
  }
  
  return promptLines.join('\n').trim();
}

function extractResponse(blob) {
  const responseMarker = '**Response**';
  const responseIndex = blob.indexOf(responseMarker);
  
  if (responseIndex === -1) {
    return { responseMarkdown: '', responseText: '' };
  }
  
  let responseMarkdown = blob.substring(responseIndex + responseMarker.length).trim();
  responseMarkdown = responseMarkdown.replace(/\n-{3,}\s*$/, '').trim();
  
  const responseText = stripMarkdown(responseMarkdown);
  
  return { responseMarkdown, responseText };
}

function stripMarkdown(markdown) {
  if (!markdown) return '';
  
  let text = markdown;
  text = text.replace(/^[\*\-_]{3,}\s*$/gm, '');
  text = text.replace(/^#{1,6}\s+(.+)$/gm, '$1');
  text = text.replace(/\*\*\*(.+?)\*\*\*/g, '$1');
  text = text.replace(/\*\*(.+?)\*\*/g, '$1');
  text = text.replace(/\*(.+?)\*/g, '$1');
  text = text.replace(/___(.+?)___/g, '$1');
  text = text.replace(/__(.+?)__/g, '$1');
  text = text.replace(/_(.+?)_/g, '$1');
  text = text.replace(/`([^`]+)`/g, '$1');
  text = text.replace(/```[\s\S]*?```/g, '');
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  text = text.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');
  text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');
  text = text.replace(/^[\*\-\+]\s+/gm, '');
  text = text.replace(/^\d+\.\s+/gm, '');
  text = text.replace(/^>\s+/gm, '');
  text = text.replace(/\n{3,}/g, '\n\n');
  
  return text.trim();
}

function containsLinks(text) {
  if (!text) return false;
  const markdownLinkPattern = /\[([^\]]+)\]\(([^)]+)\)/;
  const urlPattern = /https?:\/\/[^\s)>\]]+/;
  return markdownLinkPattern.test(text) || urlPattern.test(text);
}

function containsLists(text) {
  if (!text) return false;
  const bulletPattern = /^[\*\-\+]\s+/m;
  const numberedPattern = /^\d+\.\s+/m;
  return bulletPattern.test(text) || numberedPattern.test(text);
}

function createEmptyResult() {
  return {
    copilot_link: null,
    prompt_title: null,
    prompt_text: '',
    response_text: '',
    response_markdown: '',
    metadata: {
      source: 'm365_copilot',
      contains_links: false,
      contains_lists: false,
      input_type: 'empty'
    }
  };
}
