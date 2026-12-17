import express, { Request, Response, NextFunction } from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { db } from './server/db.ts';
import { accountLockManager } from './server/concurrency.ts';
import { notificationHub } from './server/ws.ts';
import {
  BankingException,
  DailyLimitExceededException,
  FraudAlertException,
  InsufficientFundsException,
  InvalidAccountException,
  TransactionFailedException,
} from './server/exceptions.ts';

const PORT = Number(process.env.PORT || 3000);
const TOKEN_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

const revokedTokens = new Set<string>();
const resetCodes = new Map<string, { code: string; expiresAt: number }>();

interface SessionPayload {
  userId: number;
  role: 'CUSTOMER' | 'ADMIN';
  jti: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  auth?: SessionPayload;
}

function signToken(userId: number, role: 'CUSTOMER' | 'ADMIN'): string {
  const payload: SessionPayload = {
    userId,
    role,
    jti: crypto.randomUUID(),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, signature] = parts;
    const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.userId || !payload.exp || payload.exp < Date.now()) {
      return null;
    }
    if (revokedTokens.has(payload.jti)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const session = verifyToken(token);
  if (!session) {
    res.status(401).json({ error: 'Your session has expired or is invalid. Please sign in again.' });
    return;
  }
  const user = db.prepare('SELECT id, role, status FROM users WHERE id = ?').get(session.userId) as
    | { id: number; role: 'CUSTOMER' | 'ADMIN'; status: string }
    | undefined;
  if (!user || user.status !== 'ACTIVE') {
    res.status(403).json({ error: 'Account access is suspended.' });
    return;
  }
  req.auth = { ...session, role: user.role };
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.role !== 'ADMIN') {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

function generateTxnRef(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomInt(100000, 999999);
  return `TXN-${datePart}-${randPart}`;
}

function generateAccountNumber(): string {
  const mid = crypto.randomInt(1000, 9999);
  const end = crypto.randomInt(10, 99);
  const prefix = crypto.randomInt(1004, 1099);
  return `QB-${prefix}-${mid}-${end}`;
}

function createNotification(
  userId: number,
  title: string,
  message: string,
  type: 'CREDIT' | 'DEBIT' | 'ALERT' | 'SECURITY' | 'SYSTEM',
  referenceId = ''
) {
  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO notifications (user_id, title, message, type, is_read, reference_id, created_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`
    )
    .run(userId, title, message, type, referenceId, now);

  const notif = db
    .prepare('SELECT id, user_id, title, message, type, is_read, reference_id, created_at FROM notifications WHERE id = ?')
    .get(Number(res.lastInsertRowid));

  notificationHub.pushToUser(userId, 'notification:new', notif);
  return notif;
}

function recordAudit(
  actorUserId: number | null,
  actorEmail: string,
  action: string,
  targetType: string,
  targetId: string,
  details: string
) {
  db.prepare(
    `INSERT INTO audit_logs (actor_user_id, actor_email, action, target_type, target_id, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(actorUserId, actorEmail, action, targetType, targetId, details, new Date().toISOString());
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount);
}

function parseValidAvatarUrl(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Invalid profile picture format.' };
  }
  const trimmed = raw.trim();
  if (trimmed === '') {
    return { ok: true, value: '' };
  }
  if (trimmed.startsWith('/src/assets/images/') && !trimmed.includes('..') && trimmed.length <= 240) {
    return { ok: true, value: trimmed };
  }
  if (/^https:\/\//i.test(trimmed) && trimmed.length <= 500) {
    return { ok: true, value: trimmed };
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) && trimmed.length <= 450000) {
    return { ok: true, value: trimmed };
  }
  return {
    ok: false,
    error: 'Profile picture must be a PNG/JPG/WebP image under 320 KB, a built-in portrait, or an HTTPS URL.',
  };
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

function getUserWithAccount(userId: number) {
  const user = db
    .prepare(
      `SELECT id, full_name, email, phone, address, role, avatar_url, status, created_at
       FROM users WHERE id = ?`
    )
    .get(userId) as Record<string, unknown> | undefined;

  if (!user) return null;

  const account = db
    .prepare(
      `SELECT id, user_id, account_number, account_type, balance, available_balance,
              daily_limit, daily_transferred, last_transfer_date, currency, status, created_at
       FROM accounts WHERE user_id = ? LIMIT 1`
    )
    .get(userId) as Record<string, unknown> | undefined;

  return { user, account: account || null };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ==================== AUTH ROUTES ====================
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
      const address = typeof req.body.address === 'string' ? req.body.address.trim() : '';
      const accountType = req.body.accountType === 'SAVINGS' ? 'SAVINGS' : 'CHECKING';

      if (fullName.length < 2 || fullName.length > 80) {
        res.status(400).json({ error: 'Please provide a valid full name (2–80 characters).' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters long.' });
        return;
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email address already exists.' });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const now = new Date().toISOString();
      const todayStr = now.slice(0, 10);

      let newAccountNumber = generateAccountNumber();
      while (db.prepare('SELECT id FROM accounts WHERE account_number = ?').get(newAccountNumber)) {
        newAccountNumber = generateAccountNumber();
      }

      let newUserId = 0;
      db.exec('BEGIN IMMEDIATE');
      try {
        const userResult = db
          .prepare(
            `INSERT INTO users (full_name, email, password_hash, phone, address, role, avatar_url, status, created_at)
             VALUES (?, ?, ?, ?, ?, 'CUSTOMER', '', 'ACTIVE', ?)`
          )
          .run(fullName, email, passwordHash, phone, address, now);

        newUserId = Number(userResult.lastInsertRowid);

        const accResult = db
          .prepare(
            `INSERT INTO accounts (user_id, account_number, account_type, balance, available_balance, daily_limit, daily_transferred, last_transfer_date, currency, status, created_at)
             VALUES (?, ?, ?, 1000.00, 1000.00, 10000.00, 0.00, ?, 'INR', 'ACTIVE', ?)`
          )
          .run(newUserId, newAccountNumber, accountType, todayStr, now);

        const newAccountId = Number(accResult.lastInsertRowid);
        const txnRef = generateTxnRef();

        db.prepare(
          `INSERT INTO transactions (transaction_ref, sender_account_id, receiver_account_id, sender_account_number, receiver_account_number, amount, type, status, description, failure_reason, created_at)
           VALUES (?, NULL, ?, 'QUICKBANK-WELCOME', ?, 1000.00, 'DEPOSIT', 'SUCCESS', 'Welcome Simulation Opening Credit', '', ?)`
        ).run(txnRef, newAccountId, newAccountNumber, now);

        db.prepare(
          `INSERT INTO login_history (user_id, ip_address, device_info, status, created_at)
           VALUES (?, ?, ?, 'SUCCESS', ?)`
        ).run(newUserId, getClientIp(req), req.headers['user-agent']?.slice(0, 120) || 'Web Browser', now);

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const welcomeNotif = createNotification(
        newUserId,
        'Welcome to QuickBank',
        `Your ${accountType.toLowerCase()} account ${newAccountNumber} is active with a ₹1,000.00 simulation opening balance.`,
        'SYSTEM',
        newAccountNumber
      );
      recordAudit(newUserId, email, 'USER_REGISTERED', 'USER', String(newUserId), `Opened ${accountType} account ${newAccountNumber}`);

      const token = signToken(newUserId, 'CUSTOMER');
      const profile = getUserWithAccount(newUserId);
      res.status(201).json({ token, ...profile, latestNotification: welcomeNotif });
    } catch (err) {
      console.error('Register error:', err);
      res.status(500).json({ error: 'Unable to complete registration right now.' });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const user = db
        .prepare('SELECT id, full_name, email, password_hash, role, status FROM users WHERE email = ?')
        .get(email) as
        | { id: number; full_name: string; email: string; password_hash: string; role: 'CUSTOMER' | 'ADMIN'; status: string }
        | undefined;

      const ip = getClientIp(req);
      const device = (req.headers['user-agent'] || 'Web Browser').toString().slice(0, 120);
      const now = new Date().toISOString();

      if (!user) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) {
        db.prepare(
          `INSERT INTO login_history (user_id, ip_address, device_info, status, created_at)
           VALUES (?, ?, ?, 'FAILED', ?)`
        ).run(user.id, ip, device, now);

        createNotification(
          user.id,
          'Failed Sign-In Attempt',
          `An unsuccessful sign-in attempt was detected from ${ip}.`,
          'SECURITY'
        );
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      if (user.status !== 'ACTIVE') {
        res.status(403).json({ error: 'Your user profile is currently suspended. Contact QuickBank Operations.' });
        return;
      }

      db.prepare(
        `INSERT INTO login_history (user_id, ip_address, device_info, status, created_at)
         VALUES (?, ?, ?, 'SUCCESS', ?)`
      ).run(user.id, ip, device, now);

      const loginNotif = createNotification(
        user.id,
        'New Sign-In Detected',
        `Signed in securely from ${ip}.`,
        'SECURITY'
      );
      recordAudit(user.id, user.email, 'USER_LOGIN', 'USER', String(user.id), `Authenticated from ${ip}`);

      const token = signToken(user.id, user.role);
      const profile = getUserWithAccount(user.id);
      res.json({ token, ...profile, latestNotification: loginNotif });
    } catch (err) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Authentication service encountered an error.' });
    }
  });

  app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email) as { id: number; email: string } | undefined;
    if (!user) {
      // Simulation-friendly generic confirmation without revealing account absence or allow explicit demo hint
      res.json({
        message: 'If an account matches this email, a verification code has been generated.',
        simulationCode: null,
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    resetCodes.set(email, { code, expiresAt: Date.now() + 10 * 60 * 1000 });
    recordAudit(user.id, user.email, 'PASSWORD_RESET_REQUESTED', 'USER', String(user.id), 'Generated password recovery verification code');

    res.json({
      message: 'Verification code generated for simulation password reset.',
      simulationCode: code,
    });
  });

  app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
    try {
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';
      const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';

      if (!email || !code || newPassword.length < 8) {
        res.status(400).json({ error: 'Valid email, 6-digit code, and 8+ character new password are required.' });
        return;
      }

      const entry = resetCodes.get(email);
      if (!entry || entry.code !== code || entry.expiresAt < Date.now()) {
        res.status(400).json({ error: 'Verification code is invalid or has expired.' });
        return;
      }

      const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email) as { id: number; email: string } | undefined;
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const hash = await bcrypt.hash(newPassword, 10);
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user.id);
      resetCodes.delete(email);

      createNotification(user.id, 'Password Updated', 'Your QuickBank password was successfully reset.', 'SECURITY');
      recordAudit(user.id, user.email, 'PASSWORD_RESET_COMPLETED', 'USER', String(user.id), 'Completed password recovery reset');

      res.json({ message: 'Password updated successfully. You may now sign in.' });
    } catch {
      res.status(500).json({ error: 'Unable to reset password.' });
    }
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.auth) {
      revokedTokens.add(req.auth.jti);
      const user = db.prepare('SELECT email FROM users WHERE id = ?').get(req.auth.userId) as { email: string } | undefined;
      if (user) {
        recordAudit(req.auth.userId, user.email, 'USER_LOGOUT', 'USER', String(req.auth.userId), 'Signed out securely');
      }
    }
    res.json({ message: 'Signed out cleanly.' });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const profile = getUserWithAccount(req.auth!.userId);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }
    res.json(profile);
  });

  // ==================== CUSTOMER BANKING ROUTES ====================
  app.get('/api/accounts/summary', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const userId = req.auth!.userId;
    const profile = getUserWithAccount(userId);
    if (!profile || !profile.account) {
      res.status(404).json({ error: 'Account record not found.' });
      return;
    }

    const account = profile.account as {
      id: number;
      account_number: string;
      daily_transferred: number;
      last_transfer_date: string;
    };

    // Reset daily_transferred if new day
    const todayStr = new Date().toISOString().slice(0, 10);
    if (account.last_transfer_date !== todayStr) {
      db.prepare('UPDATE accounts SET daily_transferred = 0.0, last_transfer_date = ? WHERE id = ?').run(todayStr, account.id);
      account.daily_transferred = 0;
      account.last_transfer_date = todayStr;
    }

    const receivedRow = db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) as total
         FROM transactions
         WHERE receiver_account_id = ? AND status = 'SUCCESS'`
      )
      .get(account.id) as { total: number };

    const sentRow = db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) as total
         FROM transactions
         WHERE sender_account_id = ? AND status = 'SUCCESS'`
      )
      .get(account.id) as { total: number };

    const recentTransactions = db
      .prepare(
        `SELECT id, transaction_ref, sender_account_id, receiver_account_id,
                sender_account_number, receiver_account_number, amount, type, status,
                description, failure_reason, created_at
         FROM transactions
         WHERE sender_account_id = ? OR receiver_account_id = ?
         ORDER BY datetime(created_at) DESC, id DESC
         LIMIT 6`
      )
      .all(account.id, account.id);

    const allSuccessTxns = db
      .prepare(
        `SELECT sender_account_id, receiver_account_id, amount, created_at
         FROM transactions
         WHERE (sender_account_id = ? OR receiver_account_id = ?) AND status = 'SUCCESS'
         ORDER BY datetime(created_at) ASC`
      )
      .all(account.id, account.id) as Array<{
      sender_account_id: number | null;
      receiver_account_id: number | null;
      amount: number;
      created_at: string;
    }>;

    // Build last 6 months chart series
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const buckets = new Map<string, { month: string; received: number; sent: number }>();
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets.set(key, { month: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, received: 0, sent: 0 });
    }

    for (const tx of allSuccessTxns) {
      const key = tx.created_at.slice(0, 7);
      const bucket = buckets.get(key);
      if (bucket) {
        if (tx.receiver_account_id === account.id) {
          bucket.received = Number((bucket.received + tx.amount).toFixed(2));
        }
        if (tx.sender_account_id === account.id) {
          bucket.sent = Number((bucket.sent + tx.amount).toFixed(2));
        }
      }
    }

    const unreadRow = db
      .prepare('SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(userId) as { count: number };

    res.json({
      user: profile.user,
      account: profile.account,
      metrics: {
        moneyReceived: Number(receivedRow.total.toFixed(2)),
        moneySent: Number(sentRow.total.toFixed(2)),
        unreadNotifications: unreadRow.count,
      },
      monthlyOverview: Array.from(buckets.values()),
      recentTransactions,
    });
  });

  app.get('/api/accounts/lookup', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const accountNumber = typeof req.query.accountNumber === 'string' ? req.query.accountNumber.trim().toUpperCase() : '';
    if (!accountNumber) {
      res.status(400).json({ error: 'Account number is required.' });
      return;
    }

    const row = db
      .prepare(
        `SELECT a.account_number, a.account_type, a.status, u.full_name, u.id as owner_id
         FROM accounts a
         JOIN users u ON u.id = a.user_id
         WHERE a.account_number = ? AND u.role = 'CUSTOMER'`
      )
      .get(accountNumber) as
      | { account_number: string; account_type: string; status: string; full_name: string; owner_id: number }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'No active QuickBank customer account matches that number.' });
      return;
    }

    res.json({
      accountNumber: row.account_number,
      accountType: row.account_type,
      status: row.status,
      recipientName: row.full_name,
      isSelf: row.owner_id === req.auth!.userId,
    });
  });

  app.get('/api/accounts/directory', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT a.account_number, a.account_type, u.full_name
         FROM accounts a
         JOIN users u ON u.id = a.user_id
         WHERE u.role = 'CUSTOMER' AND a.status = 'ACTIVE' AND u.id != ?
         ORDER BY u.full_name ASC`
      )
      .all(req.auth!.userId);
    res.json({ recipients: rows });
  });

  app.post('/api/transactions/transfer', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const senderUserId = req.auth!.userId;
    const recipientAccountNumber =
      typeof req.body.recipientAccountNumber === 'string' ? req.body.recipientAccountNumber.trim().toUpperCase() : '';
    const amountRaw = Number(req.body.amount);
    const description =
      typeof req.body.description === 'string' && req.body.description.trim().length > 0
        ? req.body.description.trim().slice(0, 140)
        : 'Peer-to-Peer Funds Transfer';

    if (!recipientAccountNumber) {
      res.status(400).json({ error: 'Recipient account number is required.', errorCode: 'INVALID_ACCOUNT' });
      return;
    }
    if (!Number.isFinite(amountRaw) || amountRaw <= 0) {
      res.status(400).json({ error: 'Transfer amount must be greater than ₹0.00.', errorCode: 'INVALID_AMOUNT' });
      return;
    }
    const amount = Math.round(amountRaw * 100) / 100;

    const senderProfile = db
      .prepare(
        `SELECT a.id, a.user_id, a.account_number, u.full_name, u.email
         FROM accounts a JOIN users u ON u.id = a.user_id
         WHERE a.user_id = ? LIMIT 1`
      )
      .get(senderUserId) as { id: number; user_id: number; account_number: string; full_name: string; email: string } | undefined;

    if (!senderProfile) {
      res.status(404).json({ error: 'Sender account not found.', errorCode: 'INVALID_ACCOUNT' });
      return;
    }

    if (senderProfile.account_number === recipientAccountNumber) {
      res.status(400).json({ error: 'You cannot transfer funds to your own account.', errorCode: 'INVALID_ACCOUNT' });
      return;
    }

    try {
      const result = await accountLockManager.withAccountLocks(
        [senderProfile.account_number, recipientAccountNumber],
        () => {
          const now = new Date().toISOString();
          const todayStr = now.slice(0, 10);
          const txnRef = generateTxnRef();

          const senderAcc = db
            .prepare('SELECT * FROM accounts WHERE id = ?')
            .get(senderProfile.id) as {
            id: number;
            user_id: number;
            account_number: string;
            balance: number;
            available_balance: number;
            daily_limit: number;
            daily_transferred: number;
            last_transfer_date: string;
            status: string;
          };

          const receiverAcc = db
            .prepare(
              `SELECT a.*, u.full_name as owner_name, u.role as owner_role
               FROM accounts a JOIN users u ON u.id = a.user_id
               WHERE a.account_number = ?`
            )
            .get(recipientAccountNumber) as
            | {
                id: number;
                user_id: number;
                account_number: string;
                balance: number;
                available_balance: number;
                status: string;
                owner_name: string;
                owner_role: string;
              }
            | undefined;

          if (!receiverAcc || receiverAcc.owner_role !== 'CUSTOMER') {
            throw new InvalidAccountException('Recipient account number does not exist in QuickBank.');
          }

          if (senderAcc.status !== 'ACTIVE') {
            throw new InvalidAccountException('Your account is currently frozen and cannot initiate transfers.');
          }

          if (receiverAcc.status !== 'ACTIVE') {
            throw new InvalidAccountException('The recipient account is frozen and cannot receive transfers.');
          }

          const effectiveDailyUsed = senderAcc.last_transfer_date === todayStr ? senderAcc.daily_transferred : 0;

          const recordFailure = (reason: string) => {
            db.prepare(
              `INSERT INTO transactions (
                transaction_ref, sender_account_id, receiver_account_id,
                sender_account_number, receiver_account_number, amount, type, status,
                description, failure_reason, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, 'TRANSFER', 'FAILED', ?, ?, ?)`
            ).run(
              txnRef,
              senderAcc.id,
              receiverAcc.id,
              senderAcc.account_number,
              receiverAcc.account_number,
              amount,
              description,
              reason,
              now
            );

            createNotification(
              senderUserId,
              'Transfer Failed',
              `Transfer of ${formatCurrency(amount)} to ${receiverAcc.account_number} failed: ${reason}`,
              'ALERT',
              txnRef
            );
            recordAudit(senderUserId, senderProfile.email, 'TRANSFER_FAILED', 'TRANSACTION', txnRef, reason);
          };

          // Fraud threshold check
          if (amount > 25000) {
            const msg = 'Single transfer exceeds ₹25,000.00 automated security screening limit.';
            recordFailure(msg);
            throw new FraudAlertException(msg);
          }

          // Daily limit check
          if (effectiveDailyUsed + amount > senderAcc.daily_limit) {
            const remaining = Math.max(0, senderAcc.daily_limit - effectiveDailyUsed);
            const msg = `Daily transfer limit exceeded. Remaining daily allowance: ${formatCurrency(remaining)}.`;
            recordFailure(msg);
            throw new DailyLimitExceededException(msg);
          }

          // Available balance check
          if (senderAcc.available_balance < amount) {
            const msg = `Insufficient funds. Available balance is ${formatCurrency(senderAcc.available_balance)}.`;
            recordFailure(msg);
            throw new InsufficientFundsException(msg);
          }

          // Atomic DB transfer
          db.exec('BEGIN IMMEDIATE');
          try {
            const updatedSenderBalance = Math.round((senderAcc.balance - amount) * 100) / 100;
            const updatedSenderAvail = Math.round((senderAcc.available_balance - amount) * 100) / 100;
            const updatedDaily = Math.round((effectiveDailyUsed + amount) * 100) / 100;

            const updatedReceiverBalance = Math.round((receiverAcc.balance + amount) * 100) / 100;
            const updatedReceiverAvail = Math.round((receiverAcc.available_balance + amount) * 100) / 100;

            const senderUpdate = db
              .prepare(
                `UPDATE accounts
                 SET balance = ?, available_balance = ?, daily_transferred = ?, last_transfer_date = ?
                 WHERE id = ? AND available_balance >= ?`
              )
              .run(updatedSenderBalance, updatedSenderAvail, updatedDaily, todayStr, senderAcc.id, amount);

            if (senderUpdate.changes !== 1) {
              throw new TransactionFailedException('Concurrent balance validation failed. Transfer rolled back.');
            }

            db.prepare(
              `UPDATE accounts
               SET balance = ?, available_balance = ?
               WHERE id = ?`
            ).run(updatedReceiverBalance, updatedReceiverAvail, receiverAcc.id);

            const txnInsert = db
              .prepare(
                `INSERT INTO transactions (
                  transaction_ref, sender_account_id, receiver_account_id,
                  sender_account_number, receiver_account_number, amount, type, status,
                  description, failure_reason, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'TRANSFER', 'SUCCESS', ?, '', ?)`
              )
              .run(
                txnRef,
                senderAcc.id,
                receiverAcc.id,
                senderAcc.account_number,
                receiverAcc.account_number,
                amount,
                description,
                now
              );

            db.exec('COMMIT');

            const transaction = db
              .prepare('SELECT * FROM transactions WHERE id = ?')
              .get(Number(txnInsert.lastInsertRowid));

            const senderNotif = createNotification(
              senderUserId,
              'Money Transferred',
              `Sent ${formatCurrency(amount)} to ${receiverAcc.owner_name} (${receiverAcc.account_number}). New balance: ${formatCurrency(updatedSenderBalance)}.`,
              'DEBIT',
              txnRef
            );

            createNotification(
              receiverAcc.user_id,
              'Money Received',
              `Received ${formatCurrency(amount)} from ${senderProfile.full_name} (${senderAcc.account_number}). New balance: ${formatCurrency(updatedReceiverBalance)}.`,
              'CREDIT',
              txnRef
            );

            recordAudit(
              senderUserId,
              senderProfile.email,
              'TRANSFER_COMPLETED',
              'TRANSACTION',
              txnRef,
              `Transferred ${formatCurrency(amount)} from ${senderAcc.account_number} to ${receiverAcc.account_number}`
            );

            notificationHub.pushToUser(senderUserId, 'balance:updated', {
              balance: updatedSenderBalance,
              availableBalance: updatedSenderAvail,
            });
            notificationHub.pushToUser(receiverAcc.user_id, 'balance:updated', {
              balance: updatedReceiverBalance,
              availableBalance: updatedReceiverAvail,
            });
            notificationHub.pushToAdmins('admin:transaction', transaction);

            return {
              transaction,
              newBalance: updatedSenderBalance,
              availableBalance: updatedSenderAvail,
              dailyTransferred: updatedDaily,
              notification: senderNotif,
            };
          } catch (innerErr) {
            db.exec('ROLLBACK');
            throw innerErr;
          }
        }
      );

      res.status(201).json(result);
    } catch (err) {
      if (err instanceof BankingException) {
        res.status(err.statusCode).json({ error: err.message, errorCode: err.errorCode });
        return;
      }
      console.error('Transfer error:', err);
      res.status(500).json({ error: 'Transfer could not be processed. No funds were deducted.', errorCode: 'TRANSACTION_FAILED' });
    }
  });

  app.post('/api/transactions/deposit', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.auth!.userId;
    const amountRaw = Number(req.body.amount);
    const description =
      typeof req.body.description === 'string' && req.body.description.trim().length > 0
        ? req.body.description.trim().slice(0, 120)
        : 'Simulated Instant Deposit';

    if (!Number.isFinite(amountRaw) || amountRaw <= 0 || amountRaw > 50000) {
      res.status(400).json({ error: 'Simulation deposit amount must be between ₹0.01 and ₹50,000.00.' });
      return;
    }
    const amount = Math.round(amountRaw * 100) / 100;

    const accRow = db
      .prepare(
        `SELECT a.*, u.email FROM accounts a JOIN users u ON u.id = a.user_id WHERE a.user_id = ? LIMIT 1`
      )
      .get(userId) as
      | { id: number; account_number: string; balance: number; available_balance: number; status: string; email: string }
      | undefined;

    if (!accRow) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (accRow.status !== 'ACTIVE') {
      res.status(403).json({ error: 'Frozen accounts cannot accept deposits.' });
      return;
    }

    try {
      const result = await accountLockManager.withAccountLocks([accRow.account_number], () => {
        const freshAcc = db.prepare('SELECT * FROM accounts WHERE id = ?').get(accRow.id) as {
          id: number;
          balance: number;
          available_balance: number;
          account_number: string;
        };
        const newBal = Math.round((freshAcc.balance + amount) * 100) / 100;
        const newAvail = Math.round((freshAcc.available_balance + amount) * 100) / 100;
        const now = new Date().toISOString();
        const txnRef = generateTxnRef();

        db.exec('BEGIN IMMEDIATE');
        try {
          db.prepare('UPDATE accounts SET balance = ?, available_balance = ? WHERE id = ?').run(newBal, newAvail, freshAcc.id);
          const txnRes = db
            .prepare(
              `INSERT INTO transactions (
                transaction_ref, sender_account_id, receiver_account_id,
                sender_account_number, receiver_account_number, amount, type, status,
                description, failure_reason, created_at
              ) VALUES (?, NULL, ?, 'SIMULATION-TOPUP', ?, ?, 'DEPOSIT', 'SUCCESS', ?, '', ?)`
            )
            .run(txnRef, freshAcc.id, freshAcc.account_number, amount, description, now);
          db.exec('COMMIT');

          const transaction = db.prepare('SELECT * FROM transactions WHERE id = ?').get(Number(txnRes.lastInsertRowid));
          const depositNotif = createNotification(
            userId,
            'Funds Added (Simulation)',
            `Credited ${formatCurrency(amount)} to ${freshAcc.account_number}. Updated balance: ${formatCurrency(newBal)}.`,
            'CREDIT',
            txnRef
          );
          recordAudit(userId, accRow.email, 'SIMULATION_DEPOSIT', 'TRANSACTION', txnRef, `Added ${formatCurrency(amount)} to ${freshAcc.account_number}`);
          notificationHub.pushToUser(userId, 'balance:updated', { balance: newBal, availableBalance: newAvail });

          return { transaction, newBalance: newBal, availableBalance: newAvail, notification: depositNotif };
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      });

      res.status(201).json(result);
    } catch (err) {
      console.error('Deposit error:', err);
      res.status(500).json({ error: 'Unable to process simulation deposit.' });
    }
  });

  app.get('/api/transactions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const userId = req.auth!.userId;
    const acc = db.prepare('SELECT id FROM accounts WHERE user_id = ? LIMIT 1').get(userId) as { id: number } | undefined;
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const type = typeof req.query.type === 'string' ? req.query.type.toUpperCase() : 'ALL';
    const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'ALL';
    const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate.trim() : '';
    const toDate = typeof req.query.toDate === 'string' ? req.query.toDate.trim() : '';

    const conditions: string[] = ['(sender_account_id = ? OR receiver_account_id = ?)'];
    const params: Array<string | number> = [acc.id, acc.id];

    if (type !== 'ALL' && ['TRANSFER', 'DEPOSIT', 'WITHDRAWAL'].includes(type)) {
      conditions.push('type = ?');
      params.push(type);
    }
    if (status !== 'ALL' && ['SUCCESS', 'PENDING', 'FAILED'].includes(status)) {
      conditions.push('status = ?');
      params.push(status);
    }
    if (fromDate) {
      conditions.push('date(created_at) >= date(?)');
      params.push(fromDate);
    }
    if (toDate) {
      conditions.push('date(created_at) <= date(?)');
      params.push(toDate);
    }
    if (search) {
      conditions.push(
        '(LOWER(transaction_ref) LIKE ? OR LOWER(description) LIKE ? OR LOWER(sender_account_number) LIKE ? OR LOWER(receiver_account_number) LIKE ?)'
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
    }

    const sql = `
      SELECT id, transaction_ref, sender_account_id, receiver_account_id,
             sender_account_number, receiver_account_number, amount, type, status,
             description, failure_reason, created_at
      FROM transactions
      WHERE ${conditions.join(' AND ')}
      ORDER BY datetime(created_at) DESC, id DESC
      LIMIT 200
    `;

    const transactions = db.prepare(sql).all(...params);
    res.json({ transactions, accountId: acc.id });
  });

  // ==================== NOTIFICATIONS ROUTES ====================
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const userId = req.auth!.userId;
    const notifications = db
      .prepare(
        `SELECT id, user_id, title, message, type, is_read, reference_id, created_at
         FROM notifications
         WHERE user_id = ?
         ORDER BY datetime(created_at) DESC, id DESC
         LIMIT 60`
      )
      .all(userId);

    const unreadRow = db
      .prepare('SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(userId) as { count: number };

    res.json({ notifications, unreadCount: unreadRow.count });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const notifId = Number(req.params.id);
    if (!Number.isInteger(notifId)) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }

    const updated = db
      .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
      .run(notifId, req.auth!.userId);

    if (updated.changes === 0) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    res.json({ success: true });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(req.auth!.userId);
    res.json({ success: true });
  });

  // ==================== PROFILE & SECURITY ROUTES ====================
  app.put('/api/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const userId = req.auth!.userId;
    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body.phone === 'string' ? req.body.phone.trim().slice(0, 32) : '';
    const address = typeof req.body.address === 'string' ? req.body.address.trim().slice(0, 200) : '';
    const rawAvatar = req.body.avatarUrl;
    const dailyLimitRaw = req.body.dailyLimit !== undefined ? Number(req.body.dailyLimit) : undefined;

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      return;
    }

    const currentUser = db.prepare('SELECT email, role, avatar_url FROM users WHERE id = ?').get(userId) as
      | { email: string; role: string; avatar_url: string }
      | undefined;
    if (!currentUser) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    let nextEmail = currentUser.email;
    if (email && email !== currentUser.email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      const conflict = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, userId);
      if (conflict) {
        res.status(409).json({ error: 'Another account already uses this email address.' });
        return;
      }
      nextEmail = email;
    }

    let nextAvatar = currentUser.avatar_url;
    if (rawAvatar !== undefined) {
      const parsedAvatar = parseValidAvatarUrl(rawAvatar);
      if (parsedAvatar.ok === false) {
        res.status(400).json({ error: parsedAvatar.error });
        return;
      }
      nextAvatar = parsedAvatar.value;
    }

    if (dailyLimitRaw !== undefined && currentUser.role === 'CUSTOMER') {
      if (!Number.isFinite(dailyLimitRaw) || dailyLimitRaw < 1000 || dailyLimitRaw > 50000) {
        res.status(400).json({ error: 'Daily transfer limit must be between ₹1,000 and ₹50,000.' });
        return;
      }
      const roundedLimit = Math.round(dailyLimitRaw * 100) / 100;
      db.prepare('UPDATE accounts SET daily_limit = ? WHERE user_id = ?').run(roundedLimit, userId);
    }

    db.prepare('UPDATE users SET full_name = ?, email = ?, phone = ?, address = ?, avatar_url = ? WHERE id = ?').run(
      fullName,
      nextEmail,
      phone,
      address,
      nextAvatar,
      userId
    );

    const profile = getUserWithAccount(userId);
    let profileNotif: unknown = null;
    if (nextEmail !== currentUser.email) {
      profileNotif = createNotification(
        userId,
        'Email Updated',
        `Your QuickBank contact email was changed to ${nextEmail}.`,
        'SECURITY'
      );
    } else if (nextAvatar !== currentUser.avatar_url) {
      profileNotif = createNotification(
        userId,
        'Profile Photo Updated',
        'Your QuickBank profile picture has been updated.',
        'SYSTEM'
      );
    }
    recordAudit(userId, nextEmail, 'PROFILE_UPDATED', 'USER', String(userId), 'Updated profile details');
    res.json({ ...profile, notification: profileNotif });
  });

  app.put('/api/profile/password', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.auth!.userId;
    const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || newPassword.length < 8) {
      res.status(400).json({ error: 'Current password and an 8+ character new password are required.' });
      return;
    }

    const user = db.prepare('SELECT id, email, password_hash FROM users WHERE id = ?').get(userId) as
      | { id: number; email: string; password_hash: string }
      | undefined;

    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextHash = await bcrypt.hash(newPassword, 10);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, userId);
    const passNotif = createNotification(
      userId,
      'Password Changed',
      'Your QuickBank password was updated securely.',
      'SECURITY'
    );
    recordAudit(userId, user.email, 'PASSWORD_CHANGED', 'USER', String(userId), 'Password changed via profile security settings');
    res.json({ message: 'Password updated successfully.', notification: passNotif });
  });

  app.get('/api/profile/login-history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const rows = db
      .prepare(
        `SELECT id, ip_address, device_info, status, created_at
         FROM login_history
         WHERE user_id = ?
         ORDER BY datetime(created_at) DESC, id DESC
         LIMIT 25`
      )
      .all(req.auth!.userId);
    res.json({ history: rows });
  });

  // ==================== ADMIN DASHBOARD ROUTES ====================
  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const customerCount = (
      db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'CUSTOMER'").get() as { count: number }
    ).count;

    const totalTxns = (db.prepare('SELECT COUNT(*) as count FROM transactions').get() as { count: number }).count;
    const failedTxns = (
      db.prepare("SELECT COUNT(*) as count FROM transactions WHERE status = 'FAILED'").get() as { count: number }
    ).count;
    const volumeRow = db
      .prepare("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE status = 'SUCCESS'")
      .get() as { total: number };
    const activeAccounts = (
      db
        .prepare("SELECT COUNT(*) as count FROM accounts a JOIN users u ON u.id = a.user_id WHERE u.role = 'CUSTOMER' AND a.status = 'ACTIVE'")
        .get() as { count: number }
    ).count;
    const frozenAccounts = (
      db
        .prepare("SELECT COUNT(*) as count FROM accounts a JOIN users u ON u.id = a.user_id WHERE u.role = 'CUSTOMER' AND a.status = 'FROZEN'")
        .get() as { count: number }
    ).count;

    const monthlyRows = db
      .prepare(
        `SELECT substr(created_at, 1, 7) as ym,
                SUM(CASE WHEN status = 'SUCCESS' THEN amount ELSE 0 END) as volume,
                COUNT(*) as count,
                SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) as failed
         FROM transactions
         GROUP BY ym
         ORDER BY ym ASC
         LIMIT 12`
      )
      .all() as Array<{ ym: string; volume: number; count: number; failed: number }>;

    res.json({
      kpis: {
        totalCustomers: customerCount,
        totalTransactions: totalTxns,
        totalVolume: Number(volumeRow.total.toFixed(2)),
        activeAccounts,
        frozenAccounts,
        failedTransactions: failedTxns,
      },
      volumeSeries: monthlyRows.map((r) => ({
        month: r.ym,
        volume: Number(r.volume.toFixed(2)),
        transactions: r.count,
        failed: r.failed,
      })),
    });
  });

  app.get('/api/admin/customers', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const customers = db
      .prepare(
        `SELECT u.id as user_id, u.full_name, u.email, u.phone, u.address, u.avatar_url, u.status as user_status, u.created_at,
                a.id as account_id, a.account_number, a.account_type, a.balance, a.available_balance,
                a.daily_limit, a.daily_transferred, a.status as account_status
         FROM users u
         JOIN accounts a ON a.user_id = u.id
         WHERE u.role = 'CUSTOMER'
         ${search ? 'AND (LOWER(u.full_name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(a.account_number) LIKE ?)' : ''}
         ORDER BY u.id ASC`
      )
      .all(...(search ? [`%${search}%`, `%${search}%`, `%${search}%`] : []));

    res.json({ customers });
  });

  app.post('/api/admin/customers', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const phone = typeof req.body.phone === 'string' ? req.body.phone.trim().slice(0, 32) : '';
      const address = typeof req.body.address === 'string' ? req.body.address.trim().slice(0, 200) : '';
      const accountType = req.body.accountType === 'SAVINGS' ? 'SAVINGS' : 'CHECKING';
      const openingBalanceRaw = req.body.openingBalance !== undefined ? Number(req.body.openingBalance) : 10000;
      const dailyLimitRaw = req.body.dailyLimit !== undefined ? Number(req.body.dailyLimit) : 25000;
      const rawAvatar = req.body.avatarUrl ?? '';

      if (fullName.length < 2 || fullName.length > 80) {
        res.status(400).json({ error: 'Customer full name must be between 2 and 80 characters.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please provide a valid customer email address.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Initial password must be at least 8 characters long.' });
        return;
      }
      if (!Number.isFinite(openingBalanceRaw) || openingBalanceRaw < 0 || openingBalanceRaw > 500000) {
        res.status(400).json({ error: 'Opening balance must be between ₹0 and ₹5,00,000.' });
        return;
      }
      if (!Number.isFinite(dailyLimitRaw) || dailyLimitRaw < 1000 || dailyLimitRaw > 50000) {
        res.status(400).json({ error: 'Daily transfer limit must be between ₹1,000 and ₹50,000.' });
        return;
      }

      const parsedAvatar = parseValidAvatarUrl(rawAvatar);
      if (parsedAvatar.ok === false) {
        res.status(400).json({ error: parsedAvatar.error });
        return;
      }

      const conflict = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (conflict) {
        res.status(409).json({ error: 'A user with this email address already exists.' });
        return;
      }

      const openingBalance = Math.round(openingBalanceRaw * 100) / 100;
      const dailyLimit = Math.round(dailyLimitRaw * 100) / 100;
      const passwordHash = await bcrypt.hash(password, 10);
      const now = new Date().toISOString();
      const todayStr = now.slice(0, 10);

      let accountNumber = generateAccountNumber();
      while (db.prepare('SELECT id FROM accounts WHERE account_number = ?').get(accountNumber)) {
        accountNumber = generateAccountNumber();
      }

      let createdUserId = 0;
      let openingTxn: unknown = null;

      db.exec('BEGIN IMMEDIATE');
      try {
        const uRes = db
          .prepare(
            `INSERT INTO users (full_name, email, password_hash, phone, address, role, avatar_url, status, created_at)
             VALUES (?, ?, ?, ?, ?, 'CUSTOMER', ?, 'ACTIVE', ?)`
          )
          .run(fullName, email, passwordHash, phone, address, parsedAvatar.value, now);

        createdUserId = Number(uRes.lastInsertRowid);

        const aRes = db
          .prepare(
            `INSERT INTO accounts (user_id, account_number, account_type, balance, available_balance, daily_limit, daily_transferred, last_transfer_date, currency, status, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 0.00, ?, 'INR', 'ACTIVE', ?)`
          )
          .run(createdUserId, accountNumber, accountType, openingBalance, openingBalance, dailyLimit, todayStr, now);

        const accountId = Number(aRes.lastInsertRowid);
        if (openingBalance > 0) {
          const txnRef = generateTxnRef();
          const tRes = db
            .prepare(
              `INSERT INTO transactions (transaction_ref, sender_account_id, receiver_account_id, sender_account_number, receiver_account_number, amount, type, status, description, failure_reason, created_at)
               VALUES (?, NULL, ?, 'QUICKBANK-OPENING', ?, ?, 'DEPOSIT', 'SUCCESS', 'Admin Onboarded Opening Deposit', '', ?)`
            )
            .run(txnRef, accountId, accountNumber, openingBalance, now);
          openingTxn = db.prepare('SELECT * FROM transactions WHERE id = ?').get(Number(tRes.lastInsertRowid));
        }

        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      const adminUser = db.prepare('SELECT email FROM users WHERE id = ?').get(req.auth!.userId) as { email: string };
      createNotification(
        createdUserId,
        'Welcome to QuickBank',
        `Your ${accountType.toLowerCase()} account ${accountNumber} was opened with balance ${formatCurrency(openingBalance)}.`,
        'SYSTEM',
        accountNumber
      );
      const adminNotif = createNotification(
        req.auth!.userId,
        'Customer Onboarded',
        `Created ${accountType.toLowerCase()} account ${accountNumber} for ${fullName} (${formatCurrency(openingBalance)}).`,
        'SYSTEM',
        accountNumber
      );
      recordAudit(
        req.auth!.userId,
        adminUser.email,
        'ADMIN_CUSTOMER_CREATED',
        'USER',
        String(createdUserId),
        `Onboarded ${fullName} (${email}) with account ${accountNumber}`
      );
      if (openingTxn) {
        notificationHub.pushToAdmins('admin:transaction', openingTxn);
      }

      const customer = db
        .prepare(
          `SELECT u.id as user_id, u.full_name, u.email, u.phone, u.address, u.avatar_url, u.status as user_status, u.created_at,
                  a.id as account_id, a.account_number, a.account_type, a.balance, a.available_balance,
                  a.daily_limit, a.daily_transferred, a.status as account_status
           FROM users u
           JOIN accounts a ON a.user_id = u.id
           WHERE u.id = ?`
        )
        .get(createdUserId);

      res.status(201).json({ customer, notification: adminNotif });
    } catch (err) {
      console.error('Admin create customer error:', err);
      res.status(500).json({ error: 'Unable to create customer account right now.' });
    }
  });

  app.put('/api/admin/customers/:userId', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const targetUserId = Number(req.params.userId);
    if (!Number.isInteger(targetUserId)) {
      res.status(400).json({ error: 'Invalid customer ID.' });
      return;
    }

    const existing = db
      .prepare('SELECT id, email, role, avatar_url FROM users WHERE id = ?')
      .get(targetUserId) as { id: number; email: string; role: string; avatar_url: string } | undefined;

    if (!existing || existing.role !== 'CUSTOMER') {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const phone = typeof req.body.phone === 'string' ? req.body.phone.trim().slice(0, 32) : '';
    const address = typeof req.body.address === 'string' ? req.body.address.trim().slice(0, 200) : '';
    const dailyLimitRaw = req.body.dailyLimit !== undefined ? Number(req.body.dailyLimit) : undefined;
    const rawAvatar = req.body.avatarUrl;

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
      return;
    }

    let nextEmail = existing.email;
    if (email && email !== existing.email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please provide a valid customer email address.' });
        return;
      }
      const conflict = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, targetUserId);
      if (conflict) {
        res.status(409).json({ error: 'Another account already uses this email address.' });
        return;
      }
      nextEmail = email;
    }

    let nextAvatar = existing.avatar_url;
    if (rawAvatar !== undefined) {
      const parsedAvatar = parseValidAvatarUrl(rawAvatar);
      if (parsedAvatar.ok === false) {
        res.status(400).json({ error: parsedAvatar.error });
        return;
      }
      nextAvatar = parsedAvatar.value;
    }

    if (dailyLimitRaw !== undefined) {
      if (!Number.isFinite(dailyLimitRaw) || dailyLimitRaw < 1000 || dailyLimitRaw > 50000) {
        res.status(400).json({ error: 'Daily transfer limit must be between ₹1,000 and ₹50,000.' });
        return;
      }
      const roundedLimit = Math.round(dailyLimitRaw * 100) / 100;
      db.prepare('UPDATE accounts SET daily_limit = ? WHERE user_id = ?').run(roundedLimit, targetUserId);
    }

    db.prepare('UPDATE users SET full_name = ?, email = ?, phone = ?, address = ?, avatar_url = ? WHERE id = ?').run(
      fullName,
      nextEmail,
      phone,
      address,
      nextAvatar,
      targetUserId
    );

    const adminUser = db.prepare('SELECT email FROM users WHERE id = ?').get(req.auth!.userId) as { email: string };
    createNotification(
      targetUserId,
      'Customer Details Updated',
      'Your QuickBank contact details were updated by QuickBank Operations.',
      'SYSTEM'
    );
    const adminNotif = createNotification(
      req.auth!.userId,
      'Customer Details Saved',
      `Updated profile details for ${fullName}.`,
      'SYSTEM'
    );
    recordAudit(
      req.auth!.userId,
      adminUser.email,
      'ADMIN_CUSTOMER_UPDATED',
      'USER',
      String(targetUserId),
      `Updated customer profile details for ${nextEmail}`
    );

    const customer = db
      .prepare(
        `SELECT u.id as user_id, u.full_name, u.email, u.phone, u.address, u.avatar_url, u.status as user_status, u.created_at,
                a.id as account_id, a.account_number, a.account_type, a.balance, a.available_balance,
                a.daily_limit, a.daily_transferred, a.status as account_status
         FROM users u
         JOIN accounts a ON a.user_id = u.id
         WHERE u.id = ?`
      )
      .get(targetUserId);

    res.json({ customer, notification: adminNotif });
  });

  app.get('/api/admin/transactions', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'ALL';
    const type = typeof req.query.type === 'string' ? req.query.type.toUpperCase() : 'ALL';

    const conditions: string[] = ['1=1'];
    const params: Array<string> = [];

    if (status !== 'ALL' && ['SUCCESS', 'PENDING', 'FAILED'].includes(status)) {
      conditions.push('status = ?');
      params.push(status);
    }
    if (type !== 'ALL' && ['TRANSFER', 'DEPOSIT', 'WITHDRAWAL'].includes(type)) {
      conditions.push('type = ?');
      params.push(type);
    }
    if (search) {
      conditions.push(
        '(LOWER(transaction_ref) LIKE ? OR LOWER(description) LIKE ? OR LOWER(sender_account_number) LIKE ? OR LOWER(receiver_account_number) LIKE ?)'
      );
      const pattern = `%${search}%`;
      params.push(pattern, pattern, pattern, pattern);
    }

    const transactions = db
      .prepare(
        `SELECT id, transaction_ref, sender_account_number, receiver_account_number,
                amount, type, status, description, failure_reason, created_at
         FROM transactions
         WHERE ${conditions.join(' AND ')}
         ORDER BY datetime(created_at) DESC, id DESC
         LIMIT 250`
      )
      .all(...params);

    res.json({ transactions });
  });

  // Note: Admins can ONLY toggle account status (ACTIVE <-> FROZEN). No balance mutation endpoints exist.
  app.patch('/api/admin/accounts/:accountId/status', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
    const accountId = Number(req.params.accountId);
    const nextStatus = req.body.status === 'FROZEN' ? 'FROZEN' : req.body.status === 'ACTIVE' ? 'ACTIVE' : null;

    if (!Number.isInteger(accountId) || !nextStatus) {
      res.status(400).json({ error: 'Valid account ID and target status (ACTIVE or FROZEN) are required.' });
      return;
    }

    const account = db
      .prepare(
        `SELECT a.id, a.user_id, a.account_number, u.role
         FROM accounts a JOIN users u ON u.id = a.user_id
         WHERE a.id = ?`
      )
      .get(accountId) as { id: number; user_id: number; account_number: string; role: string } | undefined;

    if (!account || account.role !== 'CUSTOMER') {
      res.status(404).json({ error: 'Customer account not found.' });
      return;
    }

    db.prepare('UPDATE accounts SET status = ? WHERE id = ?').run(nextStatus, accountId);

    const adminUser = db.prepare('SELECT email FROM users WHERE id = ?').get(req.auth!.userId) as { email: string };
    recordAudit(
      req.auth!.userId,
      adminUser.email,
      nextStatus === 'FROZEN' ? 'ACCOUNT_FROZEN' : 'ACCOUNT_ACTIVATED',
      'ACCOUNT',
      account.account_number,
      `Administrator set account ${account.account_number} status to ${nextStatus}`
    );

    createNotification(
      account.user_id,
      nextStatus === 'FROZEN' ? 'Account Frozen' : 'Account Reactivated',
      nextStatus === 'FROZEN'
        ? `Your account ${account.account_number} has been placed on hold by QuickBank Operations.`
        : `Your account ${account.account_number} is now active.`,
      'SYSTEM',
      account.account_number
    );

    notificationHub.pushToUser(account.user_id, 'account:status', { status: nextStatus });
    res.json({ accountId, status: nextStatus });
  });

  app.get('/api/admin/logs', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    const auditLogs = db
      .prepare(
        `SELECT id, actor_email, action, target_type, target_id, details, created_at
         FROM audit_logs
         ORDER BY datetime(created_at) DESC, id DESC
         LIMIT 100`
      )
      .all();

    const loginLogs = db
      .prepare(
        `SELECT l.id, u.full_name, u.email, u.role, l.ip_address, l.device_info, l.status, l.created_at
         FROM login_history l
         JOIN users u ON u.id = l.user_id
         ORDER BY datetime(l.created_at) DESC, l.id DESC
         LIMIT 60`
      )
      .all();

    res.json({ auditLogs, loginLogs });
  });

  // ==================== HTTP + WEBSOCKET + VITE ====================
  const httpServer = http.createServer(app);
  notificationHub.init(httpServer, (token) => {
    const session = verifyToken(token);
    if (!session) return null;
    return { userId: session.userId, role: session.role };
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`QuickBank server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QuickBank server:', err);
  process.exit(1);
});
