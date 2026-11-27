import Database from 'better-sqlite3';
import { FIELD_LABELS } from './fieldLabels.js';

const TABLE = 'recruitment_positions';
const KEYS = Object.keys(FIELD_LABELS);
const INSERT_KEYS = [...KEYS, 'source_url', 'crawled_at'];

// 生成本地时间字符串：YYYY-MM-DD HH:mm:ss（跟随运行机器的时区）
function localNow() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} `
       + `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function initDb({
  file = 'huatu.db',
  uniqueKeys = null,
  onConflict = 'none',
} = {}) {
  if (onConflict === 'upsert' && !uniqueKeys?.length) {
    throw new Error('onConflict=upsert 时必须提供 uniqueKeys');
  }

  const db = new Database(file);
  // db.pragma('journal_mode = WAL');
  // db.pragma('busy_timeout = 5000');

  // 建表：全部 TEXT；crawled_at 由应用层写入本地时间，DEFAULT 仅作兜底
  db.exec(`
    CREATE TABLE IF NOT EXISTS ${TABLE} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ${KEYS.map((k) => `${k} TEXT`).join(',\n      ')},
      source_url TEXT,
      crawled_at TEXT DEFAULT (datetime('now', 'localtime'))
    );
  `);

  // 唯一索引（去重/upsert 需要）
  if (uniqueKeys?.length) {
    db.exec(
      `CREATE UNIQUE INDEX IF NOT EXISTS uq_${TABLE} ON ${TABLE} (${uniqueKeys.join(', ')});`,
    );
  }

  // 插入语句
  const cols = INSERT_KEYS.join(', ');
  const vals = INSERT_KEYS.map((k) => `@${k}`).join(', ');
  let sql = `INSERT INTO ${TABLE} (${cols}) VALUES (${vals})`;
  if (onConflict === 'ignore') {
    sql = `INSERT OR IGNORE INTO ${TABLE} (${cols}) VALUES (${vals})`;
  } else if (onConflict === 'upsert') {
    const updates = INSERT_KEYS.filter((k) => !uniqueKeys.includes(k))
      .map((k) => `${k} = excluded.${k}`)
      .join(', ');
    sql = `INSERT INTO ${TABLE} (${cols}) VALUES (${vals})
           ON CONFLICT(${uniqueKeys.join(', ')}) DO UPDATE SET ${updates}`;
  }
  const stmt = db.prepare(sql);

  // 补全缺失字段；crawled_at 统一由 localNow() 生成本地时间
  const toParams = (raw) => {
    const params = {};
    for (const k of INSERT_KEYS) params[k] = raw[k] ?? null;
    params.crawled_at = raw.crawled_at ?? localNow();
    return params;
  };

  const insertOne = (raw) => stmt.run(toParams(raw)).changes;

  const insertManyTx = db.transaction((rows) => rows.map(insertOne));
  const insertMany = (rows) => (rows.length ? insertManyTx(rows) : []);

  const close = () => {
    if (db.open) db.close();
  };

  return { db, insertOne, insertMany, close };
}