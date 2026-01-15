/**
 * Side Panel script for EvalPlugin
 * Handles 3 main flows: Create Eval, Evaluate Existing, My Prompts
 * Uses Power Platform / Dataverse for persistent storage
 */

// State management
const AppState = {
  currentView: null,
  parsedData: null,
  selectedDimensions: new Set(),
  currentPromptId: null,
  currentUserName: '',
  evaluationScores: {},
  evaluationComments: {},
  isAuthenticated: false,
  isLoading: false
};

document.addEventListener('DOMContentLoaded', () => {
  initializeApp();
  
  // Listen for storage changes from popup
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local') {
      // Handle viewMode changes
      if (changes.viewMode && changes.viewMode.newValue) {
        handleViewModeChange(changes.viewMode.newValue);
      }
      // Also re-check if parsedData changes (for create_eval flow)
      if (changes.parsedData && changes.parsedData.newValue) {
        AppState.parsedData = changes.parsedData.newValue;
      }
    }
  });
  
  setupEventListeners();
});

/**
 * Initialize the app - check auth status and load UI
 */
async function initializeApp() {
  showLoading(true, 'Initializing...');
  
  try {
    // Check if user is already authenticated
    const isAuth = await AuthService.isAuthenticated();
    AppState.isAuthenticated = isAuth;
    
    if (isAuth) {
      const user = AuthService.getCurrentUser();
      updateAuthUI(true, user);
      await loadInitialView();
    } else {
      updateAuthUI(false);
      showAuthRequired(true);
    }
  } catch (error) {
    console.error('Error initializing app:', error);
    updateAuthUI(false);
    showAuthRequired(true);
  } finally {
    showLoading(false);
  }
}

/**
 * Update auth UI elements
 */
function updateAuthUI(isAuthenticated, user = null) {
  const signInBtn = document.getElementById('signInBtn');
  const userInfo = document.getElementById('userInfo');
  const userName = document.getElementById('userName');
  
  if (isAuthenticated && user) {
    signInBtn?.classList.add('hidden');
    userInfo?.classList.remove('hidden');
    if (userName) userName.textContent = user.name || user.email || 'User';
    AppState.currentUserName = user.name || user.email || '';
  } else {
    signInBtn?.classList.remove('hidden');
    userInfo?.classList.add('hidden');
  }
}

/**
 * Show/hide loading overlay
 */
function showLoading(show, text = 'Loading...') {
  const overlay = document.getElementById('loadingOverlay');
  const loadingText = overlay?.querySelector('.loading-text');
  
  if (overlay) {
    overlay.classList.toggle('hidden', !show);
    if (loadingText) loadingText.textContent = text;
  }
  AppState.isLoading = show;
}

/**
 * Show/hide auth required screen
 */
function showAuthRequired(show) {
  const authRequired = document.getElementById('authRequired');
  authRequired?.classList.toggle('hidden', !show);
}

/**
 * Handle sign in button click
 */
async function handleSignIn() {
  showLoading(true, 'Signing in...');
  
  try {
    const user = await AuthService.signIn();
    AppState.isAuthenticated = true;
    updateAuthUI(true, user);
    showAuthRequired(false);
    await loadInitialView();
  } catch (error) {
    console.error('Sign in failed:', error);
    alert('Sign in failed: ' + error.message);
  } finally {
    showLoading(false);
  }
}

/**
 * Handle sign out button click
 */
async function handleSignOut() {
  try {
    await AuthService.signOut();
    AppState.isAuthenticated = false;
    updateAuthUI(false);
    showAuthRequired(true);
  } catch (error) {
    console.error('Sign out failed:', error);
  }
}

/**
 * Setup all event listeners
 */
function setupEventListeners() {
  // Auth buttons
  document.getElementById('signInBtn')?.addEventListener('click', handleSignIn);
  document.getElementById('signOutBtn')?.addEventListener('click', handleSignOut);
  document.getElementById('authRequiredSignInBtn')?.addEventListener('click', handleSignIn);
  
  // Create Eval flow
  document.getElementById('cancelCreateEvalBtn')?.addEventListener('click', () => {
    switchView('evaluate_existing');
  });
  
  document.getElementById('proceedToEvalBtn')?.addEventListener('click', proceedToInlineEval);
  
  // My Prompts filter
  document.getElementById('filterMyPromptsBtn')?.addEventListener('click', filterMyPrompts);
  document.getElementById('currentUserName')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') filterMyPrompts();
  });
  
  // Back buttons
  document.getElementById('backToListBtn')?.addEventListener('click', () => {
    switchView('evaluate_existing');
  });
  
  document.getElementById('backToMyPromptsBtn')?.addEventListener('click', () => {
    switchView('my_prompts');
  });
}

