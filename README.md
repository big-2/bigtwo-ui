# Big Two web client

React, Vite, TypeScript and Tailwind. The same code is the website, an installable web app and the iOS and
Android apps.

    npm install
    npm run dev           # local server, expects the backend on localhost:3000
    npm test              # offline engine, local game and storage
    npm run lint
    npm run build         # needs VITE_API_URL and VITE_WS_URL
    npm run sync:native   # build, then copy into ios/ and android/

Playing bots and reviewing those games work without a connection. See [docs/offline-app.md](docs/offline-app.md).

## Generating .d.ts types

For websocket message types:
`pydantic2ts --module app.websocket.schemas --output ./src/types.websocket.d.ts`
