class AdminReviewView {
  constructor(api) {
    this.api = api;
    this.initialized = false;
    this.claim = null;
    this.panel = document.querySelector('#admin-review-view');
    this.message = document.querySelector('#admin-review-message');
    this.details = document.querySelector('#claim-review-details');
  }

  mount(user) {
    this.panel.hidden = user.isAdmin !== true;
    if (this.panel.hidden || this.initialized) return;
    this.initialized = true;

    document.querySelector('#claim-lookup-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const claimId = new FormData(form).get('claimId');
      this.message.textContent = '';
      this.details.replaceChildren();
      try {
        this.claim = await this.api(`/api/claims/${encodeURIComponent(claimId)}`);
        this.renderClaim();
      } catch (error) {
        this.message.textContent = error.message;
      }
    });
  }

  renderClaim() {
    this.details.replaceChildren();
    const card = document.createElement('div');
    card.className = 'claim-details';

    const fields = [
      ['Claim ID', this.claim.id],
      ['Report ID', this.claim.reportId],
      ['Claimant', this.claim.claimant],
      ['Private explanation', this.claim.privateExplanation],
      ['Evidence reviewed', this.claim.evidenceReviewed ? 'Yes' : 'No'],
      ['Status', this.claim.status],
      ['Decided at', this.claim.decidedAt || 'Not decided']
    ];
    fields.forEach(([label, value]) => {
      const paragraph = document.createElement('p');
      const strong = document.createElement('strong');
      strong.textContent = `${label}: `;
      paragraph.append(strong, document.createTextNode(value));
      card.append(paragraph);
    });

    if (this.claim.status === 'PENDING') {
      const actions = document.createElement('div');
      actions.className = 'claim-actions';
      if (!this.claim.evidenceReviewed) {
        actions.append(this.createButton('Record evidence review', () => this.recordReview()));
      }
      actions.append(
        this.createButton('Approve', () => this.decide('APPROVED')),
        this.createButton('Reject', () => this.decide('REJECTED'))
      );
      card.append(actions);
    }

    this.details.append(card);
  }

  createButton(label, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', action);
    return button;
  }

  async recordReview() {
    this.message.textContent = '';
    try {
      this.claim = await this.api(`/api/claims/${encodeURIComponent(this.claim.id)}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ evidenceReviewed: true })
      });
      this.renderClaim();
    } catch (error) {
      this.message.textContent = error.message;
    }
  }

  async decide(decision) {
    this.message.textContent = '';
    try {
      this.claim = await this.api(`/api/claims/${encodeURIComponent(this.claim.id)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision })
      });
      this.renderClaim();
    } catch (error) {
      this.message.textContent = error.message;
    }
  }
}

window.AdminReviewView = AdminReviewView;