/**
 * Load initial view based on storage state
 */
async function loadInitialView() {
  if (!AppState.isAuthenticated) {
    showAuthRequired(true);
    return;
  }
  
  try {
    const result = await chrome.storage.local.get(['viewMode', 'parsedData']);
    
    console.log('[EvalPlugin] loadInitialView - viewMode:', result.viewMode, 'parsedData:', !!result.parsedData);
    
    if (result.viewMode) {
      // Store parsed data if available
      if (result.parsedData) {
        AppState.parsedData = result.parsedData;
      }
      await handleViewModeChange(result.viewMode);
      // Clear viewMode after handling (but keep parsedData for the view)
      await chrome.storage.local.remove(['viewMode']);
    } else {
      // Default to evaluate existing
      switchView('evaluate_existing');
    }
  } catch (error) {
    console.error('Error loading initial view:', error);
    switchView('evaluate_existing');
  }
}

/**
 * Handle view mode change from popup
 */
async function handleViewModeChange(viewMode) {
  console.log('[EvalPlugin] handleViewModeChange:', viewMode);
  
  switch (viewMode) {
    case 'create_eval':
      const result = await chrome.storage.local.get(['parsedData']);
      AppState.parsedData = result.parsedData;
      console.log('[EvalPlugin] Switching to create_eval, parsedData:', !!AppState.parsedData);
      switchView('create_eval');
      break;
    case 'evaluate_existing':
      switchView('evaluate_existing');
      break;
    case 'my_prompts':
      switchView('my_prompts');
      break;
    default:
      switchView('evaluate_existing');
  }
}

/**
 * Switch between views
 */
function switchView(view) {
  AppState.currentView = view;
  
  // Hide all sections
  const sections = [
    'createEvalSection',
    'evaluateExistingSection', 
    'myPromptsSection',
    'evaluatePromptSection',
    'promptResultsSection'
  ];
  
  sections.forEach(id => {
    document.getElementById(id)?.classList.add('hidden');
  });
  
  // Show the requested view
  switch (view) {
    case 'create_eval':
      document.getElementById('createEvalSection')?.classList.remove('hidden');
      document.getElementById('dimensionSelectStep')?.classList.remove('hidden');
      document.getElementById('inlineEvalStep')?.classList.add('hidden');
      renderCreateEvalView();
      break;
    case 'evaluate_existing':
      document.getElementById('evaluateExistingSection')?.classList.remove('hidden');
      loadAllPromptsList();
      break;
    case 'my_prompts':
      document.getElementById('myPromptsSection')?.classList.remove('hidden');
      setupMyPromptsView();
      break;
    case 'evaluate_prompt':
      document.getElementById('evaluatePromptSection')?.classList.remove('hidden');
      break;
    case 'prompt_results':
      document.getElementById('promptResultsSection')?.classList.remove('hidden');
      break;
  }
}

// ==========================================
// VIEW 1: Create New Eval
// ==========================================

function renderCreateEvalView() {
  // Show prompt preview
  const previewText = document.getElementById('newEvalPromptText');
  if (AppState.parsedData) {
    previewText.textContent = AppState.parsedData.prompt_text || 'No prompt text extracted';
  }
  
  // Load last used name
  const ownerInput = document.getElementById('newEvalOwnerName');
  if (ownerInput && AppState.currentUserName) {
    ownerInput.value = AppState.currentUserName;
  }
  
  // Render dimension checklist
  renderDimensionChecklist();
}

