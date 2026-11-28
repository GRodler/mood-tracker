# 🌤️ vibe — Mood & Habit Tracker

> Track your mood, build habits, and watch your neural pathways grow — one day at a time.

**vibe** is a lightweight, responsive, and privacy-focused daily tracking application built with vanilla JavaScript, modern CSS, and Supabase. It combines mood tracking and habit streak monitoring with a unique, interactive SVG brain visualization that reflects neuroplasticity as your habits form.

---

## ✨ Features

### 📊 Mood Tracking & Analytics
- **Granular Mood Rating**: Log your daily mood on a scale of `0` to `10` with `0.5` step intervals.
- **Journaling**: Add an optional daily thought or note (up to 500 characters) with a live character count.
- **Auto Date Pre-fill**: Selecting any previous date automatically loads that day's logged mood and note for easy updates.
- **Comprehensive Key Metrics**:
  - **All-time average** mood score.
  - **Last 7 days** rolling average.
  - **Total days logged** counter.
  - **Best & Lowest days** recorded.
  - **Danger days alert**: Flags days where mood falls outside the safe `4–8` band ($\le 4$ or $\ge 8$) to help spot burnout or manic periods.

### 📈 Interactive Mood Chart
- **Real-Time Visuals**: Rendered with [Chart.js](https://chartjs.org/) featuring a smoothed curve and responsive tooltips displaying notes and exact dates.
- **Danger & Safe Zones**: Custom canvas background plugin highlighting:
  - `0 – 4`: Red danger band (low mood)
  - `4 – 8`: Green safe band (balanced mood)
  - `8 – 10`: Red danger band (elevated / manic warning)
- **Mean Reference Line**: Dashed horizontal indicator displaying your all-time average mood across the timeline.
- **Horizontal Scroll & Auto-Focus**: Smooth horizontal scrolling that automatically brings the most recent entries into view.
- **Dark Mode Reactive**: Dynamically adapts colors, gridlines, and tooltips when your system toggles between light and dark themes.

### 💾 Multi-Format Data Export
- **CSV Export**: Downloads a clean `.csv` file (`date,mood,note`) formatted and escaped for spreadsheet apps (Excel, Google Sheets).
- **TXT Summary**: Exports an human-readable text archive complete with timestamps and statistical summaries.
- **PDF Export**: Generates a high-resolution, print-ready landscape A4 PDF report using [jsPDF](https://github.com/parallax/jsPDF) and an offscreen canvas.

### 🔥 Habit Tracker & Streaks
- **Daily Checklist**: One-click check-ins directly on the dashboard.
- **Optimistic UI**: Instant visual toggle with automatic error rollback if database sync fails.
- **Intelligent Streak Rules**:
  - **Current Streak**: Counts consecutive days ending today (or yesterday if today is still in progress so your streak stays alive until midnight).
  - **Best Streak**: Calculates your longest uninterrupted streak ever recorded.
- **7-Day Consistency Dots**: Mini visual indicator dots for the past week showing completed vs. missed days with date tooltips.
- **Streak Backfill**: Option to import an existing streak (up to 3,650 days) when adding a new habit.
- **Soft Archiving**: Safely hide completed or abandoned habits without breaking relational log history.

### 🧠 Neuroplasticity Brain Visualization
- **Lateral Anatomical SVG**: Hand-crafted lateral profile view of the human brain with distinct anatomical regions (frontal, parietal, occipital, temporal, cerebellum, and brainstem).
- **Dynamic Neural Pathways**: Each habit is mapped to a dedicated pathway using deterministic PRNG (Mulberry32 + FNV-1a hash), ensuring consistent colors and shapes across sessions.
- **Progressive Strengthening**:
  - **0 days**: Faint ghost pathway (`0.06` opacity).
  - **1–65 days**: Progressively thickens and brightens.
  - **66 days**: Habit automaticity threshold (based on behavioral science benchmarks).
  - **100+ days**: Maximum intensity with a glowing synaptic aura.
- **Interactive Legend**: Hovering over or tapping any habit highlights its corresponding neural circuit in the brain while dimming others.

---

## 🛠️ Tech Stack

- **Frontend**: Pure HTML5, Modern CSS3 (CSS Custom Properties, Flexbox, CSS Grid), Vanilla JavaScript (ES6+).
- **Libraries (via CDN)**:
  - [Chart.js v4](https://cdn.jsdelivr.net/npm/chart.js@4) — Interactive line graphs & custom canvas plugins.
  - [jsPDF v2 (UMD)](https://cdn.jsdelivr.net/npm/jspdf@2/dist/jspdf.umd.min.js) — Client-side PDF generation.
  - [@supabase/supabase-js v2](https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2) — Database client.
- **Backend / Database**: [Supabase](https://supabase.com/) (PostgreSQL).
- **Zero Build Tools**: No webpack, Vite, or npm installs required. Runs straight in any web browser.

---

## 📁 Project Structure

```text
mood-tracker/
├── index.html        # Main application markup & CDN script imports
├── style.css         # Complete styling, CSS variables & automatic dark mode
├── config.js         # Supabase connection credentials
├── dates.js          # Shared date helpers (parsing, formatting, shifting, labels)
├── db.js             # Database abstraction layer (queries, upserts, backfills)
├── app.js            # UI logic, mood form handling, stats calculation, chart & export
├── habits.js         # Habit checklist, streak calculations & optimistic state
└── brain.js          # SVG lateral brain rendering, neural pathway logic & interactivity
```

---

## 🚀 Getting Started

### 1. Clone the Repository
```bash
git clone https://github.com/GRodler/mood-tracker.git
cd mood-tracker
```

### 2. Configure Supabase

1. Create a new project on [Supabase](https://supabase.com/).
2. In the Supabase SQL Editor, run the following SQL schema to create the necessary tables:

```sql
-- 1. Moods table
create table public.moods (
  id uuid primary key default gen_random_uuid(),
  day date not null unique,
  mood numeric(3, 1) not null check (mood >= 0 and mood <= 10),
  note varchar(500),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Habits table
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  name varchar(60) not null,
  archived boolean default false not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. Habit Logs table
create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits(id) on delete cascade,
  day date not null,
  done boolean default false not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique (habit_id, day)
);

-- Enable Row Level Security (RLS)
alter table public.moods enable row level security;
alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;

-- Setup policies (adjust according to your auth setup, e.g. public access for anon):
create policy "Allow all actions for anon" on public.moods for all using (true) with check (true);
create policy "Allow all actions for anon" on public.habits for all using (true) with check (true);
create policy "Allow all actions for anon" on public.habit_logs for all using (true) with check (true);
```

### 3. Update Credentials
Open [config.js](file:///home/grodler/Desktop/projects/mood-tracker/config.js) and paste your Supabase Project URL and Public Anon Key:

```javascript
const SUPABASE_URL = "https://your-project-id.supabase.co";
const SUPABASE_ANON_KEY = "your-anon-key";
```

> [!WARNING]
> Never use or commit your `service_role` key in `config.js`. Only use the `anon` / `public` key.

### 4. Run Locally
Because this project uses ES features and standard web APIs, run it through any local web server:

**Using Python:**
```bash
python3 -m http.server 8000
```

**Using Node.js (`npx serve`):**
```bash
npx serve .
```

**Using VS Code:**
Install the **Live Server** extension and click **Go Live**.

Open your browser to `http://localhost:8000` (or the provided port).

---

## ⚙️ Configuration & Customization

### Modifying Brain Growth Parameters
You can adjust the streak thresholds, pathway thickness, and opacity anchor points directly in `BRAIN_CONFIG` inside [brain.js](file:///home/grodler/Desktop/projects/mood-tracker/brain.js):

```javascript
const BRAIN_CONFIG = {
  STREAK_ZERO: 0,
  STREAK_MIN_ACTIVE: 1,
  STREAK_PRE_AUTO: 65,
  STREAK_AUTOMATIC: 66,   // Days to habit automaticity
  STREAK_MAX: 100,        // Fully lit pathway threshold
  OPACITY_ZERO: 0.06,
  INTENSITY_MIN_ACTIVE: 0.10,
  INTENSITY_PRE_AUTO: 0.55,
  INTENSITY_AUTOMATIC: 0.60,
  INTENSITY_MAX: 1.0,
  STROKE_WIDTH_MIN: 1.5,
  STROKE_WIDTH_MAX: 3.5,
};
```

### Color Palette
The brain pathways use a color-blind-friendly palette defined in `BRAIN_PALETTE` in [brain.js](file:///home/grodler/Desktop/projects/mood-tracker/brain.js). General UI theme colors and dark mode variables can be customized in [:root in style.css](file:///home/grodler/Desktop/projects/mood-tracker/style.css#L2-L31).

---

## 📄 License

This project is licensed under the [MIT License](LICENSE) (or standard open-source license of your choice).
