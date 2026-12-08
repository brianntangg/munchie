# Demo and testing

Start with [local setup](local-development.md). For real mailbox delivery, see
[email setup](email-delivery.md); local codes appear only in the captured inbox.
For what is built and what is planned, see the [product vision](product-vision.md).

## Browser demo (about three minutes)

Prepare a food photo on your computer and keep the captured inbox open in another
tab. Start the web app and enable Chrome's
[phone-sized view](local-development.md#phone-sized-browser-view).

| Step | Action | What it demonstrates |
| --- | --- | --- |
| Login | Request a code for `alice@vanderbilt.edu`, retrieve it at localhost:54324, and verify | Campus email-code flow |
| Grader login | Sign out, tap **Grader? Sign in with a password**, and sign in with a test account (locally: create one in Studio at localhost:54323 with a password and Auto Confirm). Then try a wrong password, and a `@gmail.com` address | Test accounts sign in without an inbox; a wrong password and a non-Vanderbilt email each show a clear error |
| Profile | Choose a display name for a new account | Profile stored in the database |
| Feed | Browse posts or explain the empty state | Shared dining feed |
| Auto refresh | Open the Feed, then leave the app (home screen on a phone, or another browser tab on web) for at least 30 seconds while a second account posts. Come back without pulling down | The feed reloads by itself and shows the new post; coming back within 30 seconds does not reload |
| Post | Choose a file, select a hall, add a caption, submit | Actual photo storage and post creation |
| Dining | Open that hall and the meal detail | Hall filtering and detail navigation |
| Menu freshness | On the Dining tab, read the line under each hall's open/closed status. Then stop local Supabase (`npx supabase stop`), switch to another tab and back to Dining | Each synced hall shows "Menu updated <day>" ("Menu may be out of date" in red after 8 days); with the backend down the halls still show, with "Couldn't refresh. Showing info from <time>" and a Retry button |
| Account | Show your name and posts | Current user's profile and author filter |
| Friends | Follow another student, open the Friends tab, and open follower/following lists from Account | Following-only posts and connection navigation |
| Rate | On the Post tab, choose a photo and a hall, search for a dish, tap it, tap a star, then **Post meal and rating**. The new post in the feed shows the dish name and stars; repeat for the same dish with a different star count | A rating saved with the post and shown on it; rating a dish again changes the score instead of adding one |
| Several photos | On the Post tab, pick a hall first, then choose up to 5 photos from the library. The "What did you eat?" screen opens with all your photos in a strip and 3 dishes listed under the "Which dish is this?" search box (popular ones, or the first on the menu at a hall nobody has rated yet). Tap one, or type "chick" and pick a menu match, rate it, tap the next photo, and type something that isn't on the menu (for example "Grandma's soup"). Press **Done**, then post and swipe the photos on the feed card | Something is always offered to tap before typing; menu matches appear as you type and can be rated; anything else is kept as typed and can be rated too; the summary list shows every photo's label; a sixth photo is not allowed; the same dish can't be tagged on two photos |
| Second user | Use a private window to sign in as `bob@vanderbilt.edu` and refresh | Shared data across accounts |

Do not present sample menu data or phone camera behavior as completed features.
Test fixtures may appear in the feed from previous automated runs. Real food photos
make the demo clearer than tiny fixtures.

## Automated checks

From `apps/mobile`:

```sh
npm run lint
npm run typecheck
npx expo export --platform web --platform ios --platform android
npm run test:backend
```

The backend test needs running local Supabase, its default captured-email service,
and a configured `.env.local`. With a phone URL in that file, on macOS/Linux use:

```sh
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 npm run test:backend
```

The test refuses hosted URLs, uses no service-role key, and creates two accounts
plus three posts in your local database. It verifies OTP, profile creation,
uploads, cross-user reads, sign-out, and rejected unauthorized operations.
It also checks the actual product model: display-name and caption boundaries,
required uploaded photos, valid hall references, matching photo paths, default
captions and timestamps, author/hall filters, joined detail data, and rejected
post edits/deletes. These checks use real local database and storage services.
They test the backend contract, not the React UI or the app's publishing/retry
and pagination functions.
It leaves its accounts and three posts in place; it does not send real email.

From the repository root:

```sh
npx --yes supabase test db
```

The database suite checks verified membership, domain restrictions, and write
permissions. Its fixture changes roll back. See
[pipeline](pipeline.md) for the checks CI runs and
[integration tests](integration-tests.md) for what each test covers.

## Manual acceptance

Run against the browser, then repeat on a physical phone. Use
[phone setup](local-development.md#physical-iphone-or-android-phone) first.

- [ ] An outside-domain email is rejected; invalid/expired codes cannot sign in.
- [ ] A valid code signs in; a new user can create a display name.
- [ ] Closing and reopening the app restores the session.
- [ ] Library photo selection works; on a phone, taking a camera photo works.
- [ ] Camera denial leaves the library option usable; canceling selection is safe.
- [ ] Posting requires a photo and hall; caption is optional and limited to 280 characters.
- [ ] A submitted post has the right photo, author, hall, caption, and timestamp.
- [ ] A second account sees the post after refreshing.
- [ ] Hall detail shows only that hall's posts; Account shows only your own posts.
- [ ] Post detail opens, and tabs/back navigation work.
- [ ] With more than 20 posts, Load more meals preserves order without duplicates.
- [ ] A failed submission shows an error and permits retry without duplicating the post.
- [ ] Sign-out removes access to protected screens, including when navigating back.

Drafts are held in memory, not persisted through app restarts. Browser device mode
is not a substitute for the physical-phone checks.

## Hosted smoke checks

Automated: every merge to `main` runs the Playwright [smoke tests](../e2e/README.md) against staging, and each
release runs the read-only ones against production. Manually, after a release to <https://munchie.onrender.com>,
use real `@vanderbilt.edu` accounts; never create test accounts in the production project.

- [ ] The **Release** run is green and `/health` shows the new version.
- [ ] A deep link (for example `/dining`) still loads after a browser refresh.
- [ ] A sign-in code arrives in a real Vanderbilt inbox and signs you in.
- [ ] A second real account sees a meal the first one posted, after refreshing.
- [ ] In the dashboard SQL editor, `select email from auth.users where email like 'test-%'`
      returns no rows.

## Known gaps

- A complete native login, upload, and session walkthrough on a physical phone has
  not been confirmed. Bundle exports do not verify camera permissions or the phone flow.
- Expo Go must be signed in to the same account as the Expo CLI; Google-linked
  accounts may need browser login.
- Real email delivery on production is checked manually only; the smoke tests sign in with a password
  through the Auth API on staging.

## Before sharing changes

Create a descriptive feature branch for new work. Inspect `git status`, the staged
diff, and `git diff --cached --check`. Include migrations, generated types, tests,
and the npm lockfile when relevant. Do not commit `.env.local`, credentials,
`node_modules`, or build output.

Resolve merge markers before starting a demo. After branch changes affecting
routing, import aliases, dependencies, or app configuration, install dependencies
as needed and restart Expo with `--clear`. Push your feature branch and open a PR;
record the tests actually run and any outstanding manual checks in the description.
