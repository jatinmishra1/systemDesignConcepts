# Principle 1: Design around resources, not actions

## The idea in one line

The URL names a thing (a noun), and the HTTP method says what to do with it (the verb).

## Key concepts

| Endpoint | What it does | Success |
| --- | --- | --- |
| `GET /events` | list events | 200 |
| `GET /events/:id` | get one event | 200 |
| `POST /events/:id/bookings` | book seats | 201 |
| `PATCH /bookings/:id` | change seats | 200 |
| `DELETE /bookings/:id` | cancel | 204 |

There is no verb in any of these URLs. `/createBooking` and `/cancelBooking` are the action style we avoid.

**Where does the data go?**

| Place | Use it for | Example |
| --- | --- | --- |
| Path | which resource (required) | `/events/1` |
| Query | optional filters | `/events?city=Delhi` |
| Body | data to create or change | `{ "seats": 2 }` |

**Status codes**

| Code | Meaning | In our API |
| --- | --- | --- |
| 200 | OK | read or updated |
| 201 | Created | booking made |
| 204 | Success, no body | booking cancelled |
| 400 | The request is wrong | seats is -5 |
| 404 | Not found | event 99 |
| 409 | Valid request, but it conflicts with the current state | not enough seats |

**Finding the resource:** ask "what new record will appear in my database?" Liking a post creates a **like**, so it is `POST /posts/:id/likes`.

## The important code

Changing seats uses the **difference**, not the new total:

```js
const extraSeats = newSeats - booking.seats;
if (extraSeats > event.availableSeats) {
  return res.status(409).json({ error: 'Not enough seats available' });
}

event.availableSeats -= extraSeats;
booking.seats = newSeats;
```

| Change | `extraSeats` | Result |
| --- | --- | --- |
| 2 to 3 | 1 | takes 1 more seat |
| 3 to 1 | -2 | gives 2 seats back |
| 3 to 3 | 0 | nothing changes |

**Rule: check everything first, change data last.** If a check fails, nothing has been changed.

## Interview questions

**How do you design an API?**
> "I start with the resources, then the operations users need, then the endpoints. For ticket booking, the resources are events and bookings. Users book with `POST /events/{id}/bookings` and cancel with `DELETE /bookings/{id}`."

**How does a user change a booking from 2 seats to 3?**
> "`PATCH /bookings/{id}` with the new total. The server checks that the extra seat is free and updates in one transaction. If it isn't free, I return 409 and the original booking stays."

**Is DELETE idempotent if the second call returns 404?**
> "Yes. Idempotent is about the server's state, not the reply. The booking is gone after one call and still gone after ten."

**400, 404 or 409?**
> "400 when the request itself is wrong, 404 when the resource doesn't exist, and 409 when the request is fine but conflicts with the current state."

## Gotchas

- `req.params` values are always **text**. `'1' === 1` is false, so use `Number(req.params.id)`.
- Write `return` when you send an error. Without it, the code carries on and tries to reply twice.
- `res.status(204)` alone sends **nothing**, and the client keeps waiting. Finish with `.end()` or `.json(...)`.
- `splice(index, 1)` needs the `1`. Without it, everything from that position to the end is removed.
- Not enough seats is **409**, not 400. The request was valid.
- Without `app.use(express.json())`, `req.body` is `undefined`.

## Important discussions

**Why not delete the booking and create a new one?**
After the delete, someone else can take your 2 seats before your new request arrives. You could end up with nothing. One `PATCH` avoids that gap.

**How do we book many seats in one go?**
One booking can hold many seats: `{ "seats": 2 }`. Make it all or nothing.

**What if two users want the last seat at the same moment?**
The check and the update must happen as one step. In a real system, a database transaction does this.

**How do we know who booked?**
The booking stores a `userId`. The client doesn't put it in the URL or body. The server takes it from the login token (principle 4).

**What does `/events/abc` give?**
`Number('abc')` is `NaN`, which never equals anything, so we return 404. Many APIs return 400 instead, because the id itself is invalid.

## Quick self-test

1. Fix this endpoint: `GET /getUserBookings?userId=5`
2. A booking has 5 seats and the user changes it to 2. What is `extraSeats`, and what happens to `availableSeats`?
3. `PATCH` with `{ "seats": 3 }` is sent twice. Is that safe?
4. Which code do you return for a successful delete, and what is in the body?
5. Why do the checks come before the changes?

<br><br><br>

### Answers

1. `GET /users/5/bookings`
2. `-3`. `availableSeats` goes up by 3.
3. Yes. The second time the difference is 0.
4. 204, with no body.
5. So a failed request leaves the data untouched.
