# AI REMINDER — Android App (React Native Community CLI)

Built with **React Native Community CLI (`@react-native-community/cli` 15 / React Native 0.76, TypeScript — no Expo)**. It connects directly to the FastAPI backend in `../backend`.

## Prerequisites (Windows)

1. **Node.js 18+ LTS** (`node -v`, `npm -v`)
2. **JDK 17** (`JAVA_HOME` configured)
3. **Android Studio** with:
   - Android SDK Platform 35
   - Android SDK Build-Tools 35.0.0
   - Android Virtual Device (emulator) or a physical Android phone with USB debugging enabled
   - `ANDROID_HOME` set to `%LOCALAPPDATA%\Android\Sdk` and `%ANDROID_HOME%\platform-tools` in `PATH`

## First-Time Android Project Finalization

Because this folder was scaffolded without Node/Android SDK installed on this machine, generate the Gradle wrapper JAR & debug keystore once after installing Node + Android Studio:

```powershell
# 1. Install JS dependencies
cd "E:\ai reminder\mobile"
npm install

# 2. If gradle-wrapper.jar / debug.keystore are missing, copy them from a temp RN init or run:
#    keytool -genkeypair -v -storetype PKCS12 -keystore android\app\debug.keystore -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -storepass android -keypass android -dname "CN=Android Debug,O=Android,C=US"
#    gradle wrapper   (inside android\)
```

## Run the Backend + Android App

### 1. Start the FastAPI backend (bind `0.0.0.0` so emulator/phone can reach it)
```powershell
cd "E:\ai reminder\backend"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Run on Android Emulator or USB Device
```powershell
cd "E:\ai reminder\mobile"
npm run android
```
*(In a second terminal if Metro didn't auto-launch: `npm start`)*

- **Android Emulator** uses `http://10.0.2.2:8000` by default (already pre-configured in `src/services/storage.ts`).
- **Physical Android Phone**: open **More → Settings → Backend Server URL** and set your PC's Wi-Fi IP (e.g., `http://192.168.1.10:8000`).

## Build a Standalone Debug APK

```powershell
cd "E:\ai reminder\mobile\android"
.\gradlew.bat assembleDebug
```
Output APK: `mobile\android\app\build\outputs\apk\debug\app-debug.apk`

## Native Features Included

- **Visible Consent Recording (`RECORD_AUDIO`)** with always-on pulsing `RECORDING` banner + `@react-native-voice/voice` live speech recognition + manual/paste Hinglish fallback.
- **Voice & Alarm Reminders (`POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `VIBRATE`, `WAKE_LOCK`)** via `react-native-tts` and `@notifee/react-native`.
- **Full Feature Parity**: Login, Register, Demo Mode (Teacher / Rahul / Agent), Dashboard (`TALK TO AI`, Quick Capture, NOW/TODAY/Pending, `I FORGOT`), Ask My Memory + Semantic Search, Memories, Tasks, Reminders (Trigger overlay with Call Now / Done / Snooze / Escalation / Context), Calendar & Birthdays, People Memory (`Forget Person`), History & Transcript Detail, Privacy Center (PIN lock, encryption, auto-delete, delete all), and Settings.
