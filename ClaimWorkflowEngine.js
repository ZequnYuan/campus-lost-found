const crypto = require('crypto');
const Claim = require('./Claim');

class ClaimWorkflowEngine {
  constructor(db) {
    this.db = db;
    this.findReport = db.prepare('SELECT id, type, status FROM reports WHERE id = ?');
    this.findClaim = db.prepare('SELECT * FROM claims WHERE id = ?');
    this.insertClaim = db.prepare(`
      INSERT INTO claims (id, reportId, claimant, privateExplanation)
      VALUES (?, ?, ?, ?)
    `);
    this.markReviewed = db.prepare(`
      UPDATE claims SET evidenceReviewed = 1
      WHERE id = ? AND status = 'PENDING'
    `);
  }

  submit(reportId, claimant, privateExplanation) {
    if (typeof privateExplanation !== 'string' || privateExplanation.trim() === '') {
      return { ok: false, status: 400, error: 'A private explanation is required' };
    }

    const report = this.findReport.get(reportId);
    if (!report) return { ok: false, status: 404, error: 'Report not found' };
    if (report.type !== 'Found' || report.status !== 'OPEN') {
      return { ok: false, status: 409, error: 'This report is not available to claim' };
    }

    const claim = new Claim({
      id: crypto.randomUUID(),
      reportId,
      claimant,
      privateExplanation: privateExplanation.trim(),
      evidenceReviewed: false,
      status: 'PENDING',
      decidedAt: null
    });

    try {
      this.insertClaim.run(claim.id, claim.reportId, claim.claimant, claim.privateExplanation);
    } catch (error) {
      if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return { ok: false, status: 409, error: 'A pending claim already exists for this item' };
      }
      throw error;
    }

    return { ok: true, claim: claim.toJSON() };
  }

  getById(claimId) {
    const record = this.findClaim.get(claimId);
    return record ? new Claim(record) : null;
  }

  recordEvidenceReview(claimId) {
    const claim = this.getById(claimId);
    if (!claim) return { ok: false, status: 404, error: 'Claim not found' };
    if (claim.status !== 'PENDING') {
      return { ok: false, status: 409, error: 'Only pending claims can be reviewed' };
    }

    const result = this.markReviewed.run(claimId);
    if (result.changes !== 1) {
      return { ok: false, status: 409, error: 'Claim is no longer pending' };
    }
    claim.evidenceReviewed = true;
    return { ok: true, claim: claim.toJSON() };
  }

  decide(claimId, decision) {
    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      return { ok: false, status: 400, error: 'Decision must be APPROVED or REJECTED' };
    }

    const decideTransaction = this.db.transaction(() => {
      const record = this.findClaim.get(claimId);
      if (!record) return { ok: false, status: 404, error: 'Claim not found' };

      const claim = new Claim(record);
      if (decision === 'APPROVED') claim.approve();
      else claim.reject();

      const update = this.db.prepare(`
        UPDATE claims SET status = ?, decidedAt = ?
        WHERE id = ? AND status = 'PENDING'
      `).run(claim.status, claim.decidedAt, claim.id);
      if (update.changes !== 1) {
        return { ok: false, status: 409, error: 'Claim is no longer pending' };
      }

      if (claim.status === 'APPROVED') {
        const reportUpdate = this.db.prepare(`
          UPDATE reports SET status = 'RESOLVED'
          WHERE id = ? AND status = 'OPEN'
        `).run(claim.reportId);
        if (reportUpdate.changes !== 1) {
          throw new Claim.InvalidClaimStateError();
        }
      }

      return { ok: true, claim: claim.toJSON() };
    });

    try {
      return decideTransaction();
    } catch (error) {
      if (error instanceof Claim.EvidenceNotReviewedError) {
        return { ok: false, status: 422, error: error.message };
      }
      if (error instanceof Claim.InvalidClaimStateError) {
        return { ok: false, status: 409, error: error.message };
      }
      throw error;
    }
  }
}

module.exports = ClaimWorkflowEngine;
