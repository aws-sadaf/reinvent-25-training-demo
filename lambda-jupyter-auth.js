// Lambda@Edge function for Jupyter Notebook Cognito authentication
// This is a separate function from your other app to avoid conflicts

export const handler = async (event) => {
  const request = event.Records[0].cf.request;
  
  // Configuration for Jupyter CloudFront
  const CONFIG = {
    clientId: '5v0qrud0830r3euogddl6obe6h',  // Same Cognito user pool
    cognitoDomain: 'https://us-east-1kesoim3dx.auth.us-east-1.amazoncognito.com',
    cloudFrontDomain: 'https://d2m6cpgd98jemp.cloudfront.net',  // Jupyter CloudFront
    cookieName: 'jupyter-auth-token',  // Different cookie to avoid conflicts
    // Paths that don't require authentication (for health checks, static assets)
    publicPaths: ['/static/', '/_static/', '/custom/'],
    // Paths that should bypass Lambda processing after auth check
    apiPaths: ['/api/', '/lab/api/']
  };

  const uri = request.uri;
  const querystring = request.querystring || '';
  
  // Allow public paths without authentication
  for (const publicPath of CONFIG.publicPaths) {
    if (uri.startsWith(publicPath)) {
      return request;
    }
  }
  
  // Handle OAuth callback from Cognito
  if (uri === '/oauth2/idpresponse' && querystring.includes('code=')) {
    // In production, you'd exchange the code for tokens here
    // For now, just set the auth cookie
    return {
      status: '302',
      statusDescription: 'Found',
      headers: {
        'location': [{
          key: 'Location',
          value: CONFIG.cloudFrontDomain + '/tree'  // Redirect to Jupyter home
        }],
        'set-cookie': [{
          key: 'Set-Cookie',
          value: `${CONFIG.cookieName}=authenticated; Path=/; Secure; HttpOnly; Max-Age=86400`
        }],
        'cache-control': [{
          key: 'Cache-Control',
          value: 'no-cache, no-store, must-revalidate'
        }]
      }
    };
  }

  // Check for auth cookie
  const cookies = request.headers.cookie || [];
  let isAuthenticated = false;
  
  for (const cookie of cookies) {
    if (cookie.value && cookie.value.includes(`${CONFIG.cookieName}=authenticated`)) {
      isAuthenticated = true;
      break;
    }
  }

  // Redirect to Cognito login if not authenticated
  if (!isAuthenticated) {
    const redirectUri = `${CONFIG.cloudFrontDomain}/oauth2/idpresponse`;
    const loginUrl = `${CONFIG.cognitoDomain}/login?client_id=${CONFIG.clientId}&response_type=code&scope=openid+email+profile&redirect_uri=${encodeURIComponent(redirectUri)}`;
    
    return {
      status: '302',
      statusDescription: 'Found',
      headers: {
        'location': [{
          key: 'Location',
          value: loginUrl
        }],
        'cache-control': [{
          key: 'Cache-Control',
          value: 'no-cache, no-store, must-revalidate'
        }]
      }
    };
  }

  // User is authenticated, allow request through
  // For API paths, ensure we're not interfering with the request
  for (const apiPath of CONFIG.apiPaths) {
    if (uri.startsWith(apiPath)) {
      // Pass through without modification
      return request;
    }
  }
  
  return request;
};
