# TikiTakaLoL

The original champion grid with same-screen play, private room links, random matchmaking, reconnects, two-player rematch voting, and standings. The game has its own origin and can run independently of Omar's portfolio.

## Managed hosting

[Deploy the game to Cloudflare](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Fomar2300%2Ftikitakalol%2Ftree%2Fmain%2Fmanaged-game)

Sign in to your Cloudflare account on the deployment screen and select the proposed D1 database. The build bundles the client and the match service together. The deploy script applies the SQL migration to the `DB` binding. The resulting workers.dev address can be shared directly or assigned a custom domain later.

To check a newly published instance, use two separate browsers. In the first, enable **Play online** and choose **Create friend invite**. Open the invite in the second, press **Join private room**, and play a round. A private game stays out of the public leaderboard.

## Development

With Node 24, run `npm start` from this directory. Open `http://localhost:4176/`. Game state is stored in `tikitakalol.sqlite`. To place it on a persistent volume, set `TIKI_DB_PATH` to an absolute database filename. `PORT` and `HOST` configure the Node listener.

Run `npm test` for two-player integration tests. They cover joins, answers, crossed requests, reconnects, wins, draws and rematches.

## Champion data

`public/championData.json` is the shared source for the board and server-side validation. Rebuild and deploy after changing it. Player tokens stay in the browser. The leaderboard only counts completed random matches between two players who chose public names.
