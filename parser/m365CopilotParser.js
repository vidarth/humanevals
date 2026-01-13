/**
 * M365 Copilot Blob Parser
 * Parses raw text blobs from M365 Copilot into structured JSON
 */

import { stripMarkdown, containsLinks, containsLists } from './markdownUtils.js';

/**
 * Parse M365 Copilot blob or URL into structured JSON
 * @param {string} input - Raw blob or URL string
 * @returns {object} - Parsed JSON object matching schema
 */
export function parseM365CopilotInput(input) {
  if (!input || typeof input !== 'string') {
    return createEmptyResult();
  }
  
  const trimmedInput = input.trim();
  
  // Check if input is URL-only
  if (isUrlOnly(trimmedInput)) {
    return parseUrlOnly(trimmedInput);
  }
  
  // Parse as full blob
  return parseFullBlob(trimmedInput);
}

/**
 * Check if input is just a URL (no blob content)
 * @param {string} input - Input string
 * @returns {boolean}
 */
function isUrlOnly(input) {
  // Simple URL check - starts with http(s) and no significant newlines
  const lines = input.split('\n').filter(line => line.trim().length > 0);
  
  if (lines.length === 1) {
    return /^https?:\/\//.test(input.trim());
  }
  
  return false;
}

/**
 * Parse URL-only input
 * @param {string} url - URL string
 * @returns {object}
 */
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

/**
 * Parse full blob with prompt and response
 * @param {string} blob - Full blob string
 * @returns {object}
 */
function parseFullBlob(blob) {
  // Extract components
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

/**
 * Extract the M365 Copilot deep link from the blob
 * @param {string} blob - Full blob string
 * @returns {string|null}
 */
function extractCopilotLink(blob) {
  // Pattern: [text](https://m365.cloud.microsoft/chat/...)
  const linkPattern = /\[.*?\]\((https:\/\/m365\.cloud\.microsoft\/chat\/[^)]+)\)/;
  const match = blob.match(linkPattern);
  
  if (match && match[1]) {
    return match[1];
  }
  
  // Also check for bare M365 URLs
  const bareUrlPattern = /(https:\/\/m365\.cloud\.microsoft\/chat\/[^\s)>\]]+)/;
  const bareMatch = blob.match(bareUrlPattern);
  
  return bareMatch ? bareMatch[1] : null;
}

/**
 * Extract the prompt title from the header
 * @param {string} blob - Full blob string
 * @returns {string|null}
 */
function extractPromptTitle(blob) {
  // Pattern: **Prompt [Title text | Try in Copilot Chat](url)**
  // We want to extract "Title text" (before the pipe)
  const titlePattern = /\*\*Prompt \[([^\|\]]+)/;
  const match = blob.match(titlePattern);
  
  if (match && match[1]) {
    return match[1].trim();
  }
  
  return null;
}

/**
 * Extract the user's prompt text
 * @param {string} blob - Full blob string
 * @returns {string}
 */
function extractPromptText(blob) {
  // Find the header line ending with **
  // Then get text until **Response**
  
  const lines = blob.split('\n');
  let promptLines = [];
  let foundHeader = false;
  let foundResponse = false;
  
  for (const line of lines) {
    // Check if this is the header line (starts with **Prompt)
    if (line.trim().startsWith('**Prompt [')) {
      foundHeader = true;
      continue;
    }
    
    // Check if we've hit the response section
    if (line.trim() === '**Response**' || line.trim().startsWith('**Response**')) {
      foundResponse = true;
      break;
    }
    
    // Collect prompt lines after header, before response
    if (foundHeader && !foundResponse) {
      promptLines.push(line);
    }
  }
  
  // If no header found, try alternative: everything before **Response**
  if (!foundHeader) {
    const responseIndex = blob.indexOf('**Response**');
    if (responseIndex > 0) {
      // Get text before response, remove any markdown link header
      let beforeResponse = blob.substring(0, responseIndex);
      // Remove the prompt header line if present
      beforeResponse = beforeResponse.replace(/\*\*Prompt \[.*?\]\(.*?\)\*\*\s*/s, '');
      return beforeResponse.trim();
    }
  }
  
  return promptLines.join('\n').trim();
}

/**
 * Extract the response section
 * @param {string} blob - Full blob string
 * @returns {object} - { responseMarkdown, responseText }
 */
function extractResponse(blob) {
  // Find **Response** and get everything after it
  const responseMarker = '**Response**';
  const responseIndex = blob.indexOf(responseMarker);
  
  if (responseIndex === -1) {
    return {
      responseMarkdown: '',
      responseText: ''
    };
  }
  
  // Get everything after **Response**
  let responseMarkdown = blob.substring(responseIndex + responseMarker.length).trim();
  
  // Strip the trailing separator if present (e.g., ------)
  responseMarkdown = responseMarkdown.replace(/\n-{3,}\s*$/, '').trim();
  
  // Create plain text version
  const responseText = stripMarkdown(responseMarkdown);
  
  return {
    responseMarkdown,
    responseText
  };
}

/**
 * Create empty result object
 * @returns {object}
 */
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

/**
 * Validate parsed result
 * @param {object} result - Parsed result object
 * @returns {boolean}
 */
export function isValidResult(result) {
  return result && (
    result.copilot_link ||
    result.prompt_text ||
    result.response_markdown
  );
}
