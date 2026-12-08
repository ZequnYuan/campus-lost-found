const request = require('supertest');
const { openDatabase } = require('./db');
const createApp = require('./app');
const AuthGateway = require('./AuthGateway');

describe('Slice 2: submit and review claims', () => {
  let db;
  let app;
  let studentToken;
  let otherStudentToken;
  let adminToken;

  async function registerAndSignIn(username, password = 'Pass123!') {
    await request(app).post('/api/auth/register').send({
      username,
      password,
      email: `${username}@campus.edu`
    });
    const response = await request(app).post('/api/auth/login').send({ username, password });
    return response.body.token;
  }

  async function createFoundReport() {
    const response = await request(app)
      .post('/api/reports')
      .set('X-Session-Token', studentToken)
      .send({
        type: 'Found',
        itemName: 'Found wallet',
        category: 'Personal items',
        description: 'Brown wallet found by the library',
        date: '2026-12-01',
        location: 'Library'
      });
    return response.body;
  }

  async function submitClaim(reportId, token = studentToken, explanation = 'It belongs to me.') {
    return request(app)
      .post(`/api/reports/${reportId}/claims`)
      .set('X-Session-Token', token)
      .send({ privateExplanation: explanation });
  }

  beforeEach(async () => {
    db = openDatabase(':memory:');
    const auth = new AuthGateway({ adminUsernames: ['admin01'] });
    app = createApp(db, { auth });
    studentToken = await registerAndSignIn('student01');
    otherStudentToken = await registerAndSignIn('student02');
    adminToken = await registerAndSignIn('admin01');
  });

  afterEach(() => {
    db.close();
  });

  test('ADMIN_USERNAMES: sign-in and session endpoints return isAdmin for allowlisted accounts', async () => {
    // Arrange
    const previousAdminUsernames = process.env.ADMIN_USERNAMES;
    process.env.ADMIN_USERNAMES = 'admin01';
    const envAuth = new AuthGateway();
    const envApp = createApp(db, { auth: envAuth });

    try {
      await request(envApp).post('/api/auth/register').send({
        username: 'admin01',
        password: 'Pass123!',
        email: 'admin01@campus.edu'
      });

      // Act
      const login = await request(envApp).post('/api/auth/login').send({
        username: 'admin01',
        password: 'Pass123!'
      });
      const session = await request(envApp)
        .get('/api/auth/me')
        .set('X-Session-Token', login.body.token);
      const studentSession = await request(app)
        .get('/api/auth/me')
        .set('X-Session-Token', studentToken);

      // Assert
      expect(login.body.user.isAdmin).toBe(true);
      expect(session.body.user.isAdmin).toBe(true);
      expect(studentSession.body.user.isAdmin).toBe(false);
    } finally {
      if (previousAdminUsernames === undefined) delete process.env.ADMIN_USERNAMES;
      else process.env.ADMIN_USERNAMES = previousAdminUsernames;
    }
  });

  test('AC-C1: a student submits an explanation and receives a pending claim', async () => {
    // Arrange
    const report = await createFoundReport();

    // Act
    const response = await submitClaim(report.id);

    // Assert
    expect(response.status).toBe(201);
    expect(response.body.id).toBeTruthy();
    expect(response.body.status).toBe('PENDING');
    expect(response.body.claimant).toBe('student01');
  });

  test('AC-C2: a second claim for an item with a pending claim returns 409', async () => {
    // Arrange
    const report = await createFoundReport();
    await submitClaim(report.id);

    // Act
    const response = await submitClaim(report.id, otherStudentToken, 'I can identify it.');

    // Assert
    expect(response.status).toBe(409);
    expect(response.body.error).toMatch(/pending claim/i);
  });

  test('AC-C3: a student who is not the claimant or an admin gets 403 without the explanation', async () => {
    // Arrange
    const report = await createFoundReport();
    const claim = await submitClaim(report.id);

    // Act
    const response = await request(app)
      .get(`/api/claims/${claim.body.id}`)
      .set('X-Session-Token', otherStudentToken);

    // Assert
    expect(response.status).toBe(403);
    expect(response.body.privateExplanation).toBeUndefined();
  });

  test('AC-C4: approval requires evidence review and resolves the found report', async () => {
    // Arrange
    const report = await createFoundReport();
    const claim = await submitClaim(report.id);

    // Act
    const earlyApproval = await request(app)
      .post(`/api/claims/${claim.body.id}/decision`)
      .set('X-Session-Token', adminToken)
      .send({ decision: 'APPROVED' });
    const claimBeforeReview = db.prepare('SELECT status FROM claims WHERE id = ?').get(claim.body.id);
    const review = await request(app)
      .patch(`/api/claims/${claim.body.id}/review`)
      .set('X-Session-Token', adminToken)
      .send({ evidenceReviewed: true });
    const approval = await request(app)
      .post(`/api/claims/${claim.body.id}/decision`)
      .set('X-Session-Token', adminToken)
      .send({ decision: 'APPROVED' });

    // Assert
    expect(earlyApproval.status).toBe(422);
    expect(claimBeforeReview.status).toBe('PENDING');
    expect(review.status).toBe(200);
    expect(approval.status).toBe(200);
    expect(approval.body.status).toBe('APPROVED');
    expect(db.prepare('SELECT status FROM reports WHERE id = ?').get(report.id).status).toBe('RESOLVED');
  });

  test('AC-C5: rejecting a claim records a decision time and permits a later claim', async () => {
    // Arrange
    const report = await createFoundReport();
    const claim = await submitClaim(report.id);

    // Act
    const rejection = await request(app)
      .post(`/api/claims/${claim.body.id}/decision`)
      .set('X-Session-Token', adminToken)
      .send({ decision: 'REJECTED' });
    const nextClaim = await submitClaim(report.id, otherStudentToken, 'I recognize the wallet.');

    // Assert
    expect(rejection.status).toBe(200);
    expect(rejection.body.status).toBe('REJECTED');
    expect(rejection.body.decidedAt).toBeTruthy();
    expect(nextClaim.status).toBe(201);
    expect(db.prepare('SELECT status FROM reports WHERE id = ?').get(report.id).status).toBe('OPEN');
  });
});
