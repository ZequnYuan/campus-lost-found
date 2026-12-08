class EvidenceNotReviewedError extends Error {
  constructor() {
    super('Evidence must be reviewed before approval');
    this.name = 'EvidenceNotReviewedError';
  }
}

class InvalidClaimStateError extends Error {
  constructor() {
    super('Only pending claims can be decided');
    this.name = 'InvalidClaimStateError';
  }
}

class Claim {
  constructor(record) {
    this.id = record.id;
    this.reportId = record.reportId;
    this.claimant = record.claimant;
    this.privateExplanation = record.privateExplanation;
    this.evidenceReviewed = Boolean(record.evidenceReviewed);
    this.status = record.status;
    this.decidedAt = record.decidedAt;
  }

  approve(decidedAt = new Date().toISOString()) {
    if (this.status !== 'PENDING') throw new InvalidClaimStateError();
    if (!this.evidenceReviewed) throw new EvidenceNotReviewedError();
    this.status = 'APPROVED';
    this.decidedAt = decidedAt;
  }

  reject(decidedAt = new Date().toISOString()) {
    if (this.status !== 'PENDING') throw new InvalidClaimStateError();
    this.status = 'REJECTED';
    this.decidedAt = decidedAt;
  }

  toJSON() {
    return {
      id: this.id,
      reportId: this.reportId,
      claimant: this.claimant,
      privateExplanation: this.privateExplanation,
      evidenceReviewed: this.evidenceReviewed,
      status: this.status,
      decidedAt: this.decidedAt
    };
  }
}

Claim.EvidenceNotReviewedError = EvidenceNotReviewedError;
Claim.InvalidClaimStateError = InvalidClaimStateError;

module.exports = Claim;
