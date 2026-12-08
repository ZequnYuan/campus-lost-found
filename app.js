const express = require('express');
const path = require('path');
const AuthGateway = require('./AuthGateway');
const ReportManager = require('./ReportManager');
const SearchEngine = require('./SearchEngine');
const ClaimWorkflowEngine = require('./ClaimWorkflowEngine');
const ClaimController = require('./ClaimController');

function createApp(db, options = {}) {
  const app = express();
  const auth = options.auth || new AuthGateway();
  const reportManager = new ReportManager(db);
  const searchEngine = new SearchEngine(db);
  const claimWorkflow = new ClaimWorkflowEngine(db);
  const claimController = new ClaimController(claimWorkflow, auth);

  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  app.post('/api/auth/register', (req, res) => {
    const result = auth.register(req.body.username, req.body.password, req.body.email);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(201).json({ user: result.user });
  });

  app.post('/api/auth/login', (req, res) => {
    const result = auth.login(req.body.username, req.body.password);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.json({ token: result.token, user: result.user });
  });

  app.post('/api/auth/logout', (req, res) => {
    const authorization = req.get('authorization') || '';
    const bearerToken = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    auth.logout(req.get('x-session-token') || bearerToken);
    return res.status(204).end();
  });

  app.get('/api/auth/me', auth.requireSignIn.bind(auth), (req, res) => {
    return res.json({ user: req.user });
  });

  app.post('/api/reports', auth.requireSignIn.bind(auth), (req, res) => {
    const result = reportManager.submit({
      ...req.body,
      reporterContact: req.body.reporterContact || req.user.email
    });
    if (!result.ok) {
      return res.status(result.status).json({
        error: result.error,
        missingFields: result.missingFields
      });
    }
    return res.status(201).json(result.report);
  });

  app.get('/api/reports/search', auth.requireSignIn.bind(auth), (req, res) => {
    return res.json(searchEngine.search(req.query));
  });

  app.get('/api/reports/:id', auth.requireSignIn.bind(auth), (req, res) => {
    const report = reportManager.getById(req.params.id);
    if (!report) return res.status(404).json({ error: 'Report not found' });
    return res.json(report);
  });

  claimController.registerRoutes(app);

  return app;
}

module.exports = createApp;
