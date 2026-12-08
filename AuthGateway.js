const crypto = require('crypto');
const { isValidPasswordLength } = require('./validators');
const User = require('./User');

class AuthGateway {
  constructor(options = {}) {
    this.users = new Map();
    this.sessions = new Map();
    const configuredAdmins = options.adminUsernames === undefined
      ? process.env.ADMIN_USERNAMES || ''
      : options.adminUsernames;
    this.adminUsernames = new Set(
      (Array.isArray(configuredAdmins) ? configuredAdmins : configuredAdmins.split(','))
        .map((username) => username.trim())
        .filter(Boolean)
    );
  }

  register(username, password, email = '') {
    if (!username || !isValidPasswordLength(password)) {
      return { ok: false, status: 400, error: 'Invalid username or password' };
    }
    if (this.users.has(username)) {
      return { ok: false, status: 409, error: 'Username already exists' };
    }

    const user = new User(username, username, password, email);
    user.registerUser();
    this.users.set(username, user);
    return { ok: true, user: this.publicUser(user) };
  }

  login(username, password) {
    const user = this.users.get(username);
    if (!user) {
      return { ok: false, status: 401, error: 'Invalid credentials' };
    }

    const loginUser = new User(user.id, username, password, user.email);
    loginUser.storedUser = user.storedUser;
    loginUser.storedPass = user.storedPass;
    if (!loginUser.login()) {
      return { ok: false, status: 401, error: 'Invalid credentials' };
    }

    const token = crypto.randomUUID();
    this.sessions.set(token, username);
    return { ok: true, token, user: this.publicUser(user) };
  }

  logout(token) {
    this.sessions.delete(token);
  }

  getUser(token) {
    if (!token) return null;
    const username = this.sessions.get(token);
    return username ? this.publicUser(this.users.get(username)) : null;
  }

  requireSignIn(req, res, next) {
    const authorization = req.get('authorization') || '';
    const bearerToken = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    const token = req.get('x-session-token') || bearerToken;
    const user = this.getUser(token);
    if (!user) return res.status(401).json({ error: 'Sign-in required' });
    req.user = user;
    req.sessionToken = token;
    return next();
  }

  requireAdmin(req, res, next) {
    if (!req.user) return res.status(401).json({ error: 'Sign-in required' });
    if (!this.adminUsernames.has(req.user.username)) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    return next();
  }

  publicUser(user) {
    if (!user) return null;
    const isAdmin = this.adminUsernames.has(user.username);
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      isAdmin,
      role: isAdmin ? 'admin' : 'student'
    };
  }
}

module.exports = AuthGateway;