function renderDimensionChecklist() {
  const container = document.getElementById('dimensionChecklist');
  if (!container) return;
  
  const dimensions = window.EvalRegistry.getAllDimensions();
  AppState.selectedDimensions = new Set();
  
  container.innerHTML = dimensions.map(dim => `
    <label class="dimension-check-item" data-dim-id="${dim.id}">
      <input type="checkbox" value="${dim.id}" class="dim-checkbox">
      <div class="dim-info">
        <span class="dim-title">${dim.title}</span>
        <span class="dim-questions">${dim.questions.length} question${dim.questions.length > 1 ? 's' : ''}</span>
      </div>
    </label>
  `).join('');
  
  // Add event listeners
  container.querySelectorAll('.dim-checkbox').forEach(checkbox => {
    checkbox.addEventListener('change', (e) => {
      const dimId = e.target.value;
      const label = e.target.closest('.dimension-check-item');
      
      if (e.target.checked) {
        AppState.selectedDimensions.add(dimId);
        label.classList.add('selected');
      } else {
        AppState.selectedDimensions.delete(dimId);
        label.classList.remove('selected');
      }
      
      updateProceedButton();
    });
  });
}

function updateProceedButton() {
  const btn = document.getElementById('proceedToEvalBtn');
  const ownerName = document.getElementById('newEvalOwnerName')?.value.trim();
  
  if (btn) {
    btn.disabled = AppState.selectedDimensions.size === 0 || !ownerName;
  }
}

// Add input listener for owner name
document.getElementById('newEvalOwnerName')?.addEventListener('input', updateProceedButton);

function proceedToInlineEval() {
  const ownerName = document.getElementById('newEvalOwnerName')?.value.trim();
  
  if (!ownerName) {
    alert('Please enter your name');
    return;
  }
  
  if (AppState.selectedDimensions.size === 0) {
    alert('Please select at least one dimension');
    return;
  }
  
  AppState.currentUserName = ownerName;
  
  // Save owner name for future use
  chrome.storage.local.set({ lastUserName: ownerName });
  
  // Hide step 1, show step 2
  document.getElementById('dimensionSelectStep')?.classList.add('hidden');
  document.getElementById('inlineEvalStep')?.classList.remove('hidden');
  
  // Render the inline evaluation form
  renderInlineEvaluation();
}

function renderInlineEvaluation() {
  const container = document.getElementById('inlineEvalStep');
  if (!container) return;
  
  // Initialize scores and comments
  AppState.evaluationScores = {};
  AppState.evaluationComments = {};
  
  const selectedDims = Array.from(AppState.selectedDimensions).map(id => 
    window.EvalRegistry.cloneDimension(id)
  ).filter(Boolean);
  
  // Initialize score tracking
  selectedDims.forEach(dim => {
    dim.questions.forEach(q => {
      AppState.evaluationScores[q.id] = null;
      AppState.evaluationComments[q.id] = '';
    });
  });
  
  const totalQuestions = selectedDims.reduce((sum, dim) => sum + dim.questions.length, 0);
  
  container.innerHTML = `
    <div class="inline-evaluator">
      <div class="step-instruction">
        <span class="step-number">2</span>
        <span>Score each question (0-3 scale)</span>
      </div>
      
      <div class="prompt-preview-card">
        <details open>
          <summary>📝 Prompt & Response</summary>
          <div class="prompt-response-content">
            <div class="pr-section">
              <strong>Prompt:</strong>
              <p>${escapeHtml(AppState.parsedData?.prompt_text || 'No prompt')}</p>
            </div>
            ${AppState.parsedData?.response_markdown ? `
              <div class="pr-section">
                <strong>Response:</strong>
                <div class="response-preview">${renderMarkdown(AppState.parsedData.response_markdown)}</div>
              </div>
            ` : ''}
          </div>
        </details>
      </div>
      
      <div class="eval-dimensions-form">
        ${selectedDims.map(dim => renderDimensionEval(dim)).join('')}
      </div>
      
      <div class="eval-footer">
        <div class="progress-indicator">
          <span id="evalProgressText">0 / ${totalQuestions} answered</span>
          <div class="progress-bar">
            <div class="progress-fill" id="evalProgressFill" style="width: 0%"></div>
          </div>
        </div>
        <div class="eval-actions">
          <button class="btn-secondary" id="backToDimensionsBtn">← Back</button>
          <button class="btn-primary" id="submitNewEvalBtn">Submit Evaluation</button>
        </div>
      </div>
    </div>
  `;
  
  // Attach event listeners
  attachEvalFormListeners();
  
  document.getElementById('backToDimensionsBtn')?.addEventListener('click', () => {
    document.getElementById('inlineEvalStep')?.classList.add('hidden');
    document.getElementById('dimensionSelectStep')?.classList.remove('hidden');
  });
  
  document.getElementById('submitNewEvalBtn')?.addEventListener('click', submitNewEval);
}

