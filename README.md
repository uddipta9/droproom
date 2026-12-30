# DropRoom — Real-Time Ephemeral Room-Based Sharing Web App

A modern, fast, zero-login, peer-style room file and text sharing application inspired by Snapdrop/PairDrop, featuring 6-digit room codes, instant QR code access, drag-and-drop, clipboard paste (`Ctrl+V`), live Firebase Presence, and automatic 1-hour/manual room destruction.

---

## 📁 Complete Folder Structure

```text
droproom/
├── .env.example              # Template for Firebase credentials
├── .gitignore                # Node modules, build artifacts, env ignore
├── database.rules.json       # Firebase Realtime Database Security Rules
├── index.html                # Vite HTML5 Entrypoint
├── package.json              # Project dependencies & scripts
├── postcss.config.js         # PostCSS configuration for Tailwind
├── storage.rules             # Firebase Storage Security Rules
├── tailwind.config.js        # Tailwind CSS styling setup
├── vercel.json               # SPA routing rewrite for Vercel deployment
├── vite.config.js            # Vite bundler configuration
└── src/
    ├── App.jsx               # Main application container, room state & listeners
    ├── firebase.js           # Firebase app, RTDB, storage & anonymous auth
    ├── index.css             # Tailwind base & custom scrollbar styles
    ├── main.jsx              # React DOM root entry
    ├── components/
    │   ├── PresenceBar.jsx   # Live connected devices & users counter
    │   ├── RoomModal.jsx     # QR code generator & 6-digit room code share modal
    │   ├── SharedItemCard.jsx# Card for rendering text, code, links, images, files
    │   └── SharingInput.jsx  # Multi-format sender with auto-expanding textarea
    └── utils/
        └── helpers.js        # Device detector, snippet parser, formatters
```

---

## ⚡ Core Features

1. **Instant 6-digit Room Creation & Joining:**
   - Single click room creation generates a unique 6-digit code.
   - High-resolution QR code (`qrcode.react`) and direct shareable link (`?room=123456`).
   - Any user can join by typing the code or clicking the link.
2. **Multi-Format Direct Sharing:**
   - Plain text snippets with 1-click **Copy**.
   - Links automatically formatted with direct **Open** buttons.
   - Syntax-formatted Code blocks with line counts.
   - Files (Images, PDF, ZIP, Videos) with instant thumbnail preview and **Download** buttons.
   - Global **Drag-and-Drop** overlay anywhere on the screen.
   - Global **Clipboard Paste (Ctrl+V)** for images and copied text.
3. **Real-Time Sync & Ephemeral Privacy:**
   - Real-time updates via Firebase Realtime Database without manual polling.
   - **Firebase Presence System**: Shows connected devices (Mobile/Desktop) and live count.
   - **Auto-Delete**: Room expires and wipes after 1 hour (`expiresAt`).
   - **'Destroy Room' Button**: Instantly deletes all metadata, shared message tree, and files in Firebase Storage.
4. **UI/UX Design:**
   - Clean, minimal dark and light mode toggle.
   - Responsive layout for mobile browsers, tablets, and desktop.
   - Zero-backend server setup: Entirely hosted on Vercel/Netlify for free.

---

## 🛡️ Firebase Security Rules

### 1. Realtime Database Rules (`database.rules.json`)
```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "rooms": {
      ".read": false,
      ".write": false,
      "$roomId": {
        ".read": "auth != null && $roomId.matches(/^[0-9]{6}$/)",
        ".write": "auth != null && $roomId.matches(/^[0-9]{6}$/) && newData.val() == null",
        "meta": {
          ".write": "auth != null && $roomId.matches(/^[0-9]{6}$/) && (!data.exists() || newData.val() == null)",
          ".validate": "newData.hasChildren(['createdAt', 'expiresAt']) && newData.child('createdAt').isNumber() && newData.child('expiresAt').isNumber() && newData.child('expiresAt').val() <= now + 3660000"
        },
        "presence": {
          "$clientId": {
            ".write": "auth != null && $roomId.matches(/^[0-9]{6}$/) && (newData.val() == null || root.child('rooms').child($roomId).child('meta/expiresAt').val() > now)",
            ".validate": "newData.hasChildren(['name', 'device', 'joinedAt']) && newData.child('name').isString() && newData.child('name').val().length <= 60"
          }
        },
        "items": {
          "$itemId": {
            ".write": "auth != null && $roomId.matches(/^[0-9]{6}$/) && (newData.val() == null || root.child('rooms').child($roomId).child('meta/expiresAt').val() > now)",
            ".validate": "newData.hasChildren(['type', 'senderId', 'senderName', 'createdAt']) && (newData.child('type').val() == 'text' || newData.child('type').val() == 'link' || newData.child('type').val() == 'code' || newData.child('type').val() == 'file') && (!newData.child('content').exists() || (newData.child('content').isString() && newData.child('content').val().length <= 200000))"
          }
        }
      }
    }
  }
}
```

