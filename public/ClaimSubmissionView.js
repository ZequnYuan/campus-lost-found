class ClaimSubmissionView {
  constructor(api) {
    this.api = api;
  }

  mount(report, container) {
    container.replaceChildren();
    if (report.type !== 'Found' || report.status !== 'OPEN') return;

    const section = document.createElement('section');
    section.className = 'claim-submission';
    const heading = document.createElement('h3');
    heading.textContent = 'Claim this found item';

    const form = document.createElement('form');
    const label = document.createElement('label');
    label.textContent = 'Private explanation';
    const explanation = document.createElement('textarea');
    explanation.name = 'privateExplanation';
    explanation.required = true;
    label.append(explanation);

    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'Submit claim';
    const message = document.createElement('p');
    message.className = 'message';
    message.setAttribute('role', 'status');
    form.append(label, submit, message);

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const claimForm = event.currentTarget;
      message.textContent = '';
      submit.disabled = true;
      try {
        const claim = await this.api(`/api/reports/${encodeURIComponent(report.id)}/claims`, {
          method: 'POST',
          body: JSON.stringify({ privateExplanation: explanation.value })
        });
        message.style.color = '#237a57';
        message.textContent = `Claim submitted (${claim.status}). Claim ID: ${claim.id}`;
        claimForm.reset();
      } catch (error) {
        message.style.color = '#a83b32';
        message.textContent = error.message;
      } finally {
        submit.disabled = false;
      }
    });

    section.append(heading, form);
    container.append(section);
  }
}

window.ClaimSubmissionView = ClaimSubmissionView;
