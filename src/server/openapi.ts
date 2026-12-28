/**
 * OpenAPI 3.0.3 specification for the NavPal production backend API.
 * Served publicly at GET /api/openapi.json.
 */
export function buildOpenApiSpec() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'NavPal API',
      version: '2.0.0',
      description:
        'Production backend API for NavPal: persistent PostgreSQL auth & sessions, user-to-user connections, birthday & Indian festival reminders, custom 3D gifts, check-ins, important dates, notifications, and FCM push registration.',
    },
    servers: [{ url: '/api', description: 'NavPal API Base Path' }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Opaque session token returned by /auth/login or /auth/register.',
        },
        sessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'navpal_session',
          description: 'HTTP-only session cookie issued on login/register (requires CSRF Origin/X-Requested-With on mutations).',
        },
      },
    },
    security: [{ bearerAuth: [] }, { sessionCookie: [] }],
    paths: {
      '/health': {
        get: {
          security: [],
          summary: 'Server and database readiness check',
          responses: { '200': { description: 'Healthy' }, '503': { description: 'Database unavailable in production' } },
        },
      },
      '/openapi.json': {
        get: {
          security: [],
          summary: 'OpenAPI 3.0.3 specification',
          responses: { '200': { description: 'OpenAPI JSON document' } },
        },
      },
      '/auth/register': {
        post: {
          security: [],
          summary: 'Register a new NavPal account (persisted with scrypt password hashing)',
          responses: { '201': { description: 'Account created and session issued' }, '409': { description: 'Duplicate account' } },
        },
      },
      '/auth/login': {
        post: {
          security: [],
          summary: 'Sign in with name or email and password',
          responses: { '200': { description: 'Session issued' }, '401': { description: 'Invalid credentials' } },
        },
      },
      '/auth/refresh': {
        post: {
          security: [],
          summary: 'Rotate refresh token and issue a fresh session token pair',
          responses: { '200': { description: 'Rotated session' }, '401': { description: 'Invalid refresh token' } },
        },
      },
      '/auth/logout': {
        post: {
          security: [],
          summary: 'Revoke current session and clear session cookies',
          responses: { '200': { description: 'Logged out' } },
        },
      },
      '/auth/sessions': {
        get: {
          summary: 'List active sessions for the authenticated user',
          responses: { '200': { description: 'Active session metadata (never exposes token hashes)' } },
        },
      },
      '/auth/sessions/{id}': {
        delete: {
          summary: 'Revoke a specific session belonging to the authenticated user',
          responses: { '200': { description: 'Session revoked' }, '404': { description: 'Session not found' } },
        },
      },
      '/auth/login-history': {
        get: {
          summary: 'Fetch login and logout audit history for the authenticated user',
          responses: { '200': { description: 'Recent login events' } },
        },
      },
      '/auth/password-reset/request': {
        post: {
          security: [],
          summary: 'Request a single-use password reset token (30-minute TTL)',
          responses: { '200': { description: 'Generic acknowledgement (prevents account enumeration)' } },
        },
      },
      '/auth/password-reset/confirm': {
        post: {
          security: [],
          summary: 'Confirm password reset token, update password, and revoke active sessions',
          responses: { '200': { description: 'Password updated' }, '400': { description: 'Invalid or expired token' } },
        },
      },
      '/festivals': {
        get: {
          security: [],
          summary: 'Get active and upcoming Indian festivals (Asia/Kolkata)',
          responses: { '200': { description: 'Festival calendar state' } },
        },
      },
      '/festivals/refresh': {
        post: {
          security: [],
          summary: 'Force refresh festival calendar cache (cooldown protected)',
          responses: { '200': { description: 'Refreshed festival state' } },
        },
      },
      '/profile': {
        get: { summary: 'Get authenticated user profile', responses: { '200': { description: 'User profile' } } },
        patch: { summary: 'Update authenticated user profile and preferences', responses: { '200': { description: 'Updated profile' } } },
      },
      '/dashboard': {
        get: { summary: 'Get dashboard summary, stats, reminders, and recent check-ins', responses: { '200': { description: 'Dashboard payload' } } },
      },
      '/occasions': {
        get: { summary: 'List gift occasions', responses: { '200': { description: 'Occasions list' } } },
      },
      '/connections': {
        get: { summary: 'List manual contacts and mutual NavPal user connections', responses: { '200': { description: 'Connections list' } } },
        post: { summary: 'Create a manual contact connection', responses: { '201': { description: 'Created connection' } } },
      },
      '/connections/{id}': {
        patch: { summary: 'Update a connection owned by the user', responses: { '200': { description: 'Updated connection' } } },
        delete: { summary: 'Delete a connection owned by the user', responses: { '200': { description: 'Deleted' } } },
      },
      '/connections/{id}/history': {
        get: { summary: 'List check-in history for a connection', responses: { '200': { description: 'Check-ins list' } } },
      },
      '/users/search': {
        get: { summary: 'Search registered NavPal users (respects privacy & blocks)', responses: { '200': { description: 'Matching public user profiles' } } },
      },
      '/social/requests': {
        get: { summary: 'List incoming and outgoing pending connection requests', responses: { '200': { description: 'Requests list' } } },
        post: { summary: 'Send a connection request to another registered user', responses: { '201': { description: 'Request created' } } },
      },
      '/social/requests/{id}/{action}': {
        post: { summary: 'Accept, reject, or cancel a pending connection request', responses: { '200': { description: 'Updated request' } } },
      },
      '/social/connections/{connectedUserId}': {
        delete: { summary: 'Remove a mutual user-to-user connection', responses: { '200': { description: 'Removed' } } },
      },
      '/social/blocks': {
        get: { summary: 'List blocked users', responses: { '200': { description: 'Blocked list' } } },
        post: { summary: 'Block a user and remove mutual links/requests', responses: { '200': { description: 'Blocked' } } },
      },
      '/social/blocks/{userId}': {
        delete: { summary: 'Unblock a user', responses: { '200': { description: 'Unblocked' } } },
      },
      '/social/preferences': {
        get: { summary: 'Get relationship privacy preferences', responses: { '200': { description: 'Preferences' } } },
        patch: { summary: 'Update relationship privacy preferences', responses: { '200': { description: 'Updated preferences' } } },
      },
      '/important-dates': {
        get: { summary: 'List important dates with IST countdowns (leap-year safe)', responses: { '200': { description: 'Important dates list' } } },
        post: { summary: 'Create a recurring or one-time important date', responses: { '201': { description: 'Created date' } } },
      },
      '/important-dates/{id}': {
        patch: { summary: 'Update an important date', responses: { '200': { description: 'Updated date' } } },
        delete: { summary: 'Delete an important date', responses: { '200': { description: 'Deleted' } } },
      },
      '/checkins': {
        post: { summary: 'Log a meaningful check-in with warmth point caps', responses: { '201': { description: 'Logged check-in' } } },
      },
      '/reminders/{connectionId}/snooze': {
        post: { summary: 'Snooze check-in reminder for a connection', responses: { '200': { description: 'Snoozed' } } },
      },
      '/gifts': {
        get: { summary: 'List gifts created by the user', responses: { '200': { description: 'Gifts list' } } },
        post: { summary: 'Create and optionally wrap a 3D gift', responses: { '201': { description: 'Created gift' } } },
      },
      '/gifts/received': {
        get: { summary: 'List gifts received from other NavPal users', responses: { '200': { description: 'Received gifts' } } },
      },
      '/gifts/{id}': {
        get: { summary: 'Get gift details (accessible to owner or recipient)', responses: { '200': { description: 'Gift object' } } },
        put: { summary: 'Update a gift owned by the user', responses: { '200': { description: 'Updated gift' } } },
        delete: { summary: 'Delete a gift owned by the user', responses: { '200': { description: 'Deleted' } } },
      },
      '/gifts/{id}/send': {
        post: { summary: 'Deliver a gift to a registered user or manual contact and notify recipient', responses: { '200': { description: 'Gift sent' } } },
      },
      '/gifts/{id}/open': {
        post: { summary: 'Mark a received gift as opened and notify the sender', responses: { '200': { description: 'Gift opened' } } },
      },
      '/gifts/{id}/status': {
        patch: { summary: 'Transition gift lifecycle status (draft | wrapped | sent | delivered | opened | archived)', responses: { '200': { description: 'Updated gift' } } },
      },
      '/notifications': {
        get: { summary: 'List persistent notifications and unread count', responses: { '200': { description: 'Notifications list' } } },
      },
      '/notifications/{id}/read': {
        patch: { summary: 'Mark a notification as read', responses: { '200': { description: 'Updated notification' } } },
      },
      '/notifications/read-all': {
        post: { summary: 'Mark all unread notifications as read', responses: { '200': { description: 'Unread count cleared' } } },
      },
      '/notifications/preferences': {
        get: { summary: 'Get notification interval and channel preferences', responses: { '200': { description: 'Preferences' } } },
        patch: { summary: 'Update notification interval and channel preferences', responses: { '200': { description: 'Updated preferences' } } },
      },
      '/device-tokens': {
        get: { summary: 'List active FCM device tokens (masked previews only)', responses: { '200': { description: 'Active tokens' } } },
        post: { summary: 'Register or refresh an FCM browser/device token', responses: { '201': { description: 'Token registered' } } },
        delete: { summary: 'Revoke an FCM device token', responses: { '200': { description: 'Token revoked' } } },
      },
      '/jobs/status': {
        get: { summary: 'Get persistent pg-boss scheduler status and registered jobs', responses: { '200': { description: 'Scheduler status' } } },
      },
    },
  };
}
