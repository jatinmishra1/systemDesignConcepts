const BASE_URL = 'http://localhost:3000';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function login(userId) {
  const res = await fetch(`${BASE_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  const body = await res.json();
  return body.data.token;
}

async function bookWithRetry(token, seats) {
   // once, outside the loop
const key = crypto.randomUUID();  
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(`${BASE_URL}/events/1/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': key,
        },
        body: JSON.stringify({ seats }),
        signal: AbortSignal.timeout(5000), // give up after 5 seconds
      });
      console.log(`Attempt ${attempt}: status ${res.status}`);

      if (res.status < 500) return await res.json();
    } catch (error) {
      console.log(`Attempt ${attempt} failed: ${error.message}`);
    }

    await wait(1000 * 2 ** (attempt - 1));
  }

  throw new Error('Booking failed, please try again later');
}

const token = await login(7);
console.log(await bookWithRetry(token, 2));