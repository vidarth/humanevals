/**
 * Data Service
 * High-level interface for data operations
 * Abstracts Power Platform client and provides app-friendly methods
 */

const DataService = {
  
  /**
   * Check if service is ready (user authenticated)
   */
  isReady() {
    return window.AuthService.isSignedIn();
  },
  
  /**
   * Get current user info
   */
  getCurrentUser() {
    return window.AuthService.getCurrentUser();
  },
  
  // ==========================================
  // PROMPTS
  // ==========================================
  
  /**
   * Create a new prompt with initial evaluation
   * @param {object} promptData - Parsed prompt data
   * @param {object} template - Selected dimensions/questions
   * @param {object} evaluation - Initial evaluation scores/comments
   * @param {array} citations - Extracted citations (optional)
   */
  async createPromptWithEvaluation(promptData, template, evaluation, citations = []) {
    const user = this.getCurrentUser();
    
    if (!user) {
      throw new Error('Not signed in');
    }
    
    // Create prompt
    const prompt = await window.PowerPlatformClient.createPrompt({
      ownerName: user.name,
      ownerEmail: user.email,
      promptTitle: promptData.prompt_title,
      promptText: promptData.prompt_text,
      responseMarkdown: promptData.response_markdown,
      responseText: promptData.response_text,
      copilotLink: promptData.copilot_link,
      source: promptData.metadata?.source === 'm365_copilot' ? 1 : 2,
      template: template
    });
    
    // Create citations if any
    if (citations.length > 0) {
      await window.PowerPlatformClient.createCitations(prompt.id, citations);
    }
    
    // Create initial evaluation
    const totalQuestions = Object.keys(evaluation.scores).length;
    const answeredQuestions = Object.values(evaluation.scores).filter(s => s !== null).length;
    
    await window.PowerPlatformClient.createEvaluation(prompt.id, {
      evaluatorName: user.name,
      evaluatorEmail: user.email,
      scores: evaluation.scores,
      comments: evaluation.comments,
      isComplete: answeredQuestions === totalQuestions
    });
    
    return prompt;
  },
  
  /**
   * Get all prompts with evaluation counts
   */
  async getAllPrompts() {
    return window.PowerPlatformClient.getPromptsWithEvalCounts();
  },
  
  /**
   * Get prompts owned by current user
   */
  async getMyPrompts() {
    const user = this.getCurrentUser();
    
    if (!user) {
      throw new Error('Not signed in');
    }
    
    const prompts = await window.PowerPlatformClient.getPromptsByOwner(user.email);
    
    // Get eval counts
    const countsPromises = prompts.map(p => 
      window.PowerPlatformClient.getEvaluationCountForPrompt(p.id)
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
   * Get prompt by ID with full details
   */
  async getPromptById(promptId) {
    return window.PowerPlatformClient.getPromptWithDetails(promptId);
  },
  
  /**
   * Get prompts by owner name (case-insensitive filter)
   */
  async getPromptsByOwner(ownerName) {
    const allPrompts = await this.getAllPrompts();
    
    // Filter by owner name (case-insensitive)
    return allPrompts.filter(p => 
      p.owner && p.owner.toLowerCase() === ownerName.toLowerCase()
    );
  },
  
  // ==========================================
  // EVALUATIONS
  // ==========================================
  
  /**
   * Submit evaluation for existing prompt
   * @param {string} promptId - The prompt ID
   * @param {object} evaluationData - Object with scores, comments, and optional overallComment
   */
  async submitEvaluation(promptId, evaluationData) {
    const user = this.getCurrentUser();
    
    if (!user) {
      throw new Error('Not signed in');
    }
    
    const scores = evaluationData.scores || {};
    const comments = evaluationData.comments || {};
    const totalQuestions = Object.keys(scores).length;
    const answeredQuestions = Object.values(scores).filter(s => s !== null).length;
    
    return window.PowerPlatformClient.createEvaluation(promptId, {
      evaluatorName: evaluationData.evaluator || user.name,
      evaluatorEmail: user.email,
      scores: scores,
      comments: comments,
      overallComment: evaluationData.overallComment || null,
      isComplete: answeredQuestions === totalQuestions
    });
  },
  
  /**
   * Get evaluations for a prompt
   */
  async getEvaluationsForPrompt(promptId) {
    return window.PowerPlatformClient.getEvaluationsForPrompt(promptId);
  },
  
  // ==========================================
  // CITATIONS
  // ==========================================
  
  /**
   * Get citations for a prompt
   */
  async getCitationsForPrompt(promptId) {
    return window.PowerPlatformClient.getCitationsForPrompt(promptId);
  },
  
  // ==========================================
  // AGGREGATION HELPERS
  // ==========================================
  
  /**
   * Calculate aggregated stats for a prompt
   */
  calculatePromptStats(prompt) {
    const evaluations = prompt.evaluations || [];
    const dimensions = prompt.template?.dimensions || [];
    
    if (evaluations.length === 0) {
      return {
        evalCount: 0,
        overallAvg: 0,
        dimensionCount: dimensions.length,
        dimensionStats: []
      };
    }
    
    // Calculate overall average
    let totalScore = 0;
    let scoreCount = 0;
    
    evaluations.forEach(ev => {
      Object.values(ev.scores || {}).forEach(score => {
        if (score !== null && score !== undefined) {
          totalScore += score;
          scoreCount++;
        }
      });
    });
    
    const overallAvg = scoreCount > 0 ? totalScore / scoreCount : 0;
    
    // Calculate per-dimension stats
    const dimensionStats = dimensions.map(dim => {
      const questionStats = dim.questions.map(q => {
        const scores = evaluations
          .map(ev => ev.scores?.[q.id])
          .filter(s => s !== null && s !== undefined);
        
        const distribution = [0, 0, 0, 0];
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
    
    return {
      evalCount: evaluations.length,
      overallAvg,
      dimensionCount: dimensions.length,
      dimensionStats
    };
  }
};

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.DataService = DataService;
}
