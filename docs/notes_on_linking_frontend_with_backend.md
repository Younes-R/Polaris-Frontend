# Notes

### on `POST items/:id/events`

- regarding the idempotency key, generate a UUID per draft event submission on the frontend (not on every button click), send Idempotency-Key: <uuid>, and only clear/rotate the UUID once the user starts a new event.
