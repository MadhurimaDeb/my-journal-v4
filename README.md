# My Journal V4 · Testing edition

[Download the V4 testing ZIP](https://github.com/MadhurimaDeb/my-journal-v4/archive/refs/heads/v4-testing.zip) while signed in to GitHub. This standalone project contains the V4 journal through phase 16.

## Open on your computer

1. Extract the entire ZIP into a folder you want to keep. Use [Node.js 24 LTS](https://nodejs.org/) or later. No package installation is needed.
2. On **Mac**, open **Start Journal.command**. On **Windows**, open **Start Journal.cmd**. If the launcher is blocked or you use Linux, open Terminal in the extracted folder and run `node start.mjs`.
3. The launcher opens the [full journal](http://127.0.0.1:43140/). Keep its window open while testing. Open **Start here.html** to see the other two sample accounts. Opening index.html directly skips the local server.
4. Wait for **Saved** before stopping the launcher with **Control+C**. Reopen the launcher in the same folder next time.

## Try sharing

Open these accounts in different tabs on the same computer. Each has a different local address. All three have joined *A weekend in Goa*.

| Open | Sample email | What to try |
| --- | --- | --- |
| [Creator](http://127.0.0.1:43140/) | creator@example.test | Full journal, Admin, membership controls and trip ownership |
| [Member](http://127.0.0.1:43141/) | member@example.test | Separate paid journal, study notes and collaboration |
| [Guest](http://127.0.0.1:43142/) | guest@example.test | Shared trip, with no personal journal or admin tools |

Try **Collaborate → Trips** as creator. Post a note in the sample trip and view it as guest. For a new study space, invite the sample member. Copy the invitation link and open it on this computer. Local links are for these sample accounts only. Keep real addresses, payment details and private entries out of the test.

## Where your test data lives

This is a one-person local simulation. The three addresses open without passwords. Anyone with access to your computer can use them while the launcher runs. Close it to stop access. Never expose this local server to a network. The membership connector is disabled. The launcher does not sync with any hosted account.

The hidden `.local-data` folder inside the extracted directory holds the test database and uploaded files. Browser drafts can also remain on this device. Keep the folder if you want to keep testing with the same entries. Don't share your used folder. Use the original ZIP for a clean download. **Backups** exports the personal journal separately from shared spaces.

## For development

The launchers run `start.mjs` with the built-in Node HTTP and SQLite libraries. Only loopback ports 43140–43142 are used. The local server assigns fixed test identities and builds the V4 worker with a sample creator. Cloud hosting settings, site identifiers and built output from the hosted journal are excluded.

Run `npm test` with the launcher stopped, or run `node local.test.mjs`, `node test.mjs` and `node insights.test.mjs` in order. See [release checks](RELEASE-CHECKS.md) and [membership notes](MEMBERSHIPS.md) for hosted-preview considerations. The V3 lookup file is an inactive reference and is never run by the launcher.
