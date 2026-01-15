/**
 * Power Platform Client
 * Handles Dataverse Web API calls for CRUD operations
 */

const PowerPlatformClient = {
  
  /**
   * Make authenticated request to Dataverse API
   */
  async _request(endpoint, options = {}) {
    const config = window.PowerPlatformConfig;
    const token = await window.AuthService.getAccessToken();
    
    const url = `${config.getApiEndpoint()}/${endpoint}`;
    
    const response = await fetch(url, {
      ...options,
      headers: {
        'Authorization': `Bearer ${token}`,
        'OData-MaxVersion': '4.0',
        'OData-Version': '4.0',
        'Accept': 'application/json',
        'Content-Type': 'application/json; charset=utf-8',
        'Prefer': 'return=representation',
        ...options.headers
      }
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      let errorMessage;
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.error?.message || errorText;
      } catch {
        errorMessage = errorText;
      }
      throw new Error(`Dataverse API error (${response.status}): ${errorMessage}`);
    }
    
    // Handle 204 No Content
    if (response.status === 204) {
      return null;
    }
    
    return response.json();
  },
  
  // ==========================================
  // PROMPTS
  // ==========================================
  
  /**
   * Create a new prompt
   */
  async createPrompt(promptData) {
    const config = window.PowerPlatformConfig;
    const cols = config.promptColumns;
    
    const record = {
      [cols.ownerName]: promptData.ownerName,
      [cols.ownerEmail]: promptData.ownerEmail || null,
      [cols.promptTitle]: promptData.promptTitle || null,
      [cols.promptText]: promptData.promptText,
      [cols.responseMarkdown]: promptData.responseMarkdown || null,
      [cols.responseText]: promptData.responseText || null,
      [cols.copilotLink]: promptData.copilotLink || null,
      [cols.source]: promptData.source || config.choices.source.m365Copilot,
      [cols.templateJson]: JSON.stringify(promptData.template)
    };
    
    const result = await this._request(config.tables.prompts, {
      method: 'POST',
      body: JSON.stringify(record)
    });
    
    return this._mapPromptFromDataverse(result);
  },
  
  /**
   * Get all prompts
   */
  async getAllPrompts() {
    const config = window.PowerPlatformConfig;
    const cols = config.promptColumns;
    
    const select = [
      cols.id, cols.ownerName, cols.ownerEmail, cols.promptTitle,
      cols.promptText, cols.responseMarkdown, cols.copilotLink,
      cols.source, cols.templateJson, 'createdon'
    ].join(',');
    
    const result = await this._request(
      `${config.tables.prompts}?$select=${select}&$orderby=createdon desc`
    );
    
    return (result.value || []).map(p => this._mapPromptFromDataverse(p));
  },
  
  /**
   * Get prompt by ID
   */
  async getPromptById(promptId) {
    const config = window.PowerPlatformConfig;
    
    const result = await this._request(`${config.tables.prompts}(${promptId})`);
    return this._mapPromptFromDataverse(result);
  },
  
  /**
   * Get prompts by owner email
   */
  async getPromptsByOwner(ownerEmail) {
    const config = window.PowerPlatformConfig;
    const cols = config.promptColumns;
    
    const filter = `${cols.ownerEmail} eq '${ownerEmail}'`;
    const select = [
      cols.id, cols.ownerName, cols.ownerEmail, cols.promptTitle,
      cols.promptText, cols.responseMarkdown, cols.copilotLink,
      cols.source, cols.templateJson, 'createdon'
    ].join(',');
    
    const result = await this._request(
      `${config.tables.prompts}?$select=${select}&$filter=${filter}&$orderby=createdon desc`
    );
    
    return (result.value || []).map(p => this._mapPromptFromDataverse(p));
  },
  
  /**
   * Map Dataverse prompt record to app format
   */
  _mapPromptFromDataverse(record) {
    const config = window.PowerPlatformConfig;
    const cols = config.promptColumns;
    
    let template = {};
    try {
      template = JSON.parse(record[cols.templateJson] || '{}');
    } catch (e) {
      console.warn('Failed to parse template JSON:', e);
    }
    
    return {
      id: record[cols.id],
      owner: record[cols.ownerName],
      ownerEmail: record[cols.ownerEmail],
      prompt_title: record[cols.promptTitle],
      prompt_text: record[cols.promptText],
      response_markdown: record[cols.responseMarkdown],
      copilot_link: record[cols.copilotLink],
      source: record[cols.source],
      template: template,
      created_at: record.createdon
    };
  },
  
  // ==========================================
  // CITATIONS
  // ==========================================
  
  /**
   * Create citations for a prompt
   */
  async createCitations(promptId, citations) {
    const config = window.PowerPlatformConfig;
    const cols = config.citationColumns;
    
    const results = [];
    
    for (const citation of citations) {
      const record = {
        [`${cols.prompt}@odata.bind`]: `/${config.tables.prompts}(${promptId})`,
        [cols.citationIndex]: citation.index,
        [cols.citationTitle]: citation.title || null,
        [cols.citationUrl]: citation.url || null,
        [cols.citationSnippet]: citation.snippet || null,
        [cols.sourceType]: citation.sourceType || config.choices.sourceType.other
      };
      
      const result = await this._request(config.tables.citations, {
        method: 'POST',
        body: JSON.stringify(record)
      });
      
      results.push(this._mapCitationFromDataverse(result));
    }
    
    return results;
  },
  
  /**
   * Get citations for a prompt
   */
  async getCitationsForPrompt(promptId) {
    const config = window.PowerPlatformConfig;
    const cols = config.citationColumns;
    
    const filter = `_${cols.prompt}_value eq ${promptId}`;
    
    const result = await this._request(
      `${config.tables.citations}?$filter=${filter}&$orderby=${cols.citationIndex} asc`
    );
    
    return (result.value || []).map(c => this._mapCitationFromDataverse(c));
  },
  
  /**
   * Map Dataverse citation record to app format
   */
  _mapCitationFromDataverse(record) {
    const config = window.PowerPlatformConfig;
    const cols = config.citationColumns;
    
    return {
      id: record[cols.id],
      index: record[cols.citationIndex],
      title: record[cols.citationTitle],
      url: record[cols.citationUrl],
      snippet: record[cols.citationSnippet],
      sourceType: record[cols.sourceType],
      created_at: record.createdon
    };
  },
  
  // ==========================================
  // EVALUATIONS
  // ==========================================
  
  /**
   * Create an evaluation for a prompt
   */
  async createEvaluation(promptId, evaluationData) {
    const config = window.PowerPlatformConfig;
    const cols = config.evaluationColumns;
    
    const record = {
      [`${cols.prompt}@odata.bind`]: `/${config.tables.prompts}(${promptId})`,
      [cols.evaluatorName]: evaluationData.evaluatorName,
      [cols.evaluatorEmail]: evaluationData.evaluatorEmail || null,
      [cols.scoresJson]: JSON.stringify(evaluationData.scores),
      [cols.commentsJson]: JSON.stringify(evaluationData.comments || {}),
      [cols.overallComment]: evaluationData.overallComment || null,
      [cols.isComplete]: evaluationData.isComplete || false
    };
    
    const result = await this._request(config.tables.evaluations, {
      method: 'POST',
      body: JSON.stringify(record)
    });
    
    return this._mapEvaluationFromDataverse(result);
  },
  
  /**
   * Get evaluations for a prompt
   */
  async getEvaluationsForPrompt(promptId) {
    const config = window.PowerPlatformConfig;
    const cols = config.evaluationColumns;
    
    const filter = `_${cols.prompt}_value eq ${promptId}`;
    
    const result = await this._request(
      `${config.tables.evaluations}?$filter=${filter}&$orderby=createdon desc`
    );
    
    return (result.value || []).map(e => this._mapEvaluationFromDataverse(e));
  },
  
  /**
   * Get evaluation count for a prompt
   */
  async getEvaluationCountForPrompt(promptId) {
    const config = window.PowerPlatformConfig;
    const cols = config.evaluationColumns;
    
    const filter = `_${cols.prompt}_value eq ${promptId}`;
    
    const result = await this._request(
      `${config.tables.evaluations}?$filter=${filter}&$count=true&$top=0`
    );
    
    return result['@odata.count'] || 0;
  },
  
  /**
   * Map Dataverse evaluation record to app format
   */
  _mapEvaluationFromDataverse(record) {
    const config = window.PowerPlatformConfig;
    const cols = config.evaluationColumns;
    
    let scores = {};
    let comments = {};
    
    try {
      scores = JSON.parse(record[cols.scoresJson] || '{}');
    } catch (e) {
      console.warn('Failed to parse scores JSON:', e);
    }
    
    try {
      comments = JSON.parse(record[cols.commentsJson] || '{}');
    } catch (e) {
      console.warn('Failed to parse comments JSON:', e);
    }
    
    return {
      id: record[cols.id],
      evaluator: record[cols.evaluatorName],
      evaluatorEmail: record[cols.evaluatorEmail],
      scores: scores,
      comments: comments,
      overallComment: record[cols.overallComment],
      isComplete: record[cols.isComplete],
      created_at: record.createdon
    };
  },
  
  // ==========================================
  // BATCH OPERATIONS
  // ==========================================
  
  /**
   * Get prompts with evaluation counts (batch)
   */
  async getPromptsWithEvalCounts() {
    const prompts = await this.getAllPrompts();
    
    // Fetch eval counts in parallel
    const countsPromises = prompts.map(p => 
      this.getEvaluationCountForPrompt(p.id)
        .then(count => ({ id: p.id, count }))
        .catch(() => ({ id: p.id, count: 0 }))
    );
    
    const counts = await Promise.all(countsPromises);
    const countMap = Object.fromEntries(counts.map(c => [c.id, c.count]));
    
    return prompts.map(p => ({
      ...p,
      evaluationCount: countMap[p.id] || 0
    }));
  },
  
  /**
   * Get prompt with full details (evaluations + citations)
   */
  async getPromptWithDetails(promptId) {
    const [prompt, evaluations, citations] = await Promise.all([
      this.getPromptById(promptId),
      this.getEvaluationsForPrompt(promptId),
      this.getCitationsForPrompt(promptId)
    ]);
    
    return {
      ...prompt,
      evaluations,
      citations
    };
  }
};

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.PowerPlatformClient = PowerPlatformClient;
}
