class SearchEngine {
  constructor(db) {
    this.db = db;
  }

  search({ q = '', type = '', category = '' } = {}) {
    const clauses = [];
    const params = [];

    if (q.trim()) {
      clauses.push('(LOWER(itemName) LIKE ? OR LOWER(description) LIKE ?)');
      const keyword = `%${q.trim().toLowerCase()}%`;
      params.push(keyword, keyword);
    }
    if (type) {
      clauses.push('type = ?');
      params.push(type);
    }
    if (category) {
      clauses.push('LOWER(category) = LOWER(?)');
      params.push(category);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return this.db.prepare(`
      SELECT id, type, itemName, category, description, date, location, status, createdAt
      FROM reports
      ${where}
      ORDER BY createdAt DESC
    `).all(...params);
  }
}

module.exports = SearchEngine;