function renderDimensionEval(dimension) {
  return `
    <div class="eval-dimension-block" data-dimension="${dimension.id}">
      <div class="dim-header">
        <h3>${dimension.title}</h3>
        <button class="rubric-toggle-btn" data-dim="${dimension.id}">📖 Rubric</button>
      </div>
      
      <div class="rubric-panel hidden" id="rubric-${dimension.id}">
        <div class="rubric-scale">
          ${dimension.rubric.items.map(item => `
            <div class="rubric-item">
              <span class="rubric-score">${item.score}</span>
              <span class="rubric-label">${item.label}</span>
              <span class="rubric-def">${item.definition}</span>
            </div>
          `).join('')}
        </div>
      </div>
      
      <div class="questions-list">
        ${dimension.questions.map(q => renderQuestionEval(q, dimension)).join('')}
      </div>
    </div>
  `;
}

function renderQuestionEval(question, dimension) {
  return `
    <div class="question-eval-item" data-question="${question.id}">
      <p class="question-text">${question.text}</p>
      <div class="score-buttons">
        ${dimension.rubric.items.map(item => `
          <button class="score-btn" 
                  data-question="${question.id}" 
                  data-score="${item.score}"
                  title="${item.label}: ${item.definition}">
            <span class="score-num">${item.score}</span>
            <span class="score-lbl">${item.label}</span>
          </button>
        `).join('')}
      </div>
      <input type="text" 
             class="comment-input" 
             data-question="${question.id}"
             placeholder="Optional comment...">
    </div>
  `;
}

function attachEvalFormListeners() {
  // Score buttons
  document.querySelectorAll('.score-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const qId = btn.dataset.question;
      const score = parseInt(btn.dataset.score);
      
      AppState.evaluationScores[qId] = score;
      
      // Update UI
      const container = btn.closest('.score-buttons');
      container.querySelectorAll('.score-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      
      updateEvalProgress();
    });
  });
  
  // Comment inputs
  document.querySelectorAll('.comment-input').forEach(input => {
    input.addEventListener('input', (e) => {
      AppState.evaluationComments[input.dataset.question] = input.value;
    });
  });
  
  // Rubric toggles
  document.querySelectorAll('.rubric-toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const dimId = btn.dataset.dim;
      const panel = document.getElementById(`rubric-${dimId}`);
      panel?.classList.toggle('hidden');
      btn.textContent = panel?.classList.contains('hidden') ? '📖 Rubric' : '📕 Hide';
    });
  });
}

function updateEvalProgress() {
  const total = Object.keys(AppState.evaluationScores).length;
  const answered = Object.values(AppState.evaluationScores).filter(s => s !== null).length;
  const percent = total > 0 ? (answered / total) * 100 : 0;
  
  const text = document.getElementById('evalProgressText');
  const fill = document.getElementById('evalProgressFill');
  
  if (text) text.textContent = `${answered} / ${total} answered`;
  if (fill) fill.style.width = `${percent}%`;
}

async function submitNewEval() {
  const answeredCount = Object.values(AppState.evaluationScores).filter(s => s !== null).length;
  const totalQuestions = Object.keys(AppState.evaluationScores).length;
  
  if (answeredCount < totalQuestions) {
    const proceed = confirm(`You've answered ${answeredCount} of ${totalQuestions} questions. Submit anyway?`);
    if (!proceed) return;
  }
  
  showLoading(true, 'Saving evaluation...');
  
  try {
    // Build the embedded template (dimensions selected)
    const embeddedTemplate = Array.from(AppState.selectedDimensions).map(id => 
      window.EvalRegistry.cloneDimension(id)
    ).filter(Boolean);
    
    // Prepare prompt data
    const promptData = {
      owner: AppState.currentUserName,
      prompt_text: AppState.parsedData?.prompt_text || '',
      prompt_title: AppState.parsedData?.prompt_title || null,
      copilot_link: AppState.parsedData?.copilot_link || null,
      response_markdown: AppState.parsedData?.response_markdown || '',
      metadata: AppState.parsedData?.metadata || {},
      template: {
        dimensions: embeddedTemplate
      }
    };
    
    // Prepare evaluation data
    const evaluationData = {
      evaluator: AppState.currentUserName,
      scores: { ...AppState.evaluationScores },
      comments: { ...AppState.evaluationComments }
    };
    
    // Prepare citations if available
    const citations = AppState.parsedData?.citations || [];
    
    // Save to Power Platform via DataService
    await DataService.createPromptWithEvaluation(promptData, promptData.template, evaluationData, citations);
    
    showLoading(false);
    
    // Show inline success message
    showSuccessMessage('Evaluation submitted successfully!', () => {
      switchView('evaluate_existing');
    });
    
  } catch (error) {
    showLoading(false);
    console.error('Error submitting evaluation:', error);
    alert('Failed to submit: ' + error.message);
  }
}

