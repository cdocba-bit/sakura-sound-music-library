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

## Music details and charts

The upload screen accepts multiple files for both listeners and administrators. It reads embedded title, artist and album tags in the browser and falls back to an "Artist - Title" filename. Review the fields before uploading. Files without an album are saved as Unsorted. The Artists page groups songs by artist and then by their album.

For optional online album suggestions in the admin uploader, run the contents of supabase/metadata_lookup.sql once in Supabase SQL Editor. Then select files, fill any missing artist and title, and click Find missing albums online. This sends those titles and artists to MusicBrainz for matching. Suggestions may differ between releases. Review them before uploading. The lookup does not identify audio by its sound.

Analytics now includes a donut for top albums, bars for top listeners, and a line chart for daily plays. Existing analytics SQL from the previous update is still used. No new SQL is needed for local tag reading, artist grouping or charts.
