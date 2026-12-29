# Principle 5: Make retries safe

## The idea in one line

A client that gets no reply must be able to send the same request again without doing the work twice.

## Key concepts

**A lost request and a lost reply look the same to the client.** In both cases it hears nothing. In the first, no booking exists. In the second, the booking was made. The client can't tell, so it has to retry.

| Method | Safe to repeat? | Why |
| --- | --- | --- |
| `GET` | yes | changes nothing |
| `PUT` | yes | replaces with the same data |
| `DELETE` | yes | it stays deleted |
| `PATCH` "set to 3" | yes | same final value |
| `PATCH` "add 1" | **no** | adds again |
| `POST` | **no** | creates another booking |

**Idempotency key:** a unique id for one user action. The client creates it **once, before the first attempt**, and sends the same key on every retry.

| The server sees | It does |
| --- | --- |
| No key | 400 |
| A new key | the work, then saves the result |
| A key whose request is still running | 409 |
| A finished key with the same data | returns the saved result |
| A finished key with different data | 422 |

Our route has no `await`, so one request finishes before the next begins, and "still running" can't happen yet. With a real database it can.

## The important code

### Server

```js
const resultKey = `${userId}:${key}`;
const saved = savedResults.get(resultKey);

if (saved) {
  if (saved.eventId !== eventId || saved.seats !== seats) {
    return sendError(res, 422, 'IDEMPOTENCY_KEY_REUSED', 'Key was used for a different booking');
  }
  return sendData(res, 201, saved);
}
```

After the booking is made:

```js
savedResults.set(resultKey, { ...booking });
```

- **Why `userId` in the stored key?** Two users could send the same key. One must never see the other's booking.
- **Why `{ ...booking }`?** It saves a **copy**. If the booking changes later, the saved reply stays as it was.

**The order of the checks matters:**

1. The event exists (404) and the seats are valid (400)
2. The key is present (400), and has it been used?
3. Enough seats are available (409)
4. Book, save the result and reply

If availability came before the key, this could happen: you book the last seats, the reply is lost, and you retry. No seats are left, so you get a **false 409**, although your booking succeeded.

### Client

```js
const key = crypto.randomUUID();
for (let attempt = 1; attempt <= 4; attempt++) {
```

The key is **outside** the loop, so every attempt uses the same one.

```js
if (res.status < 500) return await res.json();
```

| Result | Retry? |
| --- | --- |
| No reply or a timeout | yes |
| 5xx | yes |
| 2xx | no, it worked |
| 4xx | no, the same request will fail again |

```js
await wait(1000 * 2 ** (attempt - 1));
```

This is **exponential backoff**: wait 1s, 2s, then 4s. Real clients also add **jitter**, a small random extra wait, so thousands of clients don't all retry at the same moment. Always set a limit on attempts.

## Interview questions

**A user books, the request times out and the app retries. How do you avoid a double booking?**
> "The client sends an idempotency key with the POST and reuses it on every retry. The server saves the result under that key, so a retry gets the saved booking instead of a new one."

**What if the same key arrives with different data?**
> "I return 422. The key belongs to the first request, so this is probably a client bug."

**When should a client retry?**
> "On no reply or a 5xx, with exponential backoff, jitter and a limit. Not on a 4xx, because the same request will fail again."

**Two requests with the same key arrive at the same moment. What happens?**
> "That is a race condition: both could see that the key is new. I put a unique constraint on the key in a shared database and save it in the same transaction as the booking, so only one can succeed."

**How long do you keep the keys?**
> "About 24 hours. That covers any normal retry without storing them forever."

## Gotchas

- **A key created inside the loop** is new on each attempt, so it protects nothing.
- **A timeout is not a result.** Keep the key until you know what happened.
- Our `Map` is in memory, so a **server restart** forgets every key. Real systems keep them in a database.
- With two servers, each has its own `Map`. They need one shared database.
- Save `{ ...booking }` (this one booking), not `{ ...bookings }` (the whole list).

## Important discussions

**What did our experiment show?**

| Where the key is created | Bookings after a lost reply |
| --- | --- |
| Inside the loop | 2 |
| Outside the loop | 1 |

**What if the user refreshes the page?**
The client can store the key, for example in `sessionStorage`, so it survives a refresh. Drop it only when the result is known.

**What if I really want to pay the same amount twice?**
Those are two actions, so they get two keys. The key identifies the **action**, not the amount.

**I cancel a payment and start again. Same key?**
No, a new key. First check the status of the first payment, because it may have gone through.

**What if I lose my phone and the key with it?**
The order is still in the database under your `userId`. Allow only **one successful payment per order**, and return 409 for a second. The order is the source of truth, and the key only makes retries safe.

## Quick self-test

1. The client hears nothing back. Was the booking made?
2. When does the client create the key?
3. The same key arrives with 3 seats instead of 2. Which code?
4. Why does the key check come before the availability check?
5. The client gets a 400. Should it retry?
6. Why is a `Map` not enough in production?

<br><br><br>

### Answers

1. It can't know. A lost request and a lost reply look the same.
2. Once per user action, before the first attempt.
3. 422.
4. Otherwise a retry for the last seats gets a false 409.
5. No. The request itself is wrong.
6. A restart clears it, and other servers can't see it.