// ==========================================
// VIEW 2: Evaluate Existing Prompts
// ==========================================

async function loadAllPromptsList() {
  showLoading(true, 'Loading prompts...');
  
  try {
    const database = await DataService.getAllPrompts();
    
    const countBadge = document.getElementById('allPromptsCountBadge');
    const listContainer = document.getElementById('allPromptsList');
    
    if (countBadge) countBadge.textContent = database.length;
    
    if (database.length === 0) {
      listContainer.innerHTML = '<p class="placeholder-text">No prompts available yet. Create one from the popup!</p>';
      showLoading(false);
      return;
    }
    
    // Sort by created_at descending
    const sorted = [...database].sort((a, b) => 
      new Date(b.created_at) - new Date(a.created_at)
    );
    
    listContainer.innerHTML = sorted.map(prompt => `
      <div class="prompt-card" data-prompt-id="${prompt.id}">
        <div class="prompt-card-header">
          <span class="prompt-owner">👤 ${escapeHtml(prompt.owner)}</span>
          <span class="prompt-evals-count">${prompt.evaluations?.length || 0} eval${(prompt.evaluations?.length || 0) !== 1 ? 's' : ''}</span>
        </div>
        <div class="prompt-card-body">
          <p class="prompt-preview">${escapeHtml(truncateText(prompt.prompt_text, 120))}</p>
        </div>
        <div class="prompt-card-footer">
          <span class="prompt-date">${formatDate(prompt.created_at)}</span>
          <button class="btn-small btn-primary evaluate-btn" data-prompt-id="${prompt.id}">Evaluate</button>
        </div>
      </div>
    `).join('');
    
    // Attach click handlers
    listContainer.querySelectorAll('.evaluate-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const promptId = btn.dataset.promptId;
        openEvaluatePrompt(promptId);
      });
    });
    
  } catch (error) {
    console.error('Error loading prompts:', error);
    document.getElementById('allPromptsList').innerHTML = 
      '<p class="error-text">Failed to load prompts. Please try again.</p>';
  } finally {
    showLoading(false);
  }
}

async function openEvaluatePrompt(promptId) {
  showLoading(true, 'Loading prompt...');
  
  try {
    const prompt = await DataService.getPromptById(promptId);
    
    if (!prompt) {
      alert('Prompt not found');
      showLoading(false);
      return;
    }
    
    AppState.currentPromptId = promptId;
    
    switchView('evaluate_prompt');
    
    // Render prompt detail
    const detailCard = document.getElementById('promptDetailCard');
    detailCard.innerHTML = `
      <div class="prompt-detail">
        <div class="detail-header">
          <span class="owner-badge">👤 ${escapeHtml(prompt.owner)}</span>
          <span class="date-badge">${formatDate(prompt.created_at)}</span>
        </div>
        <div class="detail-content">
          <details open>
            <summary>📝 Prompt & Response</summary>
            <div class="prompt-response-content">
              <div class="pr-section">
                <strong>Prompt:</strong>
                <p>${escapeHtml(prompt.prompt_text || 'No prompt')}</p>
              </div>
              ${prompt.response_markdown ? `
                <div class="pr-section">
                  <strong>Response:</strong>
                  <div class="response-preview">${renderMarkdown(prompt.response_markdown)}</div>
                </div>
              ` : ''}
            </div>
          </details>
        </div>
      </div>
    `;
    
    // Render evaluation form using prompt's embedded template
    renderEvaluationForm(prompt);
    
  } catch (error) {
    console.error('Error opening prompt:', error);
    alert('Failed to load prompt: ' + error.message);
  } finally {
    showLoading(false);
  }
}

