/**
 * Eval Dimensions Registry
 * Single source-of-truth for all eval dimensions, questions, and rubrics
 */

const EVAL_DIMENSIONS = {
  task_completion: {
    id: 'task_completion',
    title: 'Task Completion',
    questions: [
      { id: 'tc_q1', text: 'Did the response fully address the user\'s request?' },
      { id: 'tc_q2', text: 'Were all explicit instructions followed?' }
    ],
    rubric: {
      scale: [0, 1, 2, 3],
      items: [
        { score: 0, label: 'Failed', definition: 'Did not address the request or violated key constraints' },
        { score: 1, label: 'Partial', definition: 'Addressed some aspects but missed key requirements' },
        { score: 2, label: 'Mostly', definition: 'Addressed most requirements with minor issues' },
        { score: 3, label: 'Complete', definition: 'Fully satisfied all instructions and constraints' }
      ]
    }
  },

  correctness: {
    id: 'correctness',
    title: 'Correctness',
    questions: [
      { id: 'co_q1', text: 'Are the factual claims accurate?' },
      { id: 'co_q2', text: 'Are there any hallucinations or incorrect statements?' }
    ],
    rubric: {
      scale: [0, 1, 2, 3],
      items: [
        { score: 0, label: 'Incorrect', definition: 'Major factual errors or hallucinations' },
        { score: 1, label: 'Partially correct', definition: 'Some errors or unsupported claims' },
        { score: 2, label: 'Mostly correct', definition: 'Minor inaccuracies' },
        { score: 3, label: 'Fully correct', definition: 'No factual issues detected' }
      ]
    }
  },

  relevance: {
    id: 'relevance',
    title: 'Relevance',
    questions: [
      { id: 're_q1', text: 'Is the response focused on the user\'s question?' },
      { id: 're_q2', text: 'Does it avoid unnecessary tangents or filler?' }
    ],
    rubric: {
      scale: [0, 1, 2, 3],
      items: [
        { score: 0, label: 'Off-topic', definition: 'Mostly irrelevant to the request' },
        { score: 1, label: 'Somewhat relevant', definition: 'Partially relevant but includes substantial filler/tangents' },
        { score: 2, label: 'Relevant', definition: 'Mostly on-topic with minor tangents' },
        { score: 3, label: 'Highly relevant', definition: 'Fully focused and well-prioritized' }
      ]
    }
  },

  clarity: {
    id: 'clarity',
    title: 'Clarity',
    questions: [
      { id: 'cl_q1', text: 'Is the response easy to understand?' },
      { id: 'cl_q2', text: 'Is the structure logical and well organized?' }
    ],
    rubric: {
      scale: [0, 1, 2, 3],
      items: [
        { score: 0, label: 'Unclear', definition: 'Difficult to understand or poorly structured' },
        { score: 1, label: 'Somewhat clear', definition: 'Understandable with effort' },
        { score: 2, label: 'Clear', definition: 'Easy to follow' },
        { score: 3, label: 'Very clear', definition: 'Exceptionally well organized and readable' }
      ]
    }
  },

  reasoning: {
    id: 'reasoning',
    title: 'Reasoning Quality',
    questions: [
      { id: 'rs_q1', text: 'Does the reasoning logically support the conclusion?' },
      { id: 'rs_q2', text: 'Are assumptions reasonable and consistent?' }
    ],
    rubric: {
      scale: [0, 1, 2, 3],
      items: [
        { score: 0, label: 'Illogical', definition: 'Reasoning does not support conclusions' },
        { score: 1, label: 'Weak', definition: 'Some logic but major gaps/assumptions' },
        { score: 2, label: 'Sound', definition: 'Mostly coherent with minor gaps' },
        { score: 3, label: 'Strong', definition: 'Clear assumptions and strong logical flow' }
      ]
    }
  },

  tone_style: {
    id: 'tone_style',
    title: 'Tone & Style',
    questions: [
      { id: 'ts_q1', text: 'Does the tone match what the user likely expects?' }
    ],
    rubric: {
      scale: [0, 1, 2, 3],
      items: [
        { score: 0, label: 'Poor fit', definition: 'Tone/style inappropriate or harmful for the context' },
        { score: 1, label: 'Mixed', definition: 'Some mismatch (too formal/casual/harsh, etc.)' },
        { score: 2, label: 'Good', definition: 'Generally appropriate tone and style' },
        { score: 3, label: 'Excellent', definition: 'Perfectly aligned with expected tone/style' }
      ]
    }
  },

  completeness: {
    id: 'completeness',
    title: 'Completeness & Depth',
    questions: [
      { id: 'cp_q1', text: 'Are important aspects missing?' }
    ],
    rubric: {
      scale: [0, 1, 2, 3],
      items: [
        { score: 0, label: 'Incomplete', definition: 'Misses major components' },
        { score: 1, label: 'Partial', definition: 'Covers some but omits important elements' },
        { score: 2, label: 'Adequate', definition: 'Covers most with minor omissions' },
        { score: 3, label: 'Comprehensive', definition: 'Covers all major aspects appropriately' }
      ]
    }
  },

  usefulness: {
    id: 'usefulness',
    title: 'Usefulness / Actionability',
    questions: [
      { id: 'us_q1', text: 'Can the user act on this response effectively?' }
    ],
    rubric: {
      scale: [0, 1, 2, 3],
      items: [
        { score: 0, label: 'Not useful', definition: 'Not actionable or not helpful' },
        { score: 1, label: 'Somewhat useful', definition: 'Limited actionability / unclear next steps' },
        { score: 2, label: 'Useful', definition: 'Actionable and generally helpful' },
        { score: 3, label: 'Very useful', definition: 'Highly actionable and clearly reduces user effort' }
      ]
    }
  }
};

/**
 * Get all dimension IDs
 */
function getAllDimensionIds() {
  return Object.keys(EVAL_DIMENSIONS);
}

/**
 * Get all dimensions as array
 */
function getAllDimensions() {
  return Object.values(EVAL_DIMENSIONS);
}

/**
 * Get a specific dimension by ID
 */
function getDimension(dimensionId) {
  return EVAL_DIMENSIONS[dimensionId] || null;
}

/**
 * Create a deep copy of a dimension for template customization
 */
function cloneDimension(dimensionId) {
  const dimension = EVAL_DIMENSIONS[dimensionId];
  if (!dimension) return null;
  
  return {
    id: dimension.id,
    title: dimension.title,
    questions: dimension.questions.map(q => ({ ...q })),
    rubric: {
      scale: [...dimension.rubric.scale],
      items: dimension.rubric.items.map(item => ({ ...item })),
      custom: false
    }
  };
}

/**
 * Generate a unique template ID
 */
function generateTemplateId() {
  return 'tmpl_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

/**
 * Generate a unique evaluation ID
 */
function generateEvaluationId() {
  return 'eval_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// Export for use in other scripts (will be included inline in sidepanel)
if (typeof window !== 'undefined') {
  window.EvalRegistry = {
    EVAL_DIMENSIONS,
    getAllDimensionIds,
    getAllDimensions,
    getDimension,
    cloneDimension,
    generateTemplateId,
    generateEvaluationId
  };
}
