import express from 'express';

const app = express();
app.use(express.json());
const PORT = 3000;

const events = [
  { id: 1, name: 'Delhi', availableSeats: 3 },
  { id: 2, name: 'Mumbai', availableSeats: 800 },
];
const bookings = [];
let nextBookingId = 1;

function sendData(res, status, data) {
  res.status(status).json({ data });
}

// details is optional. JSON leaves it out when it is undefined.
function sendError(res, status, code, message, details) {
  res.status(status).json({ error: { code, message, details } });
}

// An error that we expect and that is safe to show to the client
class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Used by two routes, so the 404 is written once
function findEvent(id) {
  const event = events.find((e) => e.id === Number(id));
  if (!event) {
    throw new ApiError(404, 'EVENT_NOT_FOUND', 'Event not found. Check the id, or list all events with GET /events.');
  }
  return event;
}

app.get('/events', (req, res) => {
  sendData(res, 200, events);
});

app.get('/events/:id', (req, res) => {
  sendData(res, 200, findEvent(req.params.id));
});

app.post('/events/:id/bookings', (req, res) => {
  const event = findEvent(req.params.id);
  const seats = req.body?.seats;
  const userId = 7; // stand-in for the logged-in user

  if (!Number.isInteger(seats) || seats <= 0) {
    throw new ApiError(400, 'INVALID_SEATS', 'seats must be a whole number above 0', { field: 'seats' });
  }

  const n = event.availableSeats;
  if (seats > n) {
    const message = n === 0
      ? 'This event is sold out. Choose another event.'
      : `Seats left: ${n}. Choose ${n} or fewer.`;
    throw new ApiError(409, 'NOT_ENOUGH_SEATS', message, { availableSeats: n });
  }

  event.availableSeats -= seats;
  const booking = { id: nextBookingId, eventId: event.id, userId, seats };
  nextBookingId += 1;
  bookings.push(booking);
  sendData(res, 201, booking);
});

// Practice only: a real bug, so you can see the 500 reply
app.get('/bug', (req, res) => {
  const event = undefined;
  sendData(res, 200, event.name); // TypeError
});

// No route matched
app.use((req, res) => {
  throw new ApiError(404, 'ROUTE_NOT_FOUND', 'Route not found. Check the method and the URL.');
});

// Every error ends up here. Express knows it is an error handler because it has 4 parameters.
app.use((err, req, res, next) => {
  // 1. Our own errors
  if (err instanceof ApiError) {
    return sendError(res, err.status, err.code, err.message, err.details);
  }

  // 2. The body is broken JSON
  if (err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'INVALID_JSON', 'The body is not valid JSON. Check commas and quotes.');
  }

  // 3. Other request problems found by Express, such as a body that is too large
  if (err.status >= 400 && err.status < 500) {
    return sendError(res, err.status, 'BAD_REQUEST', 'The request could not be read. Check the URL and the body.');
  }

  // 4. A bug on our side: full details go to the log, only an id goes to the client
  const requestId = crypto.randomUUID();
  console.error(requestId, err);
  sendError(res, 500, 'INTERNAL_ERROR', 'Something failed on our side. Please try again later.', { requestId });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
