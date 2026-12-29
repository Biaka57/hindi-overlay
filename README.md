# Hindi Overlay for YouTube

Read English at the top of a YouTube video while keeping the original Hindi captions visible below. Chrome translates the captions on your device. This is an independent community project.

## Install on desktop Chrome 138 or newer

1. [Download the extension ZIP](https://github.com/Biaka57/hindi-overlay/releases/latest/download/hindi-overlay.zip) and extract it to a permanent folder. Alternatively, use GitHub's **Code → Download ZIP** and extract the source.
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and choose the extracted folder that contains manifest.json.
4. Reload any open YouTube watch tabs. Pin Hindi Overlay in Chrome's Extensions menu for easy access to its controls.

This is an unpacked extension. It has no Chrome Web Store listing or automatic updates.

To update an unpacked copy, replace the files in the same folder with this release, click **Reload** on the extension card, then refresh your YouTube tab.

## Watch a video

Open a standard www.youtube.com/watch video. Click **HI → EN** in the upper right of the player. Chrome may need to download its Hindi–English language pack the first time. Keep the tab open while it downloads.

The extension tries to turn on CC. In YouTube's **Settings → Subtitles/CC**, choose **Hindi** or **Hindi (auto-generated)**. English appears automatically above the original captions as the video plays.

**EN on** turns translation off. The × hides controls without stopping translation. Click the toolbar icon to bring them back.

## If there is no English overlay

1. Wait for the main video to start. The extension skips ads. Check that Hindi captions are actually visible. YouTube may default to English even for a Hindi video.
2. If the Hindi track is missing from the player, expand the video description, click **Show transcript**, then select **Hindi** in the transcript language settings. Keep the panel open. The extension can translate the highlighted line when the player lacks a Hindi cue. Transcript timing is coarser than CC timing.
3. If Chrome cannot translate, select an existing **English** track or YouTube's **Auto-translate → English** where available. Click **EN CC** to display that track at the top. This mode mirrors Latin-script captions or the highlighted transcript line and assumes you selected English. It does not translate the text again.

## Limits

- This version reads displayed captions or an open transcript. It cannot transcribe audio, work without either text source, or reliably translate Hindi written in Latin letters. Choose Hindi yourself because other languages also use Devanagari.
- Regular desktop watch pages only. Shorts, embedded videos, mobile apps and picture-in-picture are outside this release.
- Machine translation can be inaccurate or lag fast speech. Rapid updates can skip intermediate text. YouTube player changes can break caption detection.
- For local Hindi translation, Chrome must support the [Translator API](https://developer.chrome.com/docs/ai/translator-api) and allow the language pack. A browser policy or insufficient storage may prevent installation.
- The active transcript selection was checked on a [Hindi watch page](https://www.youtube.com/watch?v=vzlK59IG5K4) at 0:00 and 0:08. Automated tests use a simulated player and translator. End-to-end playback with the installed extension is unverified.

## Privacy and permissions

The content script runs on www.youtube.com so it can follow navigation from the home page to a watch page. The extension reads visible caption text and, as a fallback, the active line of an open transcript, uses Chrome's local translation model, and keeps up to 100 cue translations in memory. It clears this cache when you stop or change videos. It does not record audio or send captions to a remote translation service. Chrome manages language pack downloads. No API key or extension account is required.

## Test or contribute

Run `node --test test.cjs` with Node.js 20 or newer. No dependencies or build step.
For a manual smoke test, try Hindi CC in normal and fullscreen playback, seek, pause, navigate to another video and switch translation off. Confirm captions disappear on an uncaptained video. If filing an issue, include your Chrome version, caption type, a public video link and timestamp. Exclude cookies, account details and private recordings.

MIT license. See LICENSE.
