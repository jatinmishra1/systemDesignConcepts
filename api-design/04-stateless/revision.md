# Principle 4: Keep the API stateless

## The idea in one line

Every request carries all it needs, so the server remembers nothing about the client between requests.

## Key concepts

- **Any server can handle any request.** No server holds "your" session.
- **Scaling means adding servers** behind a load balancer.
- Stateless doesn't mean "no data". Bookings are still stored, but in a **shared database**, not in one server's memory.

### How a JWT works

A JWT has three parts, joined by dots:

```
header.payload.signature
```

| Part | Holds | Can anyone read it? |
| --- | --- | --- |
| header | the signing method | yes |
| payload | our data: `userId`, plus the issue and expiry times | yes |
| signature | proof that nobody changed the other two parts | yes, but they can't make a new one |

```
signature = HMAC(header + payload, secret)
```

1. **Login:** the server signs `{ userId }` with the secret and returns the token.
2. **Each request:** the client sends `Authorization: Bearer <token>`.
3. **Verify:** the server calculates the signature again and compares. It needs no database lookup.
4. **Missing, changed or expired:** 401.

If someone changes `userId` in the payload, the old signature no longer matches. They can't make a new one without the secret.

## The important code

**Sign at login:**

```js
const token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '1h' });
```

**Verify on each protected request:**

```js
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
```

This is **middleware**. It runs before the route, and `next()` lets the request continue.

```js
app.post('/events/:id/bookings', authenticate, (req, res) => {
```

**Fail fast:** without a secret, refuse to start.

```js
if (!JWT_SECRET) {
  console.error('Set JWT_SECRET before starting the server');
  process.exit(1);
}
```

It is better to stop at startup than to fail when the first user logs in.

## Interview questions

**What does stateless mean, and why does it matter?**
> "Each request carries everything the server needs, such as the auth token. No server remembers the client, so any server can handle any request, and I can scale by adding servers behind a load balancer."

**How does a JWT work?**
> "At login the server signs a payload containing the user id. The client sends the token with every request, and the server checks the signature. If the payload was changed, the signature doesn't match and I return 401."

**Is a JWT encrypted?**
> "No, it is signed. Anyone can read the payload, so I never put passwords or private data in it. The signature protects against changes, not against reading."

**What if a token is stolen?**
> "It works until it expires, and it is hard to cancel because the server keeps no record of it. So I use HTTPS, a short expiry and careful storage on the client."

**Where do you keep the secret?**
> "In an environment variable. Locally that comes from a git-ignored `.env` file, and in production from a secrets manager. It never goes in the code."

## Gotchas

- **Our practice login has no password.** It takes any `userId`. A real login checks a password first (principle 7).
- A leaked **token** exposes one user until it expires. A leaked **secret** is far worse, because the attacker can make a token for **any** user.
- A restart clears `events` and `bookings`, because they are in memory. `--watch` restarts on every save, so use it only in development.
- After a restart, old tokens still work if the secret is the same. The server never stored them.
- Load the `.env` file with `--env-file=.env`. Node doesn't read it by itself.
- 401 means "I don't know who you are".

## Important discussions

**Why not send `userId` in the body?**
Anyone can change it and act as another user. Our route reads the id only from the token. With user 7's token and `"userId": 9` in the body, the result is **201 for user 7**. It isn't a 401, because the token is valid and the extra field is ignored.

**If anyone can decode it, what use is it?**
The `userId` was never a secret. The token stops **faking**, not reading. Think of an ID card: anyone can read the name, but only the office has the stamp.

**Is the secret inside the token?**
No, never. You don't need it to read the token either. It is needed only to **sign** and to **check**.

**Who stores the token?**
The client. The server doesn't keep it, and Postman doesn't attach it for you. You must send it in the `Authorization` header each time.

**We ran two servers. Why did the login work on both, but not the bookings?**

| | Works on both? | Why |
| --- | --- | --- |
| Token | yes | it travels with the request, and both servers share the secret |
| Bookings | no | each server has its own array in memory |

The fix is one **shared database**. Without it, two servers could sell the same seats.

## Quick self-test

1. What are the three parts of a JWT?
2. Someone changes `userId` from 7 to 8 in the payload. What happens?
3. Do you need the secret to read a token?
4. The body says `userId: 9` and the token says 7. Who gets the booking?
5. Two servers have different secrets. A token from the first is sent to the second. What happens?
6. Why is a leaked secret worse than a leaked token?

<br><br><br>

### Answers

1. Header, payload and signature.
2. The signature no longer matches, so the server returns 401.
3. No, only to sign or check it.
4. User 7.
5. 401. The signature check fails.
6. With the secret, an attacker can make valid tokens for any user.
