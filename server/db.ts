import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import path from 'node:path';

const DB_PATH = path.resolve(process.cwd(), 'quickbank.db');

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    phone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    role TEXT NOT NULL CHECK(role IN ('CUSTOMER', 'ADMIN')) DEFAULT 'CUSTOMER',
    avatar_url TEXT DEFAULT '',
    status TEXT NOT NULL CHECK(status IN ('ACTIVE', 'SUSPENDED')) DEFAULT 'ACTIVE',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    account_number TEXT NOT NULL UNIQUE,
    account_type TEXT NOT NULL CHECK(account_type IN ('CHECKING', 'SAVINGS', 'OPERATIONS')) DEFAULT 'CHECKING',
    balance REAL NOT NULL DEFAULT 0.0,
    available_balance REAL NOT NULL DEFAULT 0.0,
    daily_limit REAL NOT NULL DEFAULT 10000.0,
    daily_transferred REAL NOT NULL DEFAULT 0.0,
    last_transfer_date TEXT DEFAULT '',
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL CHECK(status IN ('ACTIVE', 'FROZEN', 'CLOSED')) DEFAULT 'ACTIVE',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_ref TEXT NOT NULL UNIQUE,
    sender_account_id INTEGER,
    receiver_account_id INTEGER,
    sender_account_number TEXT,
    receiver_account_number TEXT,
    amount REAL NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('TRANSFER', 'DEPOSIT', 'WITHDRAWAL')),
    status TEXT NOT NULL CHECK(status IN ('SUCCESS', 'PENDING', 'FAILED')),
    description TEXT NOT NULL DEFAULT '',
    failure_reason TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (sender_account_id) REFERENCES accounts(id) ON DELETE SET NULL,
    FOREIGN KEY (receiver_account_id) REFERENCES accounts(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('CREDIT', 'DEBIT', 'ALERT', 'SECURITY', 'SYSTEM')),
    is_read INTEGER NOT NULL DEFAULT 0,
    reference_id TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS login_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    ip_address TEXT NOT NULL DEFAULT '127.0.0.1',
    device_info TEXT NOT NULL DEFAULT 'Web Browser',
    status TEXT NOT NULL CHECK(status IN ('SUCCESS', 'FAILED')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER,
    actor_email TEXT NOT NULL DEFAULT 'system@quickbank.io',
    action TEXT NOT NULL,
    target_type TEXT NOT NULL DEFAULT '',
    target_id TEXT NOT NULL DEFAULT '',
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_accounts_user_id ON accounts(user_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_sender ON transactions(sender_account_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_receiver ON transactions(receiver_account_id);
  CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON transactions(created_at);
  CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
`);

function seedInitialData(): void {
  const existing = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (existing.count > 0) {
    return;
  }

  const insertUser = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, phone, address, role, avatar_url, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
  `);

  const insertAccount = db.prepare(`
    INSERT INTO accounts (user_id, account_number, account_type, balance, available_balance, daily_limit, daily_transferred, last_transfer_date, currency, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', 'ACTIVE')
  `);

  const alexHash = bcrypt.hashSync('Alex@2026', 10);
  const priyaHash = bcrypt.hashSync('Priya@2026', 10);
  const marcusHash = bcrypt.hashSync('Marcus@2026', 10);
  const adminHash = bcrypt.hashSync('Admin@2026', 10);

  const alexRes = insertUser.run(
    'Alex Morgan',
    'alex.morgan@quickbank.io',
    alexHash,
    '+1 (415) 890-2418',
    '540 Howard Street, San Francisco, CA 94105',
    'CUSTOMER',
    '/src/assets/images/avatar_customer_profile_1797522461207.jpg'
  );
  const alexId = Number(alexRes.lastInsertRowid);

  const priyaRes = insertUser.run(
    'Priya Nair',
    'priya.nair@quickbank.io',
    priyaHash,
    '+1 (212) 604-9132',
    '210 Mercer Street, New York, NY 10012',
    'CUSTOMER',
    ''
  );
  const priyaId = Number(priyaRes.lastInsertRowid);

  const marcusRes = insertUser.run(
    'Marcus Chen',
    'marcus.chen@quickbank.io',
    marcusHash,
    '+1 (206) 741-5509',
    '1201 Third Avenue, Seattle, WA 98101',
    'CUSTOMER',
    ''
  );
  const marcusId = Number(marcusRes.lastInsertRowid);

  const adminRes = insertUser.run(
    'Elena Vance',
    'admin@quickbank.io',
    adminHash,
    '+1 (415) 555-0100',
    'QuickBank Operations Center, San Francisco, CA',
    'ADMIN',
    '/src/assets/images/avatar_admin_profile_1797522464148.jpg'
  );
  const adminId = Number(adminRes.lastInsertRowid);

  const todayStr = new Date().toISOString().slice(0, 10);

  const alexAccId = Number(
    insertAccount.run(alexId, 'QB-1001-4829-01', 'CHECKING', 24850.0, 24850.0, 10000.0, 1250.0, todayStr).lastInsertRowid
  );
  const priyaAccId = Number(
    insertAccount.run(priyaId, 'QB-1002-7391-04', 'CHECKING', 18420.5, 18420.5, 10000.0, 0.0, todayStr).lastInsertRowid
  );
  const marcusAccId = Number(
    insertAccount.run(marcusId, 'QB-1003-9154-08', 'SAVINGS', 42190.0, 42190.0, 15000.0, 0.0, todayStr).lastInsertRowid
  );
  insertAccount.run(adminId, 'QB-0000-0001-00', 'OPERATIONS', 0.0, 0.0, 0.0, 0.0, todayStr);

  const daysAgo = (d: number) => {
    const dt = new Date(Date.now() - d * 24 * 60 * 60 * 1000);
    return dt.toISOString();
  };

  const insertTxn = db.prepare(`
    INSERT INTO transactions (
      transaction_ref, sender_account_id, receiver_account_id,
      sender_account_number, receiver_account_number, amount, type, status,
      description, failure_reason, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedTxns: Array<[string, number | null, number | null, string, string, number, string, string, string, string, string]> = [
    ['TXN-202612-884101', null, alexAccId, 'EXTERNAL-ACH', 'QB-1001-4829-01', 6200.00, 'DEPOSIT', 'SUCCESS', 'Monthly Payroll Direct Deposit', '', daysAgo(155)],
    ['TXN-202612-884102', alexAccId, priyaAccId, 'QB-1001-4829-01', 'QB-1002-7391-04', 1450.00, 'TRANSFER', 'SUCCESS', 'Shared Studio Rent & Utilities', '', daysAgo(148)],
    ['TXN-202612-884103', null, alexAccId, 'EXTERNAL-ACH', 'QB-1001-4829-01', 6200.00, 'DEPOSIT', 'SUCCESS', 'Monthly Payroll Direct Deposit', '', daysAgo(124)],
    ['TXN-202612-884104', alexAccId, marcusAccId, 'QB-1001-4829-01', 'QB-1003-9154-08', 2100.00, 'TRANSFER', 'SUCCESS', 'Q3 Hardware Reimbursement', '', daysAgo(118)],
    ['TXN-202612-884105', priyaAccId, alexAccId, 'QB-1002-7391-04', 'QB-1001-4829-01', 890.00, 'TRANSFER', 'SUCCESS', 'Client Design Retainer Split', '', daysAgo(92)],
    ['TXN-202612-884106', null, alexAccId, 'EXTERNAL-ACH', 'QB-1001-4829-01', 6400.00, 'DEPOSIT', 'SUCCESS', 'Payroll Direct Deposit', '', daysAgo(63)],
    ['TXN-202612-884107', alexAccId, priyaAccId, 'QB-1001-4829-01', 'QB-1002-7391-04', 1800.00, 'TRANSFER', 'SUCCESS', 'Quarterly Advisory Retainer', '', daysAgo(45)],
    ['TXN-202612-884108', marcusAccId, alexAccId, 'QB-1003-9154-08', 'QB-1001-4829-01', 1500.00, 'TRANSFER', 'SUCCESS', 'Annual Conference Travel Settlement', '', daysAgo(31)],
    ['TXN-202612-884109', alexAccId, priyaAccId, 'QB-1001-4829-01', 'QB-1002-7391-04', 11200.00, 'TRANSFER', 'FAILED', 'Large Equipment Wire Transfer', 'Daily transfer limit (₹10,000.00) exceeded', daysAgo(18)],
    ['TXN-202612-884110', null, alexAccId, 'SIMULATION-TOPUP', 'QB-1001-4829-01', 3500.00, 'DEPOSIT', 'SUCCESS', 'Treasury Reserve Funding', '', daysAgo(9)],
    ['TXN-202612-884111', priyaAccId, alexAccId, 'QB-1002-7391-04', 'QB-1001-4829-01', 640.00, 'TRANSFER', 'SUCCESS', 'Team Offsite Catering Split', '', daysAgo(3)],
    ['TXN-202612-884112', alexAccId, marcusAccId, 'QB-1001-4829-01', 'QB-1003-9154-08', 1250.00, 'TRANSFER', 'SUCCESS', 'Cloud Infrastructure Cost Share', '', daysAgo(0)],
  ];

  for (const row of seedTxns) {
    insertTxn.run(...row);
  }

  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, title, message, type, is_read, reference_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertNotif.run(
    alexId,
    'Transfer Completed',
    'Sent ₹1,250.00 to Marcus Chen (QB-1003-9154-08).',
    'DEBIT',
    0,
    'TXN-202612-884112',
    daysAgo(0)
  );
  insertNotif.run(
    alexId,
    'Money Received',
    'Received ₹640.00 from Priya Nair (QB-1002-7391-04).',
    'CREDIT',
    0,
    'TXN-202612-884111',
    daysAgo(3)
  );
  insertNotif.run(
    alexId,
    'Transfer Declined',
    'Attempted transfer of ₹11,200.00 failed: Daily transfer limit exceeded.',
    'ALERT',
    1,
    'TXN-202612-884109',
    daysAgo(18)
  );
  insertNotif.run(
    marcusId,
    'Money Received',
    'Received ₹1,250.00 from Alex Morgan (QB-1001-4829-01).',
    'CREDIT',
    0,
    'TXN-202612-884112',
    daysAgo(0)
  );

  const insertLogin = db.prepare(`
    INSERT INTO login_history (user_id, ip_address, device_info, status, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  insertLogin.run(alexId, '192.168.1.42', 'Chrome 131 on macOS', 'SUCCESS', daysAgo(1));
  insertLogin.run(alexId, '10.0.14.88', 'Safari Mobile on iOS', 'SUCCESS', daysAgo(4));
  insertLogin.run(adminId, '172.16.0.12', 'Operations Workstation · Chrome', 'SUCCESS', daysAgo(1));

  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (actor_user_id, actor_email, action, target_type, target_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertAudit.run(alexId, 'alex.morgan@quickbank.io', 'TRANSFER_COMPLETED', 'TRANSACTION', 'TXN-202612-884112', 'Transferred ₹1,250.00 to QB-1003-9154-08', daysAgo(0));
  insertAudit.run(alexId, 'alex.morgan@quickbank.io', 'TRANSFER_BLOCKED', 'TRANSACTION', 'TXN-202612-884109', 'Daily limit exceeded on ₹11,200.00 transfer attempt', daysAgo(18));
  insertAudit.run(adminId, 'admin@quickbank.io', 'SYSTEM_AUDIT_REVIEW', 'PLATFORM', 'ALL', 'Routine ledger integrity reconciliation completed', daysAgo(2));
}

function ensureExtendedSampleData(): void {
  const daysAgo = (d: number, hoursOffset = 0) => {
    const dt = new Date(Date.now() - (d * 24 + hoursOffset) * 60 * 60 * 1000);
    return dt.toISOString();
  };
  const todayStr = new Date().toISOString().slice(0, 10);

  const extraCustomers: Array<{
    fullName: string;
    email: string;
    password: string;
    phone: string;
    address: string;
    accountNumber: string;
    accountType: 'CHECKING' | 'SAVINGS';
    balance: number;
    dailyLimit: number;
    dailyTransferred: number;
    joinedDaysAgo: number;
  }> = [
    {
      fullName: 'Sophia Alvarez',
      email: 'sophia.alvarez@quickbank.io',
      password: 'Sophia@2026',
      phone: '+1 (305) 742-8810',
      address: '820 Brickell Key Drive, Apt 14B, Miami, FL 33131',
      accountNumber: 'QB-1004-6182-03',
      accountType: 'SAVINGS',
      balance: 31640.75,
      dailyLimit: 15000.0,
      dailyTransferred: 450.0,
      joinedDaysAgo: 140,
    },
    {
      fullName: "Liam O'Connor",
      email: 'liam.oconnor@quickbank.io',
      password: 'Liam@2026',
      phone: '+1 (617) 491-2204',
      address: '145 Newbury Street, Suite 4, Boston, MA 02116',
      accountNumber: 'QB-1005-3947-12',
      accountType: 'CHECKING',
      balance: 9875.20,
      dailyLimit: 8000.0,
      dailyTransferred: 320.0,
      joinedDaysAgo: 112,
    },
    {
      fullName: 'Amara Okafor',
      email: 'amara.okafor@quickbank.io',
      password: 'Amara@2026',
      phone: '+1 (512) 638-4471',
      address: '401 Congress Avenue, Floor 9, Austin, TX 78701',
      accountNumber: 'QB-1006-8503-19',
      accountType: 'CHECKING',
      balance: 27310.00,
      dailyLimit: 12000.0,
      dailyTransferred: 0.0,
      joinedDaysAgo: 88,
    },
    {
      fullName: 'Noah Lindqvist',
      email: 'noah.lindqvist@quickbank.io',
      password: 'Noah@2026',
      phone: '+1 (312) 809-1156',
      address: '233 South Wacker Drive, Chicago, IL 60606',
      accountNumber: 'QB-1007-2468-05',
      accountType: 'SAVINGS',
      balance: 54920.40,
      dailyLimit: 20000.0,
      dailyTransferred: 0.0,
      joinedDaysAgo: 64,
    },
  ];

  const findUserByEmail = db.prepare('SELECT id FROM users WHERE email = ?');
  const findAccByNum = db.prepare('SELECT id, user_id, account_number FROM accounts WHERE account_number = ?');

  const insertUser = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, phone, address, role, avatar_url, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'CUSTOMER', '', 'ACTIVE', ?)
  `);
  const insertAccount = db.prepare(`
    INSERT INTO accounts (user_id, account_number, account_type, balance, available_balance, daily_limit, daily_transferred, last_transfer_date, currency, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', 'ACTIVE', ?)
  `);

  for (const c of extraCustomers) {
    const existing = findUserByEmail.get(c.email) as { id: number } | undefined;
    if (!existing) {
      const hash = bcrypt.hashSync(c.password, 10);
      const createdAt = daysAgo(c.joinedDaysAgo);
      const userRes = insertUser.run(c.fullName, c.email, hash, c.phone, c.address, createdAt);
      const userId = Number(userRes.lastInsertRowid);
      insertAccount.run(
        userId,
        c.accountNumber,
        c.accountType,
        c.balance,
        c.balance,
        c.dailyLimit,
        c.dailyTransferred,
        todayStr,
        createdAt
      );
    }
  }

  const alex = findAccByNum.get('QB-1001-4829-01') as { id: number; user_id: number; account_number: string } | undefined;
  const priya = findAccByNum.get('QB-1002-7391-04') as { id: number; user_id: number; account_number: string } | undefined;
  const marcus = findAccByNum.get('QB-1003-9154-08') as { id: number; user_id: number; account_number: string } | undefined;
  const sophia = findAccByNum.get('QB-1004-6182-03') as { id: number; user_id: number; account_number: string } | undefined;
  const liam = findAccByNum.get('QB-1005-3947-12') as { id: number; user_id: number; account_number: string } | undefined;
  const amara = findAccByNum.get('QB-1006-8503-19') as { id: number; user_id: number; account_number: string } | undefined;
  const noah = findAccByNum.get('QB-1007-2468-05') as { id: number; user_id: number; account_number: string } | undefined;

  if (!alex || !priya || !marcus || !sophia || !liam || !amara || !noah) {
    return;
  }

  const checkTxn = db.prepare('SELECT id FROM transactions WHERE transaction_ref = ?');
  const insertTxn = db.prepare(`
    INSERT INTO transactions (
      transaction_ref, sender_account_id, receiver_account_id,
      sender_account_number, receiver_account_number, amount, type, status,
      description, failure_reason, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const extraTxns: Array<[string, number | null, number | null, string, string, number, string, string, string, string, string]> = [
    ['TXN-202612-884201', null, sophia.id, 'EXTERNAL-ACH', sophia.account_number, 18500.00, 'DEPOSIT', 'SUCCESS', 'Annual Consulting Bonus Deposit', '', daysAgo(72)],
    ['TXN-202612-884202', null, liam.id, 'EXTERNAL-ACH', liam.account_number, 4850.00, 'DEPOSIT', 'SUCCESS', 'Biweekly Engineering Payroll', '', daysAgo(55)],
    ['TXN-202612-884203', null, amara.id, 'EXTERNAL-ACH', amara.account_number, 12400.00, 'DEPOSIT', 'SUCCESS', 'Product Design Milestone Payout', '', daysAgo(48)],
    ['TXN-202612-884204', null, noah.id, 'EXTERNAL-ACH', noah.account_number, 24000.00, 'DEPOSIT', 'SUCCESS', 'Treasury Yield Distribution', '', daysAgo(40)],
    ['TXN-202612-884205', sophia.id, alex.id, sophia.account_number, alex.account_number, 975.00, 'TRANSFER', 'SUCCESS', 'Analytics Dashboard Licensing Share', '', daysAgo(35)],
    ['TXN-202612-884206', alex.id, liam.id, alex.account_number, liam.account_number, 420.00, 'TRANSFER', 'SUCCESS', 'Frontend QA Sprint Reimbursement', '', daysAgo(27)],
    ['TXN-202612-884207', amara.id, sophia.id, amara.account_number, sophia.account_number, 2350.00, 'TRANSFER', 'SUCCESS', 'Summit Booth Deposit', '', daysAgo(22)],
    ['TXN-202612-884208', noah.id, marcus.id, noah.account_number, marcus.account_number, 3800.00, 'TRANSFER', 'SUCCESS', 'Server Rack Colocation Annual Fee', '', daysAgo(19)],
    ['TXN-202612-884209', liam.id, priya.id, liam.account_number, priya.account_number, 680.00, 'TRANSFER', 'SUCCESS', 'Co-working Desk Lease Split', '', daysAgo(14)],
    ['TXN-202612-884210', sophia.id, amara.id, sophia.account_number, amara.account_number, 29500.00, 'TRANSFER', 'FAILED', 'Commercial Real Estate Escrow Wire', 'Single transfer exceeds ₹25,000.00 automated security screening limit.', daysAgo(11)],
    ['TXN-202612-884211', alex.id, amara.id, alex.account_number, amara.account_number, 780.00, 'TRANSFER', 'SUCCESS', 'UX Usability Testing Honorarium', '', daysAgo(7)],
    ['TXN-202612-884212', noah.id, alex.id, noah.account_number, alex.account_number, 1950.00, 'TRANSFER', 'SUCCESS', 'Q4 Portfolio Advisory Fee', '', daysAgo(5)],
    ['TXN-202612-884213', liam.id, alex.id, liam.account_number, alex.account_number, 320.00, 'TRANSFER', 'PENDING', 'Inter-Account Clearing Settlement', '', daysAgo(1, 4)],
    ['TXN-202612-884214', sophia.id, priya.id, sophia.account_number, priya.account_number, 450.00, 'TRANSFER', 'SUCCESS', 'Brand Identity Typography License', '', daysAgo(0, 6)],
    ['TXN-202612-884215', amara.id, liam.id, amara.account_number, liam.account_number, 1140.00, 'TRANSFER', 'SUCCESS', 'Prototype Hardware Shipment', '', daysAgo(0, 2)],
  ];

  for (const row of extraTxns) {
    if (!checkTxn.get(row[0])) {
      insertTxn.run(...row);
    }
  }

  // Seed additional notifications for Alex & new customers (idempotent by reference_id + user_id)
  const checkNotif = db.prepare('SELECT id FROM notifications WHERE user_id = ? AND reference_id = ?');
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, title, message, type, is_read, reference_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const extraNotifs: Array<[number, string, string, string, number, string, string]> = [
    [alex.user_id, 'Money Received', 'Received ₹1,950.00 from Noah Lindqvist (QB-1007-2468-05).', 'CREDIT', 1, 'TXN-202612-884212', daysAgo(5)],
    [alex.user_id, 'Transfer Pending', 'Incoming clearing settlement of ₹320.00 from Liam O\'Connor is pending.', 'SYSTEM', 0, 'TXN-202612-884213', daysAgo(1, 4)],
    [sophia.user_id, 'Security Screening Alert', 'Transfer of ₹29,500.00 was blocked by fraud threshold controls.', 'ALERT', 0, 'TXN-202612-884210', daysAgo(11)],
    [sophia.user_id, 'Transfer Completed', 'Sent ₹450.00 to Priya Nair (QB-1002-7391-04).', 'DEBIT', 0, 'TXN-202612-884214', daysAgo(0, 6)],
    [liam.user_id, 'Money Received', 'Received ₹1,140.00 from Amara Okafor (QB-1006-8503-19).', 'CREDIT', 0, 'TXN-202612-884215', daysAgo(0, 2)],
  ];

  for (const n of extraNotifs) {
    if (!checkNotif.get(n[0], n[5])) {
      insertNotif.run(...n);
    }
  }

  // Seed additional login history & audit logs only if few entries exist
  const loginCount = (db.prepare('SELECT COUNT(*) as count FROM login_history').get() as { count: number }).count;
  if (loginCount <= 4) {
    const insertLogin = db.prepare(`
      INSERT INTO login_history (user_id, ip_address, device_info, status, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertLogin.run(sophia.user_id, '73.148.22.91', 'Safari 18 on macOS Sequoia', 'SUCCESS', daysAgo(0, 7));
    insertLogin.run(liam.user_id, '64.233.160.14', 'Firefox 133 on Windows 11', 'SUCCESS', daysAgo(1, 5));
    insertLogin.run(amara.user_id, '198.51.100.44', 'Chrome Mobile on Android', 'SUCCESS', daysAgo(0, 3));
    insertLogin.run(noah.user_id, '203.0.113.19', 'Edge 131 on Windows 11', 'SUCCESS', daysAgo(5, 2));
  }

  const checkAudit = db.prepare('SELECT id FROM audit_logs WHERE target_id = ?');
  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (actor_user_id, actor_email, action, target_type, target_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const extraAudits: Array<[number, string, string, string, string, string, string]> = [
    [sophia.user_id, 'sophia.alvarez@quickbank.io', 'FRAUD_THRESHOLD_BLOCK', 'TRANSACTION', 'TXN-202612-884210', 'Blocked ₹29,500.00 wire exceeding ₹25,000 screening limit', daysAgo(11)],
    [noah.user_id, 'noah.lindqvist@quickbank.io', 'TRANSFER_COMPLETED', 'TRANSACTION', 'TXN-202612-884212', 'Transferred ₹1,950.00 to QB-1001-4829-01', daysAgo(5)],
    [amara.user_id, 'amara.okafor@quickbank.io', 'TRANSFER_COMPLETED', 'TRANSACTION', 'TXN-202612-884215', 'Transferred ₹1,140.00 to QB-1005-3947-12', daysAgo(0, 2)],
  ];
  for (const a of extraAudits) {
    if (!checkAudit.get(a[4])) {
      insertAudit.run(...a);
    }
  }

  // Normalize any pre-existing USD/$ text to INR/₹
  db.exec(`
    UPDATE accounts SET currency = 'INR' WHERE currency = 'USD';
    UPDATE transactions SET failure_reason = REPLACE(failure_reason, '$', '₹') WHERE failure_reason LIKE '%$%';
    UPDATE notifications SET message = REPLACE(message, '$', '₹') WHERE message LIKE '%$%';
    UPDATE audit_logs SET details = REPLACE(details, '$', '₹') WHERE details LIKE '%$%';
  `);
}

seedInitialData();
ensureExtendedSampleData();
