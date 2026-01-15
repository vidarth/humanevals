/**
 * Authentication Service for Microsoft/Azure AD OAuth
 * Handles sign-in, token management, and user identity
 */

const AuthService = {
  // Current user state
  _currentUser: null,
  _accessToken: null,
  _tokenExpiry: null,
  
  /**
   * Initialize auth service - check for existing session
   */
  async initialize() {
    try {
      const stored = await chrome.storage.local.get(['authUser', 'authToken', 'authExpiry']);
      
      if (stored.authToken && stored.authExpiry) {
        const expiry = new Date(stored.authExpiry);
        if (expiry > new Date()) {
          this._currentUser = stored.authUser;
          this._accessToken = stored.authToken;
          this._tokenExpiry = expiry;
          console.log('[AuthService] Restored session for:', this._currentUser?.name);
          return true;
        }
      }
      
      console.log('[AuthService] No valid session found');
      return false;
    } catch (error) {
      console.error('[AuthService] Initialize error:', error);
      return false;
    }
  },
  
  /**
   * Sign in with Microsoft OAuth
   */
  async signIn() {
    const config = window.PowerPlatformConfig;
    
    if (!config || !config.clientId || config.clientId === 'YOUR_AZURE_AD_CLIENT_ID') {
      throw new Error('Power Platform not configured. Update services/config.js with your Azure AD client ID.');
    }
    
    const redirectUri = chrome.identity.getRedirectURL();
    const state = this._generateState();
    const codeVerifier = this._generateCodeVerifier();
    const codeChallenge = await this._generateCodeChallenge(codeVerifier);
    
    // Store code verifier for token exchange
    await chrome.storage.local.set({ authCodeVerifier: codeVerifier, authState: state });
    
    // Build authorization URL
    const authUrl = new URL('https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
    authUrl.searchParams.set('client_id', config.clientId);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', [...config.scopes, config.getDataverseScope()].join(' '));
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('prompt', 'select_account');
    
    console.log('[AuthService] Launching auth flow with redirect:', redirectUri);
    
    try {
      // Launch OAuth flow
      const responseUrl = await chrome.identity.launchWebAuthFlow({
        url: authUrl.toString(),
        interactive: true
      });
      
      // Parse response
      const url = new URL(responseUrl);
      const code = url.searchParams.get('code');
      const returnedState = url.searchParams.get('state');
      const error = url.searchParams.get('error');
      
      if (error) {
        throw new Error(`OAuth error: ${error} - ${url.searchParams.get('error_description')}`);
      }
      
      if (returnedState !== state) {
        throw new Error('State mismatch - possible CSRF attack');
      }
      
      if (!code) {
        throw new Error('No authorization code received');
      }
      
      // Exchange code for tokens
      await this._exchangeCodeForTokens(code, codeVerifier, redirectUri);
      
      return this._currentUser;
      
    } catch (error) {
      console.error('[AuthService] Sign in error:', error);
      throw error;
    }
  },
  
  /**
   * Exchange authorization code for tokens
   */
  async _exchangeCodeForTokens(code, codeVerifier, redirectUri) {
    const config = window.PowerPlatformConfig;
    
    const tokenUrl = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
    
    const body = new URLSearchParams({
      client_id: config.clientId,
      grant_type: 'authorization_code',
      code: code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
      scope: [...config.scopes, config.getDataverseScope()].join(' ')
    });
    
    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: body.toString()
    });
    
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Token exchange failed: ${errorData.error_description || errorData.error}`);
    }
    
    const tokens = await response.json();
    
    // Parse ID token to get user info
    const userInfo = this._parseJwt(tokens.id_token);
    
    this._currentUser = {
      id: userInfo.oid || userInfo.sub,
      name: userInfo.name,
      email: userInfo.preferred_username || userInfo.email,
      givenName: userInfo.given_name,
      familyName: userInfo.family_name
    };
    
    this._accessToken = tokens.access_token;
    this._tokenExpiry = new Date(Date.now() + (tokens.expires_in * 1000));
    
    // Store session
    await chrome.storage.local.set({
      authUser: this._currentUser,
      authToken: this._accessToken,
      authExpiry: this._tokenExpiry.toISOString(),
      authRefreshToken: tokens.refresh_token
    });
    
    console.log('[AuthService] Signed in as:', this._currentUser.name);
  },
  
  /**
   * Sign out and clear session
   */
  async signOut() {
    this._currentUser = null;
    this._accessToken = null;
    this._tokenExpiry = null;
    
    await chrome.storage.local.remove([
      'authUser', 
      'authToken', 
      'authExpiry', 
      'authRefreshToken',
      'authCodeVerifier',
      'authState'
    ]);
    
    console.log('[AuthService] Signed out');
  },
  
  /**
   * Get current user (or null if not signed in)
   */
  getCurrentUser() {
    return this._currentUser;
  },
  
  /**
   * Check if user is signed in
   */
  isSignedIn() {
    return this._currentUser !== null && this._accessToken !== null;
  },
  
  /**
   * Alias for isSignedIn - check if authenticated
   */
  async isAuthenticated() {
    await this.initialize();
    return this.isSignedIn();
  },
  
  /**
   * Get access token (refreshing if needed)
   */
  async getAccessToken() {
    if (!this._accessToken) {
      throw new Error('Not signed in');
    }
    
    // Check if token is expired or about to expire (5 min buffer)
    const buffer = 5 * 60 * 1000;
    if (this._tokenExpiry && (this._tokenExpiry.getTime() - buffer) < Date.now()) {
      await this._refreshToken();
    }
    
    return this._accessToken;
  },
  
  /**
   * Refresh the access token
   */
  async _refreshToken() {
    const config = window.PowerPlatformConfig;
    const stored = await chrome.storage.local.get(['authRefreshToken']);
    
    if (!stored.authRefreshToken) {
      throw new Error('No refresh token available - please sign in again');
    }
    
    const tokenUrl = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
    
    const body = new URLSearchParams({
      client_id: config.clientId,
      grant_type: 'refresh_token',
      refresh_token: stored.authRefreshToken,
      scope: [...config.scopes, config.getDataverseScope()].join(' ')
    });
    
    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: body.toString()
    });
    
    if (!response.ok) {
      // Refresh failed - user needs to sign in again
      await this.signOut();
      throw new Error('Session expired - please sign in again');
    }
    
    const tokens = await response.json();
    
    this._accessToken = tokens.access_token;
    this._tokenExpiry = new Date(Date.now() + (tokens.expires_in * 1000));
    
    await chrome.storage.local.set({
      authToken: this._accessToken,
      authExpiry: this._tokenExpiry.toISOString(),
      authRefreshToken: tokens.refresh_token || stored.authRefreshToken
    });
    
    console.log('[AuthService] Token refreshed');
  },
  
  /**
   * Generate random state for CSRF protection
   */
  _generateState() {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return Array.from(array, b => b.toString(16).padStart(2, '0')).join('');
  },
  
  /**
   * Generate code verifier for PKCE
   */
  _generateCodeVerifier() {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return this._base64UrlEncode(array);
  },
  
  /**
   * Generate code challenge from verifier (SHA-256)
   */
  async _generateCodeChallenge(verifier) {
    const encoder = new TextEncoder();
    const data = encoder.encode(verifier);
    const hash = await crypto.subtle.digest('SHA-256', data);
    return this._base64UrlEncode(new Uint8Array(hash));
  },
  
  /**
   * Base64 URL encode
   */
  _base64UrlEncode(array) {
    const base64 = btoa(String.fromCharCode(...array));
    return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  
  /**
   * Parse JWT token
   */
  _parseJwt(token) {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  }
};

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.AuthService = AuthService;
}
