# Sakura Sound — Music Library

A responsive music-library website built with React, Vite, and Supabase. Listener accounts use real authentication; catalog tracks and audio files are stored in Supabase; playback, favorites, playlists, listening history, and administrator play counts use database records.

## Run it in VS Code

1. Download and install **Node.js LTS** from [nodejs.org](https://nodejs.org/) if it is not already installed.
2. Extract this ZIP file to a folder you can find, such as Documents.
3. Open VS Code, choose **File → Open Folder**, and select the extracted `music-library-website` folder.
4. In VS Code, choose **Terminal → New Terminal**.
5. On Windows PowerShell, run `npm.cmd install` and wait for it to finish. On macOS/Linux, run `npm install`.
6. On Windows PowerShell, run `npm.cmd run dev`. On macOS/Linux, run `npm run dev`.
7. Open the local address printed in the terminal (usually `http://localhost:5173`). Leave the terminal open while you use the site. Press `Ctrl+C` in the terminal to stop it.

If Supabase credentials are missing, the app falls back to local demo data. Do not publish or present it in that mode. The connected build does not use the sample catalog.

## What is connected and what is still a demo

In connected mode, sign-up and login use Supabase Auth. Admins see real registrations and can manage song records and audio. Listeners can upload private audio, play tracks, save favorites, create playlists, and keep listening history. The statistics page counts recorded play starts. Row Level Security restricts each user's private data. The Library Owner can promote a registered listener to Catalog Admin or remove that access; the account remains available as a listener. A person must sign up before the owner can grant admin access; the app does not send invitation emails.

For Supabase setup, create a project and run the complete `supabase/schema.sql` in **SQL Editor**. The script is safe to rerun to add the latest tables, grants, and policies. Then copy `.env.example` to `.env.local`, fill in the project URL and publishable key, and restart Vite. Never put a Supabase Secret or service-role key in this frontend project. Promote the first Library Owner through the SQL statement documented at the bottom of `supabase/schema.sql`.

## Publish on Vercel

Create a GitHub repository for this folder and import it into Vercel. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` under the Vercel project's environment variables, then deploy. In Supabase **Authentication → URL Configuration**, set the production site URL and add the Vercel domain to the allowed redirect URLs. Never publish real user information, passwords, or a Supabase Secret/service-role key in source files.

## Main folders

- `src/` — website screens and styles
- `supabase/schema.sql` — database tables, access rules, and private upload bucket
- `.env.example` — names of the Supabase settings the app reads
- `vercel.json` — page routing configuration for Vercel
