class ClaimController {
  constructor(workflow, auth) {
    this.workflow = workflow;
    this.auth = auth;
  }

  registerRoutes(app) {
    const requireSignIn = this.auth.requireSignIn.bind(this.auth);
    const requireAdmin = this.auth.requireAdmin.bind(this.auth);

    app.post('/api/reports/:reportId/claims', requireSignIn, this.submit.bind(this));
    app.get('/api/claims/:claimId', requireSignIn, this.getById.bind(this));
    app.patch('/api/claims/:claimId/review', requireSignIn, requireAdmin, this.review.bind(this));
    app.post('/api/claims/:claimId/decision', requireSignIn, requireAdmin, this.decide.bind(this));
  }

  submit(req, res) {
    const result = this.workflow.submit(
      req.params.reportId,
      req.user.username,
      req.body.privateExplanation
    );
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.status(201).json(result.claim);
  }

  getById(req, res) {
    const claim = this.workflow.getById(req.params.claimId);
    if (!claim) return res.status(404).json({ error: 'Claim not found' });
    if (claim.claimant !== req.user.username && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You are not allowed to view this claim' });
    }
    return res.json(claim.toJSON());
  }

  review(req, res) {
    if (req.body.evidenceReviewed !== true) {
      return res.status(400).json({ error: 'evidenceReviewed must be true' });
    }
    const result = this.workflow.recordEvidenceReview(req.params.claimId);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.json(result.claim);
  }

  decide(req, res) {
    const result = this.workflow.decide(req.params.claimId, req.body.decision);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.json(result.claim);
  }
}

module.exports = ClaimController;
