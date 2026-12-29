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
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.get('/events', (req, res) => {
  res.status(200).json(events);
});
app.get('/events/:id', (req, res) => {
  const eventId = Number(req.params.id);
  const event = events.find((v) => v.id === eventId);

  if (!event) {
    return res.status(404).json({ error: 'event not found' });
  }

  res.status(200).json(event);
});

app.post('/events/:id/bookings', (req, res) => {
  const seats = req.body.seats;
  const userId = 5; // stand-in until we build login

  // 1. Find the event
  const eventId = Number(req.params.id);
  const event = events.find((e) => e.id === eventId);
  if (!event) {
    return res.status(404).json({ error: 'Event not found' });
  }
  // 2. Check the input
  if (!Number.isInteger(seats) || seats <= 0) {
    return res.status(400).json({ error: 'seats must be a whole number above 0' });
  }

  // 3. Check availability
  if (seats > event.availableSeats) {
    return res.status(409).json({ error: 'Not enough seats available' });
  }

  // 4. Reduce the available seats
  event.availableSeats -= seats;

  // 5. Make the booking
  const booking = { id: nextBookingId, eventId, userId, seats };
  nextBookingId += 1;

  // 6. Save it and reply
  bookings.push(booking);
  res.status(201).json(booking);
});




app.delete('/bookings/:id', (req, res) => {
  const userId = 5; // stand-in until we build login

  // 1. Find the event
  const bookingId = Number(req.params.id);
  const index = bookings.findIndex((b) => b.id === bookingId);
  if (index == -1) {
    return res.status(404).json({ error: 'booking not found' });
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
  const newSeats = req.body.seats;

  // 1. Find the booking
  const bookingId = Number(req.params.id);
  const booking = bookings.find((b) => b.id === bookingId);
  if (!booking) {
    return res.status(404).json({ error: 'Booking not found' });
  }

  // 2. Check the input
  if (!Number.isInteger(newSeats) || newSeats <= 0) {
    return res.status(400).json({ error: 'seats must be a whole number above 0' });
  }

  // 3. Find the event
  const event = events.find((e) => e.id === booking.eventId);

  // 4. Check if the extra seats are available
  const extraSeats = newSeats - booking.seats;
  if (extraSeats > event.availableSeats) {
    return res.status(409).json({ error: 'Not enough seats available' });
  }

  // 5. All checks passed, so update both
  event.availableSeats -= extraSeats;
  booking.seats = newSeats;

  // 6. Return the updated booking
  res.status(200).json(booking);
});


app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});