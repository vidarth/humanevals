/**
 * Power Platform Configuration
 * Update these values with your Dataverse environment details
 */

const PowerPlatformConfig = {
  // Dataverse environment URL (e.g., https://org12345.crm.dynamics.com)
  environmentUrl: 'https://YOUR_ORG.crm.dynamics.com',
  
  // Azure AD App Registration
  clientId: 'YOUR_AZURE_AD_CLIENT_ID',
  
  // API version for Dataverse Web API
  apiVersion: 'v9.2',
  
  // Table schema names (update prefix if different from 'cr_')
  tables: {
    prompts: 'cr_prompts',
    citations: 'cr_citations',
    evaluations: 'cr_evaluations',
    evaluationScores: 'cr_evaluationscores'
  },
  
  // Column schema names for Prompts table
  promptColumns: {
    id: 'cr_promptid',
    ownerName: 'cr_ownername',
    ownerEmail: 'cr_owneremail',
    promptTitle: 'cr_prompttitle',
    promptText: 'cr_prompttext',
    responseMarkdown: 'cr_responsemarkdown',
    responseText: 'cr_responsetext',
    copilotLink: 'cr_copilotlink',
    source: 'cr_source',
    templateJson: 'cr_templatejson'
  },
  
  // Column schema names for Citations table
  citationColumns: {
    id: 'cr_citationid',
    prompt: 'cr_prompt',
    citationIndex: 'cr_citationindex',
    citationTitle: 'cr_citationtitle',
    citationUrl: 'cr_citationurl',
    citationSnippet: 'cr_citationsnippet',
    sourceType: 'cr_sourcetype'
  },
  
  // Column schema names for Evaluations table
  evaluationColumns: {
    id: 'cr_evaluationid',
    prompt: 'cr_prompt',
    evaluatorName: 'cr_evaluatorname',
    evaluatorEmail: 'cr_evaluatoremail',
    scoresJson: 'cr_scoresjson',
    commentsJson: 'cr_commentsjson',
    overallComment: 'cr_overallcomment',
    isComplete: 'cr_iscomplete'
  },
  
  // Choice field values
  choices: {
    source: {
      m365Copilot: 1,
      other: 2
    },
    sourceType: {
      sharePoint: 1,
      email: 2,
      teams: 3,
      oneDrive: 4,
      web: 5,
      other: 6
    }
  },
  
  // OAuth scopes
  scopes: [
    'openid',
    'profile',
    'email',
    'offline_access'
    // Dataverse scope will be added dynamically based on environmentUrl
  ],
  
  /**
   * Get the Dataverse API scope based on environment URL
   */
  getDataverseScope() {
    return `${this.environmentUrl}/.default`;
  },
  
  /**
   * Get the full API endpoint URL
   */
  getApiEndpoint() {
    return `${this.environmentUrl}/api/data/${this.apiVersion}`;
  }
};

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.PowerPlatformConfig = PowerPlatformConfig;
}