function renderEvaluationForm(prompt) {
  const container = document.getElementById('evaluationFormContainer');
  if (!container || !prompt.template?.dimensions) {
    container.innerHTML = '<p class="error-text">This prompt has no evaluation template.</p>';
    return;
  }
  
  // Initialize scores
  AppState.evaluationScores = {};
  AppState.evaluationComments = {};
  
  const dimensions = prompt.template.dimensions;
  dimensions.forEach(dim => {
    dim.questions.forEach(q => {
      AppState.evaluationScores[q.id] = null;
      AppState.evaluationComments[q.id] = '';
    });
  });
  
  const totalQuestions = dimensions.reduce((sum, dim) => sum + dim.questions.length, 0);
  
  container.innerHTML = `
    <div class="evaluation-form">
      <div class="evaluator-name-section">
        <label for="evaluatorNameInput">Your Name</label>
        <input type="text" id="evaluatorNameInput" placeholder="Enter your name..." value="${escapeHtml(AppState.currentUserName)}">
      </div>
      
      <div class="eval-dimensions-form">
        ${dimensions.map(dim => renderDimensionEval(dim)).join('')}
      </div>
      
      <div class="eval-footer">
        <div class="progress-indicator">
          <span id="evalProgressText">0 / ${totalQuestions} answered</span>
          <div class="progress-bar">
            <div class="progress-fill" id="evalProgressFill" style="width: 0%"></div>
          </div>
        </div>
        <div class="eval-actions">
          <button class="btn-primary" id="submitExistingEvalBtn">Submit Evaluation</button>
        </div>
      </div>
    </div>
  `;
  
  attachEvalFormListeners();
  
  document.getElementById('evaluatorNameInput')?.addEventListener('input', (e) => {
    AppState.currentUserName = e.target.value;
  });
  
  document.getElementById('submitExistingEvalBtn')?.addEventListener('click', () => {
    submitExistingEval(prompt.id);
  });
}

async function submitExistingEval(promptId) {
  const evaluatorName = AppState.currentUserName.trim();
  
  if (!evaluatorName) {
    alert('Please enter your name');
    document.getElementById('evaluatorNameInput')?.focus();
    return;
  }
  
  const answeredCount = Object.values(AppState.evaluationScores).filter(s => s !== null).length;
  const totalQuestions = Object.keys(AppState.evaluationScores).length;
  
  if (answeredCount < totalQuestions) {
    const proceed = confirm(`You've answered ${answeredCount} of ${totalQuestions} questions. Submit anyway?`);
    if (!proceed) return;
  }
  
  showLoading(true, 'Submitting evaluation...');
  
  try {
    const evaluationData = {
      evaluator: evaluatorName,
      scores: { ...AppState.evaluationScores },
      comments: { ...AppState.evaluationComments }
    };
    
    // Submit via DataService
    await DataService.submitEvaluation(promptId, evaluationData);
    
    showLoading(false);
    alert('Evaluation submitted successfully!');
    switchView('evaluate_existing');
    
  } catch (error) {
    showLoading(false);
    console.error('Error submitting evaluation:', error);
    alert('Failed to submit: ' + error.message);
  }
}

// ==========================================
// VIEW 3: My Prompts (Aggregated Results)
// ==========================================

async function setupMyPromptsView() {
  const nameInput = document.getElementById('currentUserName');
  if (nameInput && AppState.currentUserName) {
    nameInput.value = AppState.currentUserName;
    filterMyPrompts();
  }
}

