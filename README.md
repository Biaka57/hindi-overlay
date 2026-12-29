# Hindi Overlay for YouTube

Read English at the top of a YouTube video while keeping the original Hindi captions visible below. Chrome translates the captions on your device. This is an independent community project.

## Install on desktop Chrome 138 or newer

1. [Download the extension ZIP](https://github.com/Biaka57/hindi-overlay/releases/latest/download/hindi-overlay.zip) and extract it to a permanent folder. Alternatively, use GitHub's **Code → Download ZIP** and extract the source.
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and choose the extracted folder that contains manifest.json.
4. Reload any open YouTube watch tabs. Pin Hindi Overlay in Chrome's Extensions menu for easy access to its controls.

This is an unpacked extension. It has no Chrome Web Store listing or automatic updates.

## Watch a video

Open a standard www.youtube.com/watch video. Click **HI → EN** in the upper right of the player. Chrome may need to download its Hindi–English language pack the first time. Keep the tab open while it downloads.

The extension tries to turn on CC. In YouTube's **Settings → Subtitles/CC**, choose **Hindi** or **Hindi (auto-generated)**. English appears automatically above the original captions as the video plays.

**EN on** turns translation off. The × hides controls without stopping translation. Click the toolbar icon to bring them back.

## Limits

- This version reads displayed captions. It cannot transcribe audio, work without captions, or reliably translate Hindi written in Latin letters. Choose Hindi yourself because other languages also use Devanagari.
- Regular desktop watch pages only. Shorts, embedded videos, mobile apps and picture-in-picture are outside this release.
- Machine translation can be inaccurate or lag fast speech. Rapid updates can skip intermediate text. YouTube player changes can break caption detection.
- Chrome must support the [Translator API](https://developer.chrome.com/docs/ai/translator-api) and allow the language pack. A browser policy or insufficient storage may prevent installation.
- Initial checks use simulated captions and a mock translator. Real playback and language pack compatibility still need user testing.

## Privacy and permissions

The content script runs on www.youtube.com so it can follow navigation from the home page to a watch page. The extension reads visible caption text, uses Chrome's local translation model, and keeps up to 100 cue translations in memory. It clears this cache when you stop or change videos. It does not record audio or send captions to a remote translation service. Chrome manages language pack downloads. No API key or extension account is required.

## Test or contribute

Run `node --test test.cjs` with Node.js 20 or newer. No dependencies or build step.
For a manual smoke test, try Hindi CC in normal and fullscreen playback, seek, pause, navigate to another video and switch translation off. Confirm captions disappear on an uncaptained video. If filing an issue, include your Chrome version, caption type, a public video link and timestamp. Exclude cookies, account details and private recordings.

MIT license. See LICENSE.
