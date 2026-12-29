import express from 'express';

const app = express();
app.use(express.json());
const PORT = 3000;
const events = [
  { id: 1, name: 'Delhi', availableSeats: 500 },
  { id: 2, name: 'Mumbai', availableSeats: 800 },
];
const bookings = [];
let nextBookingId = 1;

function sendData(res, status, data) {
  res.status(status).json({ data });
}

function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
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

app.post('/events/:id/bookings', (req, res) => {
  const seats = req.body?.seats;
  const userId = 5; // stand-in until we build login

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

  // 4. Reduce the available seats
  event.availableSeats -= seats;

  // 5. Make the booking
  const booking = { id: nextBookingId, eventId, userId, seats };
  nextBookingId += 1;

  // 6. Save it and reply
  bookings.push(booking);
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

app.delete('/bookings/:id', (req, res) => {
  // 1. Find the booking's position
  const bookingId = Number(req.params.id);
  const index = bookings.findIndex((b) => b.id === bookingId);
  if (index === -1) {
    return sendError(res, 404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }
  const bookedSeats=bookings[index].seats;
  const eventId=bookings[index].eventId;

  const event = events.find((e) => e.id === eventId);
  event.availableSeats += bookedSeats;
  // 4. Remove the booking
  bookings.splice(index, 1);

  // 5. Success, nothing to send back
  res.status(204).end();
});

app.patch('/bookings/:id', (req, res) => {
  const newSeats = req.body?.seats;

  // 1. Find the booking
  const bookingId = Number(req.params.id);
  const booking = bookings.find((b) => b.id === bookingId);
  if (!booking) {
    return sendError(res, 404, 'BOOKING_NOT_FOUND', 'Booking not found');
  }

  // 2. Check the input
  if (!Number.isInteger(newSeats) || newSeats <= 0) {
    return sendError(res, 400, 'INVALID_SEATS', 'seats must be a whole number above 0');
  }

  // 3. Find the event
  const event = events.find((e) => e.id === booking.eventId);

  // 4. Check if the extra seats are available
  const extraSeats = newSeats - booking.seats;
  if (extraSeats > event.availableSeats) {
    return sendError(res, 409, 'NOT_ENOUGH_SEATS', 'Not enough seats available');
  }

  // 5. All checks passed, so update both
  event.availableSeats -= extraSeats;
  booking.seats = newSeats;

  // 6. Return the updated booking
  sendData(res, 200, booking);
});


// No route matched, so reply in our usual error shape
app.use((req, res) => {
  sendError(res, 404, 'ROUTE_NOT_FOUND', 'Route not found');
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});