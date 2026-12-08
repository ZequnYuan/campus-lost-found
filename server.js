const { openDatabase } = require('./db');
const createApp = require('./app');

const db = openDatabase();
const app = createApp(db);
const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Campus Lost and Found running at http://localhost:${port}`);
});