async function filterMyPrompts() {
  const nameInput = document.getElementById('currentUserName');
  const userName = nameInput?.value.trim();
  
  if (!userName) {
    document.getElementById('myPromptsList').innerHTML = 
      '<p class="placeholder-text">Enter your name above to see your prompts.</p>';
    document.getElementById('myPromptsCountBadge').textContent = '0';
    return;
  }
  
  AppState.currentUserName = userName;
  
  showLoading(true, 'Loading your prompts...');
  
  try {
    const myPrompts = await DataService.getPromptsByOwner(userName);
    
    const countBadge = document.getElementById('myPromptsCountBadge');
    const listContainer = document.getElementById('myPromptsList');
    
    if (countBadge) countBadge.textContent = myPrompts.length;
    
    if (myPrompts.length === 0) {
      listContainer.innerHTML = '<p class="placeholder-text">No prompts found for this name.</p>';
      showLoading(false);
      return;
    }
    
    // Sort by created_at descending
    const sorted = [...myPrompts].sort((a, b) => 
      new Date(b.created_at) - new Date(a.created_at)
    );
    
    listContainer.innerHTML = sorted.map(prompt => {
      const stats = DataService.calculatePromptStats(prompt);
      return `
        <div class="my-prompt-card" data-prompt-id="${prompt.id}">
          <div class="my-prompt-header">
            <span class="prompt-date">${formatDate(prompt.created_at)}</span>
            <span class="eval-count-badge">${stats.evalCount} eval${stats.evalCount !== 1 ? 's' : ''}</span>
          </div>
          <div class="my-prompt-body">
            <p class="prompt-preview">${escapeHtml(truncateText(prompt.prompt_text, 100))}</p>
          </div>
          ${stats.evalCount > 0 ? `
            <div class="quick-stats">
              <div class="stat-item">
                <span class="stat-label">Avg Score</span>
                <span class="stat-value">${stats.overallAvg.toFixed(1)}</span>
              </div>
              <div class="stat-item">
                <span class="stat-label">Dimensions</span>
                <span class="stat-value">${stats.dimensionCount}</span>
              </div>
            </div>
          ` : ''}
          <div class="my-prompt-footer">
            <button class="btn-small btn-secondary view-results-btn" data-prompt-id="${prompt.id}">
              View Results
            </button>
          </div>
        </div>
      `;
    }).join('');
    
    // Attach click handlers
    listContainer.querySelectorAll('.view-results-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const promptId = btn.dataset.promptId;
        openPromptResults(promptId);
      });
    });
    
  } catch (error) {
    console.error('Error filtering prompts:', error);
    document.getElementById('myPromptsList').innerHTML = 
      '<p class="error-text">Failed to load prompts. Please try again.</p>';
  } finally {
    showLoading(false);
  }
}

async function openPromptResults(promptId) {
  showLoading(true, 'Loading results...');
  
  try {
    const prompt = await DataService.getPromptById(promptId);
    
    if (!prompt) {
      alert('Prompt not found');
      showLoading(false);
      return;
    }
    
    switchView('prompt_results');
    
    // Render prompt detail
    const detailCard = document.getElementById('resultsPromptDetail');
    detailCard.innerHTML = `
      <div class="prompt-detail compact">
        <p class="prompt-text-preview">${escapeHtml(truncateText(prompt.prompt_text, 150))}</p>
        <span class="date-badge">${formatDate(prompt.created_at)}</span>
      </div>
    `;
    
    // Render aggregated results
    renderAggregatedResults(prompt);
    
  } catch (error) {
    console.error('Error opening results:', error);
    alert('Failed to load results: ' + error.message);
  } finally {
    showLoading(false);
  }
}

function renderAggregatedResults(prompt) {
  const container = document.getElementById('aggregatedResults');
  const evals = prompt.evaluations || [];
  const dimensions = prompt.template?.dimensions || [];
  
  if (evals.length === 0) {
    container.innerHTML = '<p class="placeholder-text">No evaluations submitted yet.</p>';
    return;
  }
  
  // Calculate stats per dimension and question
  const dimensionStats = dimensions.map(dim => {
    const questionStats = dim.questions.map(q => {
      const scores = evals
        .map(ev => ev.scores?.[q.id])
        .filter(s => s !== null && s !== undefined);
      
      const distribution = [0, 0, 0, 0]; // counts for 0, 1, 2, 3
      scores.forEach(s => distribution[s]++);
      
      const avg = scores.length > 0 
        ? scores.reduce((a, b) => a + b, 0) / scores.length 
        : null;
      
      return {
        id: q.id,
        text: q.text,
        avg,
        distribution,
        responseCount: scores.length
      };
    });
    
    // Dimension average
    const allDimScores = questionStats
      .filter(q => q.avg !== null)
      .map(q => q.avg);
    const dimAvg = allDimScores.length > 0
      ? allDimScores.reduce((a, b) => a + b, 0) / allDimScores.length
      : null;
    
    return {
      id: dim.id,
      title: dim.title,
      avg: dimAvg,
      questions: questionStats
    };
  });
  
  container.innerHTML = `
    <div class="results-summary">
      <div class="summary-header">
        <h3>📊 Results Summary</h3>
        <span class="eval-count">${evals.length} evaluation${evals.length !== 1 ? 's' : ''}</span>
      </div>
      
      <div class="evaluators-list">
        <strong>Evaluators:</strong>
        ${[...new Set(evals.map(e => e.evaluator))].map(name => 
          `<span class="evaluator-tag">${escapeHtml(name)}</span>`
        ).join('')}
      </div>
    </div>
    
    <div class="dimension-results">
      ${dimensionStats.map(dim => renderDimensionResults(dim)).join('')}
    </div>
  `;
}

