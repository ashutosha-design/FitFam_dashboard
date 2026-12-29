# R Fitness: put it online

Allow about 30 minutes. You need three free accounts: Supabase, Google Cloud, and Netlify or Vercel.

The app is written in React and TypeScript and built with Vite. The hosting service builds it for you from GitHub.

| Folder or file | What it is |
| --- | --- |
| `public/config.js` | The only file you edit. It holds your Supabase address and key. |
| `supabase/schema.sql` | Creates the database and its access rules. |
| `netlify.toml`, `vercel.json` | Hosting settings. Leave them as they are. |
| `src/`, `tests/` | The code. See [For developers](#for-developers). |

## 1. Create the database

If you already did this for the earlier version, keep it. This version uses the same database and `config.js`.

1. At supabase.com, create a project. Pick the region nearest your family, such as Mumbai.
2. Open `supabase/schema.sql` in a text editor. On the line marked `CHANGE THIS`, replace `admin@example.com` with your own Google address.
3. In Supabase, open **SQL Editor**, paste the whole file and press **Run**.

## 2. Connect the website to it

1. In your Supabase project settings, copy the **Project URL** and the **Publishable key** (starts with `sb_publishable_`).
2. Paste both into `public/config.js` and save.

The publishable key is meant to be public. Never use the secret key here.

## 3. Host it

1. Create a **private** repository on GitHub and push this whole folder to it.
2. In Netlify (**Add new project > Import an existing project**) or Vercel (**Add New > Project**), pick that repository and press **Deploy**. The build command and output folder are already set.

From then on, every push to the repository updates the site.

**Without GitHub:** unzip `fitness-portal-react-site.zip`, which is the site already built. Put your two values in the `config.js` inside it, then drop the unzipped folder on app.netlify.com/drop.

Write down your site address, such as `https://your-site.netlify.app`.

## 4. Turn on Google sign-in

1. In Supabase, open **Authentication > Sign In / Providers > Google**. Copy the **Callback URL** shown there.
2. At console.cloud.google.com, create a project and open **Google Auth Platform**.
   - **Branding:** app name "R Fitness" and your email.
   - **Audience:** External. Then press **Publish app**. While it stays in "Testing", only people you add as test users can sign in.
   - **Clients:** create a client of type **Web application**. Under *Authorized JavaScript origins* add your site address. Under *Authorized redirect URIs* add the Callback URL from Supabase.
3. Copy the **Client ID** and **Client secret** into the Google page in Supabase, turn it on and save.
4. In Supabase, open **Authentication > URL Configuration**. Set **Site URL** to your site address, and add `https://your-site.netlify.app/**` (with your address) under **Redirect URLs**.

Leave **Confirm email** switched on under the Email provider. It is on by default, and it stops someone registering with an address that is not theirs.

*For someone without a Google account:* in Supabase, open **Authentication > Users > Add user**, set an email and password, and tick auto-confirm. Add the same email on the Family page. They use "Use an email and password" on the sign-in page.

## 5. Let your family in

1. Open your site and sign in with the address from step 1. Create your profile.
2. Open **Family** at the top and add each person's Google address.
3. Send them the link. On a phone, "Add to Home Screen" makes it open like an app.

## Who can see what

- Someone who is not on the list can sign in with Google but sees nothing.
- A member sees and changes only their own data. Food products saved from labels are shared with everyone.
- An admin can also see everyone's data, including medical notes, but cannot change it. Tell your family this.
- Removing someone blocks them at once and keeps their data. To erase it, they delete their profile in the app first, or you delete their user in Supabase under Authentication > Users.

These rules are enforced by the database, not only by the screens.

## Good to know

- **Pausing:** Supabase pauses a free project after about 7 days with too little activity, and emails you first. It does not wake by itself: open the Supabase dashboard and press **Resume project**. Your data is kept. Regular use by the family normally prevents this.
- **Backups:** the free plan has no automatic backups you can restore from. Each person can download their data from Progress > Download report.
- **Updating the site:** push the change to GitHub, or drop a newly built `dist` folder with your `config.js` in it. The database is not touched.
- **Custom Supabase domain:** if you ever use one, add it to `connect-src` in `public/_headers` and `vercel.json`.

## For developers

```
npm install
npm run dev      # http://localhost:5173, choose "Try with sample data" if config.js is not filled in
npm test         # unit tests and a run through every page
npm run lint
npm run build    # type check, then the finished site in dist/
```

To sign in from your own computer, add `http://localhost:5173/**` under **Redirect URLs** in Supabase.

| Folder | What is in it |
| --- | --- |
| `src/app/` | Start-up, navigation, shared state, dialogs and messages |
| `src/pages/`, `src/dialogs/`, `src/components/` | The screens and their parts |
| `src/domain/` | Every calculation: targets, scores, goals, streaks, awards. Plain TypeScript, no React |
| `src/store/` | Sign-in and saving. Only this folder knows about Supabase |
| `src/lib/` | Watch import, Excel and PDF reports, formatting |
| `src/data/` | The food list and the sample data |

Saves are merged into what is stored, so two devices can log different things on the same day. To delete an entry, save it as `null`.
