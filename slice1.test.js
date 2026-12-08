const request = require('supertest');
const { openDatabase } = require('./db');
const createApp = require('./app');
const AuthGateway = require('./AuthGateway');
const ReportManager = require('./ReportManager');
const SearchEngine = require('./SearchEngine');

describe('Slice 1: report and search items', () => {
  let db;
  let app;
  let auth;
  let token;

  beforeEach(async () => {
    db = openDatabase(':memory:');
    auth = new AuthGateway();
    app = createApp(db, { auth });
    await request(app).post('/api/auth/register').send({
      username: 'student01',
      password: 'Pass123!',
      email: 'student01@campus.edu'
    });
    const login = await request(app).post('/api/auth/login').send({
      username: 'student01',
      password: 'Pass123!'
    });
    token = login.body.token;
  });

  afterEach(() => {
    db.close();
  });

  test('AC-R1: a signed-in student saves a complete found report with an ID and time, and it appears in search', async () => {
    // Arrange
    const report = {
      type: 'Found',
      itemName: 'Blue backpack',
      category: 'Bags',
      description: 'Blue backpack found near the library',
      date: '2026-12-01',
      location: 'Library'
    };

    // Act
    const saved = await request(app)
      .post('/api/reports')
      .set('X-Session-Token', token)
      .send(report);
    const search = await request(app)
      .get('/api/reports/search?q=backpack&type=Found')
      .set('X-Session-Token', token);

    // Assert
    expect(saved.status).toBe(201);
    expect(saved.body.id).toBeTruthy();
    expect(saved.body.createdAt).toBeTruthy();
    expect(search.body).toContainEqual(expect.objectContaining({ id: saved.body.id }));
  });

  test('AC-R2: a lost report lists every missing field and saves nothing', () => {
    // Arrange
    const reportManager = new ReportManager(db);

    // Act
    const result = reportManager.submit({ type: 'Lost', itemName: '' });

    // Assert
    expect(result.status).toBe(400);
    expect(result.missingFields).toEqual(
      expect.arrayContaining(['itemName', 'category', 'description', 'date', 'location'])
    );
    expect(db.prepare('SELECT COUNT(*) AS count FROM reports').get().count).toBe(0);
  });

  test('AC-R3: Found backpack search filters results and hides reporter contact', async () => {
    // Arrange
    await request(app)
      .post('/api/reports')
      .set('X-Session-Token', token)
      .send({
        type: 'Found',
        itemName: 'Red backpack',
        category: 'Bags',
        description: 'Found in the student center',
        date: '2026-12-01',
        location: 'Student center'
      });
    await request(app)
      .post('/api/reports')
      .set('X-Session-Token', token)
      .send({
        type: 'Lost',
        itemName: 'Blue backpack',
        category: 'Bags',
        description: 'Lost near class',
        date: '2026-12-01',
        location: 'Science hall'
      });

    // Act
    const search = await request(app)
      .get('/api/reports/search?q=backpack&type=Found&category=Bags')
      .set('X-Session-Token', token);
    const detail = await request(app)
      .get(`/api/reports/${search.body[0].id}`)
      .set('X-Session-Token', token);

    // Assert
    expect(search.status).toBe(200);
    expect(search.body).toHaveLength(1);
    expect(search.body[0].itemName).toBe('Red backpack');
    expect(search.body[0].reporterContact).toBeUndefined();
    expect(detail.body.reporterContact).toBeUndefined();
  });

  test('AC-R4: 1,000 reports can be searched in under 2 seconds', () => {
    // Arrange
    const reportManager = new ReportManager(db);
    const insert = db.prepare(`
      INSERT INTO reports
        (id, type, itemName, category, description, date, location, reporterContact, status, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)
    `);
    db.transaction(() => {
      for (let i = 0; i < 1000; i += 1) {
        insert.run(
          `report-${i}`,
          i % 2 ? 'Lost' : 'Found',
          i === 998 ? 'Backpack' : `Item ${i}`,
          i === 998 ? 'Other' : (i % 3 ? 'Bags' : 'Other'),
          i === 998 ? 'Backpack description' : `Description ${i}`,
          '2026-12-01',
          'Campus',
          'private@campus.edu',
          '2026-12-01T12:00:00.000Z'
        );
      }
    })();
    const searchEngine = new SearchEngine(db);

    // Act
    const startedAt = Date.now();
    const results = searchEngine.search({ q: 'backpack', type: 'Found', category: 'Other' });
    const elapsedMs = Date.now() - startedAt;

    // Assert
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(elapsedMs).toBeLessThan(2000);
  });

  test('AC-R5: a future report date is rejected with 400 and no insert', () => {
    // Arrange
    const reportManager = new ReportManager(db);

    // Act
    const result = reportManager.submit({
      type: 'Found',
      itemName: 'Wallet',
      category: 'Personal',
      description: 'Black wallet',
      date: '2099-01-01',
      location: 'Union',
      reporterContact: 'student01@campus.edu'
    });

    // Assert
    expect(result.status).toBe(400);
    expect(result.error).toBe('The report date cannot be in the future');
    expect(db.prepare('SELECT COUNT(*) AS count FROM reports').get().count).toBe(0);
  });

  test('NFR-04: 100 reports save with unique IDs', () => {
    // Arrange
    const reportManager = new ReportManager(db);

    // Act
    const reports = [];
    for (let i = 0; i < 100; i += 1) {
      reports.push(reportManager.submit({
        type: 'Found',
        itemName: `Item ${i}`,
        category: 'General',
        description: `Description ${i}`,
        date: '2026-12-01',
        location: 'Campus',
        reporterContact: 'student01@campus.edu'
      }).report);
    }

    // Assert
    expect(new Set(reports.map((report) => report.id)).size).toBe(100);
  });
});
