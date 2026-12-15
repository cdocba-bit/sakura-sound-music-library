# Sakura Sound advanced features

## 1. Update your existing project

Upload the contents of music-library-website into the existing music-library-website directory in GitHub. Keep src, public, supabase and api in their respective folders. Keep your existing Vercel project and its Supabase environment variables.

## 2. Update Supabase

In your existing Supabase project, open SQL Editor, create a new query, paste the entire contents of supabase/advanced_features.sql, and run it. This adds presence tracking and analytics functions. It does not delete existing accounts or songs.

## 3. Enable owner password resets

In Supabase project settings, find your server service role key. In Vercel, open the project, then Settings > Environment Variables. Add SUPABASE_SERVICE_ROLE_KEY with that key for Production (and Preview if needed). This key grants powerful server access. Keep it private and never put it in a VITE_ variable, browser code, or GitHub. Redeploy after saving environment variables. The existing VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are also used by the server.

Only the Library Owner can reset another account's password. Users can continue to change their own password in settings.

## 4. Optional AI service

The listener assistant works locally with a recommendation score using the requested words, favorites and recent listening. For AI ranking, add OPENAI_API_KEY to Vercel Environment Variables and redeploy. OpenAI API usage may incur charges. Optionally set OPENAI_MODEL to a compatible chat completions model. The server limits requests per signed-in account. Only the public song titles, artists, albums and the listener's prompt are sent for AI ranking. If the service is unavailable, the assistant uses the local mix.

## 5. Check the deployed site

- Select several audio files in Upload music, fill in each track's details, and upload.
- Search for an account in Account management. Use Set password only for an account you are authorized to manage.
- Open Overview and Analytics after listeners have played tracks. Online counts reflect signed-in users with a visible app tab that reported activity in the last two minutes.
- On the listener home page, enter a mood in the Sakura Listen Assistant and choose Find my mix.

## Music details, navigation and design

The uploader reads embedded tags with a time limit and falls back to an Artist - Title filename. In the admin uploader, the optional automatic lookup sends title and artist to iTunes Search and, if needed, MusicBrainz. It suggests an album and displays a preview. Review the result before uploading. Files without a match can be edited manually. This feature searches names and tags and does not identify a recording from its sound.

Run supabase/metadata_lookup.sql once if it has not already been applied. Existing projects that already ran this file can keep it. No schema reset is needed. The app preserves the current page across session refreshes and restores the last page in the same browser tab. The owner Overview shows catalog status and quick actions. Analytics contains listening charts. Decorative Sakura backgrounds are served from public/sakura-botanical.svg.
