# Principle 7: Secure every endpoint by default

## The idea in one line

Every endpoint needs a valid token unless you deliberately make it public, and the user may only touch what is theirs.

## Key concepts

### Authentication and authorization

| | Authentication | Authorization |
| --- | --- | --- |
| Question | Who are you? | Are you allowed to do this? |
| Checked with | the token | the data, such as `booking.userId` |
| If it fails | 401 | 403 |
| Can logging in fix it? | yes | no |

**Hotel analogy:** reception checks your ID (authentication). Your key card opens only your own room (authorization).

### Opt-out, not opt-in

| | Opt-in (risky) | Opt-out (ours) |
| --- | --- | --- |
| Rule | add security to each route | everything is locked, and public routes are listed on purpose |
| You forget one route | it is **open** to everyone | it is **locked** |

A mistake should fail safely.

### Roles

**RBAC** (role-based access control) gives each user a role, and each role its permissions. We have two: a `customer` can use only their own bookings, and an `admin` can use all of them.

### Rate limiting

It stops one caller from sending too many requests. The reply is **429**, and `Retry-After` says how many seconds to wait.

| Limit | Example |
| --- | --- |
| Per user | 1000 requests per hour |
| Per IP address, when there is no login | 100 requests per hour |
| Per endpoint | 10 booking attempts per minute |

It usually lives in the API gateway or in middleware.

### API key or JWT?

| | Use it for |
| --- | --- |
| API key | servers and outside developers |
| JWT | people using a web or mobile app |

## The important code

**Everything below one line is locked:**

```js
// PUBLIC routes: only these work without a token
app.post('/login', rateLimit(5, 60_000), login); // 5 tries per minute

app.get('/events', (req, res) => {
  sendData(res, 200, events);
});

// Every route below this line needs a valid token
app.use(authenticate);
```

Express runs from top to bottom, so the **position** of `app.use(authenticate)` decides what is public.

**The ownership check:**

```js
// Authorization: is this booking yours? (403 if not)
if (booking.userId !== req.userId && req.role !== 'admin') {
  return sendError(res, 403, 'FORBIDDEN', 'This booking is not yours');
}
```

`req.userId` and `req.role` come from the verified token, never from the body or the URL.

**The real login:**

```js
// Same reply for both mistakes
const user = users.find((u) => u.email === email);
if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
  return sendError(res, 401, 'INVALID_LOGIN', 'Wrong email or password');
}
```

- The user sends an email and a password. The **server** finds the `userId`.
- We store a **hash**, not the password. A hash can't be turned back into the password, so a stolen database doesn't directly reveal it.
- bcrypt is slow on purpose, which makes guessing passwords expensive.

**The rate limit check:**

```js
counter.count += 1;
if (counter.count > max) {
  res.set('Retry-After', String(Math.ceil((counter.resetAt - now) / 1000)));
  return sendError(res, 429, 'TOO_MANY_REQUESTS', 'Too many requests, try again later');
}
```

Each caller has a counter that starts again when the time window ends.

## Interview questions

**How do you secure your API?**
> "Every endpoint needs a valid JWT unless I mark it public, like login and browsing events. For each action I also check ownership, so John can cancel only his own bookings. I rate limit to prevent abuse, especially on login and booking."

A short statement like this is usually enough. Go deeper only if the interviewer asks.

**What is the difference between 401 and 403?**
> "401 means I don't know who you are, so log in. 403 means I know who you are, but you're not allowed, and logging in again won't help."

**`GET /users/7/bookings` checks only that the token is valid. What is wrong?**
> "Any logged-in user can change the 7 and read someone else's bookings. This is IDOR, also called broken object level authorization. I'd compare the id with the token. Better still, I'd use `GET /bookings` and take the user id from the token, so there is no id to change."

**Should you return 403 or 404 for someone else's booking?**
> "403 is clear, but it confirms that the booking exists. If that is sensitive, I return 404, so both cases look the same."

**You have several servers. Does the rate limit still work?**
> "Not if each server counts in its own memory. With two servers, a caller could get twice the limit. I keep the counters in a shared store such as Redis."

**How do you store passwords?**
> "As a bcrypt hash, never as plain text. At login I use bcrypt to compare the password with the hash."

**Can an attacker find out which emails are registered?**
> "The reply is the same for a wrong email and a wrong password. The timing can still give it away, because an unknown email skips the slow bcrypt check. The fix is to compare against a dummy hash when the user isn't found."

## Gotchas

- **A valid token is not enough.** It proves who the user is, not that the booking is theirs. Forgetting the ownership check is the classic mistake.
- **An unknown URL without a token gives 401, not 404.** `authenticate` runs before the catch-all.
- **Our login leaks through timing.** In our test, a wrong password took about 60 ms and an unknown email about 1 ms.
- **Successful logins count too.** After 5 logins in a minute you get a 429, even with the right password.
- **People on one network can share one IP address**, so they share the login limit.
- **A role inside a JWT is a copy.** If an admin loses the role, their old token still says `admin` until it expires. Keep the expiry short.

## Important discussions

**John opens Priya's booking with his own valid token. What happens?**
He gets 403. Authentication passes, because we know he is John. Authorization fails, because the booking's `userId` is 7 and his is 5.

**Why is `req.userId` better than an id from the client?**
The client can change an id in the URL or body, but it can't change a signed token (principle 4). In `GET /bookings` we never ask for an id:

```js
const result = req.role === 'admin' ? bookings : bookings.filter((b) => b.userId === req.userId);
```

**What changed from our practice login in principle 4?**
There, anyone could send any `userId` and get a token. Now you must prove who you are with a password, and the server picks the `userId`.

## Quick self-test

1. No token, and then a valid token for someone else's booking. Which codes?
2. You add a new route below `app.use(authenticate)` and forget about security. Is it open or locked? Which check could still be missing?
3. What is IDOR?
4. Why do we give the same reply for a wrong email and a wrong password?
5. Which code and header tell the client to slow down?
6. An outside company's server calls your API. JWT or API key?
7. An admin is changed to a customer. Why might they still have admin access?

<br><br><br>

### Answers

1. 401, then 403.
2. Locked, because it needs a token. The ownership check could still be missing.
3. A user changes an id in a request and reaches someone else's data, because the server doesn't check ownership.
4. So the reply doesn't show which emails are registered.
5. 429 with `Retry-After`.
6. API key.
7. The role is inside the old token, which works until it expires.
