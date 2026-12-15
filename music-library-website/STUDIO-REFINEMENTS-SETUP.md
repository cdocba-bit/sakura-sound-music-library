# Sakura Sound refinements

## Existing Supabase project

Before deploying this version, open Supabase SQL Editor and run the entire contents of supabase/studio_refinements.sql in a new query. This adds mood columns and a Top artists analytics function. It is safe to rerun. It requires the existing schema.sql and advanced_features.sql setup. Keep your existing accounts and songs.

## GitHub and Vercel

Extract this ZIP. Upload the contents of music-library-website to the existing music-library-website folder in GitHub. Preserve api, public, src and supabase folders. Commit and check the new Vercel deployment is Ready. Keep existing Supabase environment variables.

## Sign-in

Everyone uses the same Log in button. Supabase profile roles route administrators to Overview and listeners to Home. Existing role assignments stay in place.

## Library and mood review

Open Music library and expand an artist to see its tracks. Delete asks for confirmation. Edit opens track details and mood labels. Suggest audio mood estimates acoustic characteristics in the browser for supported files up to 40 MB. It can suggest calm, energetic, sad or happy using rough tempo, energy and tonal features. The estimate can be wrong, especially for lyrical meaning. Listen and adjust the labels before saving.

The optional AI lyric suggestion in Edit sends an excerpt you choose to OpenAI. Use only text you have permission to share. It needs OPENAI_API_KEY in Vercel and may incur API charges. The existing advanced_features.sql request quota is shared with the recommendation assistant. No lyrics are fetched automatically. AI suggestions require review.

In Upload music, suggest audio moods for untagged tracks in one click or select tags yourself. The listening assistant only offers tracks tagged with a requested mood. Untagged tracks will not appear in mood results.

## Playback and analytics

Artist and album browsing opens the selected collection. Favorites, playlists, artists and albums use their own queues, and playback advances automatically until the end of the queue. Shuffle album, Shuffle favorites and Play something choose randomized queues.

Analytics includes Top artists, counted from recorded plays of public tracks. Playlists and existing listening data remain in the database.

## Check after deployment

Sign in through the normal login. Test artist and album filters, playback of two favorite tracks, direct delete on a test track, and the Top artists chart. Review mood tags on a test song before trying a mood request.