### 2. Firebase Storage Rules (`storage.rules`)
```javascript
rules_version = '2';

service firebase.storage {
  match /b/{bucket}/o {
    match /rooms/{roomId}/{fileName} {
      // Allow read and delete for authenticated anonymous users on 6-digit room paths
      allow read, delete: if request.auth != null
                          && roomId.matches('^[0-9]{6}$');

      // Allow upload up to 50MB per file
      allow create, update: if request.auth != null
                            && roomId.matches('^[0-9]{6}$')
                            && request.resource.size <= 50 * 1024 * 1024;
    }

    match /{allPaths=**} {
      allow read, write: if false;
    }
  }
}
```

---

## 🚀 Step-by-Step Setup Guide

### Step 1: Firebase Project Setup (Free Tier)
1. Go to the [Firebase Console](https://console.firebase.google.com/) and click **Add project** (e.g. `droproom-app`).
2. **Enable Anonymous Authentication**:
   - Go to **Build** -> **Authentication** -> **Sign-in method**.
   - Click **Anonymous**, enable it, and save.
3. **Enable Realtime Database**:
   - Go to **Build** -> **Realtime Database** -> **Create Database**.
   - Choose a location (e.g. `United States` or closest to your users).
   - Go to the **Rules** tab, paste the contents of `database.rules.json`, and click **Publish**.
4. **Enable Firebase Storage**:
   - Go to **Build** -> **Storage** -> **Get Started**.
   - Go to the **Rules** tab, paste the contents of `storage.rules`, and click **Publish**.
5. **Register Web App & Copy Keys**:
   - Go to **Project Settings** (gear icon) -> **General**.
   - Under **Your apps**, click the Web icon (`</>`).
   - Copy the `firebaseConfig` keys.

---

### Step 2: Local Development Setup
1. Clone this repository or copy the project files to your folder.
2. Create a `.env` file in the project root:
   ```bash
   cp .env.example .env
   ```
3. Fill in your Firebase credentials in `.env`:
   ```env
   VITE_FIREBASE_API_KEY=AIzaSy...
   VITE_FIREBASE_AUTH_DOMAIN=droproom-app.firebaseapp.com
   VITE_FIREBASE_DATABASE_URL=https://droproom-app-default-rtdb.firebaseio.com
   VITE_FIREBASE_PROJECT_ID=droproom-app
   VITE_FIREBASE_STORAGE_BUCKET=droproom-app.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
   VITE_FIREBASE_APP_ID=1:1234567890:web:...
   ```
4. Install dependencies:
   ```bash
   npm install
   ```
5. Run the local dev server:
   ```bash
   npm run dev
   ```
6. Open `http://localhost:5173` in your browser.

---

### Step 3: Free Vercel Deployment

#### Option A: Deploy via GitHub (Recommended)
1. Push this project code to a GitHub repository:
   ```bash
   git init
   git add .
   git commit -m "Initial DropRoom release"
   git branch -M main
   git remote add origin https://github.com/<your-username>/droproom.git
   git push -u origin main
   ```
2. Go to [Vercel](https://vercel.com/) and click **Add New** -> **Project**.
3. Import your `droproom` repository.
4. Framework Preset will auto-detect as **Vite**.
5. Expand **Environment Variables** and add all the keys from your `.env`:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_DATABASE_URL`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
6. Click **Deploy**. Vercel will build and assign you a free production HTTPS link (`https://droproom.vercel.app`).

#### Option B: Deploy using Vercel CLI
```bash
npm i -g vercel
vercel
```
Follow the interactive prompt and set the environment variables in the Vercel dashboard.
