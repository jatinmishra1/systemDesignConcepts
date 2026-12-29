import express from 'express';
import jwt from 'jsonwebtoken';

const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  console.error('Set JWT_SECRET before starting the server');
  process.exit(1);
}

const events = [
  { id: 1, name: 'Delhi', availableSeats: 500 },
  { id: 2, name: 'Mumbai', availableSeats: 800 },
];
const bookings = [];
let nextBookingId = 1;
const savedResults = new Map();


function sendData(res, status, data) {
  res.status(status).json({ data });
}

function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

function authenticate(req, res, next) {
  const header = req.get('Authorization') || '';
  const token = header.replace('Bearer ', '');

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.userId = payload.userId;
    next();
  } catch {
    sendError(res, 401, 'UNAUTHENTICATED', 'Please log in');
  }
}



// Pretend login: real passwords come in Principle 7
app.post('/login', (req, res) => {
  const userId = req.body?.userId;
  if (!Number.isInteger(userId)) {
    return sendError(res, 400, 'INVALID_USER_ID', 'userId must be a whole number');
  }

  const token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '1h' });
  sendData(res, 200, { token });
});

app.get('/events', (req, res) => {
  sendData(res, 200, events);
});

app.get('/events/:id', (req, res) => {
  const eventId = Number(req.params.id);
  const event = events.find((e) => e.id === eventId);

  if (!event) {
    return sendError(res, 404, 'EVENT_NOT_FOUND', 'Event not found');
  }

  sendData(res, 200, event);
});

app.post('/events/:id/bookings', authenticate, (req, res) => {
  const seats = req.body?.seats;
  const userId = req.userId;


  // 1. Find the event
  const eventId = Number(req.params.id);
  const event = events.find((e) => e.id === eventId);
  if (!event) {
    return sendError(res, 404, 'EVENT_NOT_FOUND', 'Event not found');
  }
  // 2. Check the input
  if (!Number.isInteger(seats) || seats <= 0) {
    return sendError(res, 400, 'INVALID_SEATS', 'seats must be a whole number above 0');
  }

  // 3. Check availability
  if (seats > event.availableSeats) {
    return sendError(res, 409, 'NOT_ENOUGH_SEATS', 'Not enough seats available');
  }
  const key = req.get('Idempotency-Key');
if (!key) {
  return sendError(res, 400, 'IDEMPOTENCY_KEY_NOT_FOUND', 'IDEMPOTENCY_KEY MUST BE PRESENT');
}

  const resultKey = `${userId}:${key}`;
  const saved = savedResults.get(resultKey);

if (saved) {
  if (saved.eventId !== eventId || saved.seats !== seats) {
    return sendError(res, 422, 'IDEMPOTENCY_KEY_REUSED', 'Key was used for a different booking');
  }
  return sendData(res, 201, saved);
}

// 3. Check availability
if (seats > event.availableSeats) {
  return sendError(res, 409, 'NOT_ENOUGH_SEATS', 'Not enough seats available');
}
  // 4. Reduce the available seats
  event.availableSeats -= seats;

  // 5. Make the booking
  const booking = { id: nextBookingId, eventId, userId, seats };
  nextBookingId += 1;

  // 6. Save it and reply
  bookings.push(booking);
savedResults.set(resultKey, { ...booking });    // new: this one booking

  sendData(res, 201, booking);
});




// GET /bookings, with optional filters ?eventId=1 and ?userId=5
app.get('/bookings', (req, res) => {
  const { eventId, userId } = req.query;
  let result = bookings;

  if (eventId !== undefined) {
    result = result.filter((b) => b.eventId === Number(eventId));
  }

  if (userId !== undefined) {
    result = result.filter((b) => b.userId === Number(userId));
  }

  sendData(res, 200, result);
});



// No route matched, so reply in our usual error shape
app.use((req, res) => {
  sendError(res, 404, 'ROUTE_NOT_FOUND', 'Route not found');
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});