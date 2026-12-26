import crypto from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

export const User = mongoose.model('mern_user', new mongoose.Schema({
  name: { type: String, required: true, maxlength: 60 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  hash: { type: String, required: true },
  paymentDetails: { type: String, maxlength: 300 },
  demo: Boolean,
  createdAt: { type: Date, default: Date.now },
}));
export const newToken = () => crypto.randomBytes(24).toString('hex');

const attempts = new Map();   // slows down password guessing
function limit(req) {
  const now = Date.now();
  const a = attempts.get(req.ip);
  const next = a && now - a.start < 900000 ? { start: a.start, n: a.n + 1 } : { start: now, n: 1 };
  attempts.set(req.ip, next);
  if (next.n > 10) throw Object.assign(new Error('Too many tries. Wait 15 minutes'), { status: 429 });
}
const fail = (message, status = 401) => { throw Object.assign(new Error(message), { status }); };
function signIn(req, res, user) {
  res.cookie('session', jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' }),
    { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 7 * 86400000 });
  res.json({ name: user.name });
}

export function auth(app, Invoice) {
  app.post('/api/auth/register', async (req, res) => {
    limit(req);
    const { name, email, password, paymentDetails, code } = req.body;
    if (process.env.SIGNUP_CODE && code !== process.env.SIGNUP_CODE) fail('Wrong signup code');
    if (typeof password !== 'string' || password.length < 8) fail('Password needs at least 8 characters', 400);
    if (await User.exists({ email: String(email).toLowerCase().trim() })) fail('That email is already registered', 409);
    const first = !(await User.exists({ demo: { $ne: true } }));
    const user = await User.create({ name, email, paymentDetails, hash: await bcrypt.hash(password, 12) });
    if (first) await Invoice.updateMany({ owner: null }, { owner: user._id });   // keep your old invoices
    signIn(req, res, user);
  });

  app.post('/api/auth/login', async (req, res) => {
    limit(req);
    const user = await User.findOne({ email: String(req.body.email).toLowerCase().trim() });
    if (!user || !(await bcrypt.compare(String(req.body.password), user.hash))) fail('Wrong email or password');
    signIn(req, res, user);
  });

  // each visitor gets a private throwaway account with sample data
  app.post('/api/auth/demo', async (req, res) => {
    limit(req);
    const old = await User.find({ demo: true, createdAt: { $lt: new Date(Date.now() - 86400000) } });
    const ids = old.map((u) => u._id);
    await Invoice.deleteMany({ owner: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
    const user = await User.create({ name: 'Demo Freelancer', email: `${newToken()}@demo.invalid`, hash: 'no-password-login', demo: true });
    const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    const rows = [['Acme Studio', 120000, -16], ['Bluebird Cafe', 30000, -5], ['Kite Labs', 85000, 4]];
    await Invoice.create(rows.map(([client, cents, d]) =>
      ({ owner: user._id, token: newToken(), client, cents, dueDate: day(d), email: 'client@example.com' })));
    signIn(req, res, user);
  });

  app.post('/api/auth/logout', (req, res) => res.clearCookie('session').json({}));
}

export async function requireLogin(req, res, next) {
  const token = req.headers.cookie?.match(/(?:^|; )session=([^;]+)/)?.[1];
  try {
    req.user = await User.findById(jwt.verify(token, process.env.JWT_SECRET).id);
  } catch { /* not logged in */ }
  if (!req.user) return res.status(401).json({ message: 'Please log in' });
  next();
}
