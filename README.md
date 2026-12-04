# Poople Party

Competitive multiplayer Poople: change one letter at a time to get from a random word to POOP. Create a lobby, share the 4-letter code, and race.

## Run

```
npm install
npm start        # http://localhost:3000 (set PORT to change)
npm test         # scoring / lobby tests
```

## Deploy (free)

The app is one Node process serving static files and a WebSocket, so it needs a host that runs a server. `render.yaml` is included: on render.com choose New > Blueprint, pick this repo, and deploy.

## Layout

- `server.js` – lobbies, rounds, scoring, word validation (server-authoritative)
- `public/` – client (no build step)
- `words.txt` – valid 4-letter words
