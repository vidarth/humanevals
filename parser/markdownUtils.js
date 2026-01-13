/**
 * Utility functions for markdown processing
 */

/**
 * Strip markdown formatting and return plain text
 * @param {string} markdown - The markdown string to strip
 * @returns {string} - Plain text without markdown formatting
 */
export function stripMarkdown(markdown) {
  if (!markdown) return '';
  
  let text = markdown;
  
  // Remove horizontal rules
  text = text.replace(/^[\*\-_]{3,}\s*$/gm, '');
  
  // Remove headers (### Header -> Header)
  text = text.replace(/^#{1,6}\s+(.+)$/gm, '$1');
  
  // Remove bold/italic (***text***, **text**, *text*, ___text___, __text__, _text_)
  text = text.replace(/\*\*\*(.+?)\*\*\*/g, '$1');
  text = text.replace(/\*\*(.+?)\*\*/g, '$1');
  text = text.replace(/\*(.+?)\*/g, '$1');
  text = text.replace(/___(.+?)___/g, '$1');
  text = text.replace(/__(.+?)__/g, '$1');
  text = text.replace(/_(.+?)_/g, '$1');
  
  // Remove inline code (`code`)
  text = text.replace(/`([^`]+)`/g, '$1');
  
  // Remove code blocks (```code```)
  text = text.replace(/```[\s\S]*?```/g, '');
  
  // Remove markdown links [text](url) -> text
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  
  // Remove reference-style links [text][ref]
  text = text.replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1');
  
  // Remove images ![alt](url)
  text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');
  
  // Remove bullet points (* item, - item, + item)
  text = text.replace(/^[\*\-\+]\s+/gm, '');
  
  // Remove numbered lists (1. item)
  text = text.replace(/^\d+\.\s+/gm, '');
  
  // Remove blockquotes (> text)
  text = text.replace(/^>\s+/gm, '');
  
  // Remove multiple consecutive newlines
  text = text.replace(/\n{3,}/g, '\n\n');
  
  // Trim whitespace
  text = text.trim();
  
  return text;
}

/**
 * Check if text contains markdown links
 * @param {string} text - Text to check
 * @returns {boolean}
 */
export function containsLinks(text) {
  if (!text) return false;
  
  // Check for markdown links [text](url)
  const markdownLinkPattern = /\[([^\]]+)\]\(([^)]+)\)/;
  
  // Check for bare URLs
  const urlPattern = /https?:\/\/[^\s)>\]]+/;
  
  return markdownLinkPattern.test(text) || urlPattern.test(text);
}

/**
 * Check if text contains lists (bullet or numbered)
 * @param {string} text - Text to check
 * @returns {boolean}
 */
export function containsLists(text) {
  if (!text) return false;
  
  // Check for bullet points
  const bulletPattern = /^[\*\-\+]\s+/m;
  
  // Check for numbered lists
  const numberedPattern = /^\d+\.\s+/m;
  
  return bulletPattern.test(text) || numberedPattern.test(text);
}

/**
 * Extract all URLs from text
 * @param {string} text - Text to extract URLs from
 * @returns {string[]} - Array of URLs found
 */
export function extractUrls(text) {
  if (!text) return [];
  
  const urlPattern = /https?:\/\/[^\s)>\]]+/g;
  const matches = text.match(urlPattern);
  
  return matches || [];
}