function renderDimensionResults(dimStats) {
  return `
    <div class="dimension-result-card">
      <div class="dim-result-header">
        <h4>${dimStats.title}</h4>
        ${dimStats.avg !== null ? `
          <span class="dim-avg-badge ${getScoreClass(dimStats.avg)}">${dimStats.avg.toFixed(1)}</span>
        ` : ''}
      </div>
      
      <div class="questions-results">
        ${dimStats.questions.map(q => `
          <div class="question-result">
            <p class="question-text">${q.text}</p>
            <div class="question-stats">
              ${q.avg !== null ? `
                <div class="avg-score ${getScoreClass(q.avg)}">
                  <span class="avg-value">${q.avg.toFixed(1)}</span>
                  <span class="avg-label">avg</span>
                </div>
              ` : '<span class="no-data">No data</span>'}
              <div class="score-distribution">
                ${q.distribution.map((count, score) => `
                  <div class="dist-bar" title="Score ${score}: ${count} response${count !== 1 ? 's' : ''}">
                    <div class="dist-fill" style="height: ${q.responseCount > 0 ? (count / q.responseCount) * 100 : 0}%"></div>
                    <span class="dist-label">${score}</span>
                  </div>
                `).join('')}
              </div>
              <span class="response-count">${q.responseCount} response${q.responseCount !== 1 ? 's' : ''}</span>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function getScoreClass(score) {
  if (score >= 2.5) return 'score-high';
  if (score >= 1.5) return 'score-mid';
  return 'score-low';
}

// ==========================================
// Helper Functions
// ==========================================

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function truncateText(text, maxLength) {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', { 
    month: 'short', 
    day: 'numeric',
    year: 'numeric'
  });
}

function renderMarkdown(markdown) {
  if (!markdown) return '';
  
  let html = markdown;
  
  // Escape HTML
  html = html.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  
  // Convert headers
  html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
  html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
  html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');
  
  // Convert bold and italic
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
  
  // Convert links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>');
  
  // Convert bullet lists
  html = html.replace(/^\* (.+)$/gm, '<li>$1</li>');
  html = html.replace(/^- (.+)$/gm, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>');
  
  // Line breaks
  html = html.replace(/\n\n+/g, '</p><p>');
  html = '<p>' + html + '</p>';
  
  // Clean up
  html = html.replace(/<p>\s*<\/p>/g, '');
  html = html.replace(/<p>\s*(<[hul])/g, '$1');
  html = html.replace(/(<\/[hul][^>]*>)\s*<\/p>/g, '$1');
  
  return html;
}

// ==========================================
// SUCCESS MESSAGE OVERLAY
// ==========================================

function showSuccessMessage(message, onDismiss) {
  // Remove any existing overlay
  const existing = document.querySelector('.success-overlay');
  if (existing) existing.remove();
  
  // Create overlay
  const overlay = document.createElement('div');
  overlay.className = 'success-overlay';
  overlay.innerHTML = `
    <div class="success-card">
      <div class="success-icon">✓</div>
      <h3 class="success-title">${escapeHtml(message)}</h3>
      <button class="btn-primary success-btn">Continue</button>
    </div>
  `;
  
  document.body.appendChild(overlay);
  
  // Animate in
  requestAnimationFrame(() => {
    overlay.classList.add('visible');
  });
  
  // Handle dismiss
  const dismissFn = () => {
    overlay.classList.remove('visible');
    setTimeout(() => {
      overlay.remove();
      if (onDismiss) onDismiss();
    }, 200);
  };
  
  overlay.querySelector('.success-btn').addEventListener('click', dismissFn);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) dismissFn();
  });
}
