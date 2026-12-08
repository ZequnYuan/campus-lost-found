const crypto = require('crypto');

const REQUIRED_FIELDS = ['itemName', 'category', 'description', 'date', 'location'];

class ReportManager {
  constructor(db) {
    this.db = db;
    this.insertReport = db.prepare(`
      INSERT INTO reports
        (id, type, itemName, category, description, date, location, reporterContact, status, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)
    `);
  }

  submit(input) {
    const missingFields = REQUIRED_FIELDS.filter((field) =>
      typeof input[field] !== 'string' || input[field].trim() === ''
    );

    if (missingFields.length > 0) {
      return { ok: false, status: 400, error: 'Missing required fields', missingFields };
    }

    if (!['Lost', 'Found'].includes(input.type)) {
      return { ok: false, status: 400, error: 'Type must be Lost or Found', missingFields: [] };
    }

    const reportDate = new Date(`${input.date}T23:59:59`);
    if (Number.isNaN(reportDate.getTime())) {
      return { ok: false, status: 400, error: 'Invalid report date', missingFields: [] };
    }

    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (reportDate > today) {
      return { ok: false, status: 400, error: 'The report date cannot be in the future', missingFields: [] };
    }

    if (typeof input.reporterContact !== 'string' || input.reporterContact.trim() === '') {
      return { ok: false, status: 400, error: 'Reporter contact is required', missingFields: ['reporterContact'] };
    }

    const report = {
      id: crypto.randomUUID(),
      type: input.type,
      itemName: input.itemName.trim(),
      category: input.category.trim(),
      description: input.description.trim(),
      date: input.date,
      location: input.location.trim(),
      reporterContact: input.reporterContact.trim(),
      status: 'OPEN',
      createdAt: new Date().toISOString()
    };

    this.insertReport.run(
      report.id, report.type, report.itemName, report.category, report.description,
      report.date, report.location, report.reporterContact, report.createdAt
    );

    return { ok: true, report: this.toPublicReport(report) };
  }

  toPublicReport(report) {
    const { reporterContact, ...publicReport } = report;
    return publicReport;
  }

  getById(id) {
    const report = this.db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
    return report ? this.toPublicReport(report) : null;
  }
}

module.exports = ReportManager;
