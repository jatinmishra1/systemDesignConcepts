import express from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  console.error('Set JWT_SECRET before starting the server');
  process.exit(1);
}

function sendData(res, status, data) {
  res.status(status).json({ data });
}

function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

// Sample data. We store a hash of each password, never the password itself.
const users = [
  { id: 5, name: 'John', email: 'john@example.com', role: 'customer', passwordHash: bcrypt.hashSync('john123', 10) },
  { id: 7, name: 'Priya', email: 'priya@example.com', role: 'customer', passwordHash: bcrypt.hashSync('priya123', 10) },
  { id: 1, name: 'Admin', email: 'admin@example.com', role: 'admin', passwordHash: bcrypt.hashSync('admin123', 10) },
];
const events = [
  { id: 1, name: 'Delhi', availableSeats: 500 },
  { id: 2, name: 'Mumbai', availableSeats: 800 },
];
const bookings = [
  { id: 1, eventId: 1, userId: 5, seats: 2 }, // John's
  { id: 2, eventId: 1, userId: 7, seats: 3 }, // Priya's
];

// Rate limiting: at most `max` requests per caller in each time window
function rateLimit(max, windowMs) {
  const counters = new Map();

  return (req, res, next) => {
    const who = req.userId ?? req.ip;
    const now = Date.now();
    let counter = counters.get(who);

    if (!counter || now >= counter.resetAt) {
      counter = { count: 0, resetAt: now + windowMs };
      counters.set(who, counter);
    }

    counter.count += 1;
    if (counter.count > max) {
      res.set('Retry-After', String(Math.ceil((counter.resetAt - now) / 1000)));
      return sendError(res, 429, 'TOO_MANY_REQUESTS', 'Too many requests, try again later');
    }

    next();
  };
}

// Authentication: who are you? (401 if we don't know)
function authenticate(req, res, next) {
  const header = req.get('Authorization') || '';
  const token = header.replace('Bearer ', '');

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.userId = payload.userId;
    req.role = payload.role;
    next();
  } catch {
    sendError(res, 401, 'UNAUTHENTICATED', 'Please log in');
  }
}

async function login(req, res) {
  const email = req.body?.email;
  const password = req.body?.password;
  if (typeof email !== 'string' || typeof password !== 'string') {
    return sendError(res, 400, 'INVALID_INPUT', 'email and password are required');
  }

  // Same reply for both mistakes
  const user = users.find((u) => u.email === email);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return sendError(res, 401, 'INVALID_LOGIN', 'Wrong email or password');
  }

  const token = jwt.sign({ userId: user.id, role: user.role }, JWT_SECRET, { expiresIn: '1h' });
  sendData(res, 200, { token });
}

// PUBLIC routes: only these work without a token
app.post('/login', rateLimit(5, 60_000), login); // 5 tries per minute

app.get('/events', (req, res) => {
  sendData(res, 200, events);
});

// Every route below this line needs a valid token
app.use(authenticate);

app.get('/bookings', (req, res) => {
  const result = req.role === 'admin' ? bookings : bookings.filter((b) => b.userId === req.userId);
  sendData(res, 200, result);
});

app.get('/bookings/:id', (req, res) => {
  const booking = bookings.find((b) => b.id === Number(req.params.id));
  if (!booking) {
    return sendError(res, 404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  // Authorization: is this booking yours? (403 if not)
  if (booking.userId !== req.userId && req.role !== 'admin') {
    return sendError(res, 403, 'FORBIDDEN', 'This booking is not yours');
  }

  sendData(res, 200, booking);
});

app.delete('/bookings/:id', (req, res) => {
  const index = bookings.findIndex((b) => b.id === Number(req.params.id));
  if (index === -1) {
    return sendError(res, 404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  // Authorization: is this booking yours? (403 if not)
  if (bookings[index].userId !== req.userId && req.role !== 'admin') {
    return sendError(res, 403, 'FORBIDDEN', 'This booking is not yours');
  }

  // Give the seats back, then remove the booking
  const event = events.find((e) => e.id === bookings[index].eventId);
  event.availableSeats += bookings[index].seats;
  bookings.splice(index, 1);
  res.status(204).end();
});

// No route matched, so reply in our usual error shape
app.use((req, res) => {
  sendError(res, 404, 'ROUTE_NOT_FOUND', 'Route not found');
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
