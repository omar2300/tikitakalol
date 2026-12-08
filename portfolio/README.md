# Omar Alhassan — game portfolio

The home page and project pages are static and can be served directly. The playable games have their own addresses.

Use Node 24 to run `npm run build` and then `npm start`. The development preview listens at `http://localhost:4175/`.

Edit `src/projects.mjs` to update the archive. Media lives in `dist/media` in the standalone checkout, or `media` in the published directory. Set `GAME_URL` to the standalone game address and `PORTFOLIO_URL` to the public portfolio address before rebuilding. To test both projects locally, set `GAME_URL` to `http://localhost:4176/`.
