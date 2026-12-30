# Hindi Overlay 2 · Spoken Hindi to English

A desktop Chrome extension that listens to the current YouTube tab after a toolbar click. It uses a local multilingual Whisper Small model to translate speech directly into English, including on videos with **CC switched off**. It draws text near the top of the video. No microphone, YouTube transcript, API key, Python server or account is needed to watch.

## Install or update

1. Download [Hindi-Overlay-2.0.2.zip](https://github.com/Biaka57/hindi-overlay/releases/download/v2.0.2/Hindi-Overlay-2.0.2.zip) and extract the full archive to a new permanent folder. The old patch and GitHub’s automatic source archives lack the bundled model and runtime.
2. In desktop Chrome 116 or later, open `chrome://extensions`. Disable all older Hindi Overlay copies. Enable **Developer mode**, choose **Load unpacked** and select the extracted folder containing `manifest.json`, `audio.html`, `recovery.html`, `models` and `vendor`.
3. Confirm the card shows **2.0.2**. Pin **Hindi Overlay • Speech to English** from the Extensions menu and refresh any open YouTube tabs.

## Watch

Open a regular www.youtube.com/watch video. Use **1× speed** with YouTube sound on, and turn CC off to test audio-only translation. Play the video and click the extension's toolbar icon. Allow time to load the model. If the tab was paused, press play when prompted. Keep the tab in the foreground.

- **Sync** is the default on recorded videos. The extension silently listens to about seven seconds, pauses to translate, then plays that section with its original sound and English text. It repeats automatically. This is section-level timing. There are waits between sections and the subtitles are not word-by-word. Seeking resets the current section.
- **Go live** keeps the video playing. Text appears after each speech chunk is translated. The delay depends on the processor. If the device cannot keep up, older pending audio can be skipped. **Use sync** returns to section playback. Use live mode on non-seekable videos.
- Click **Stop** or the toolbar icon again to end capture and free the model. Changing videos ends the session.

## Capture recovery

Version 2.0.2 checks the speech files before starting. If Chrome cannot load the hidden audio page, the extension opens a background tab named **Hindi Overlay · Audio helper** and uses the video’s own audio. Leave the helper open while watching. Closing it stops translation.

If Chrome cannot open the tab audio, the extension tries the current video element’s audio track automatically. The message **Using video audio** indicates this switch. If Chrome asks for a playback gesture, click in the player and press play. The fallback processes only the video audio and stops its unused video track immediately. Protected streams and some cross-origin videos cannot provide an audio track.

## Troubleshooting

- A **YT** badge means the extension needs a standard YouTube watch page. For **!**, refresh the page after installing, close other tab recording tools, then try again.
- If the video goes quiet in Sync, it is preparing the next section. If there is no speech, check the player's volume and confirm the speaker is actually using Hindi. The model cannot recover audio that the tab does not play.
- If playback is slow, use Sync, close other large applications or choose a shorter video. The CPU workload is substantial. Expect long waits on older laptops.
- The model can mishear words and invent text, particularly on music, names, background noise and mixed-language speech. Avoid relying on it for safety-critical translations. Ads are skipped when the player exposes its ad state. Shorts, embeds, mobile and protected playback are not supported.

## Privacy

The extension processes the selected tab's audio, including any other sounds playing in that tab, in memory. It does not upload or save audio or transcripts. Model and runtime files are bundled. The extension has access to YouTube watch-page elements to control playback and draw the overlay. It uses tabCapture, activeTab, an offscreen document and session storage for the active tab identifier and session control. It never requests microphone access.

## Build and tests

Run `python build.py` with Python 3.10+ in this source folder to download the pinned model and runtime, verify the files and build the ZIP. The installed extension does not require Python. Run `node --test test.cjs` with Node.js 20+ for unit tests. Only files explicitly listed in build.py are packaged.

For 2.0.2, a local Chromium test played recorded Hindi from [Google FLEURS](https://huggingface.co/datasets/google/fleurs) in a video element without captions. Both the normal path and a simulated “Page failed to load” produced English text on replay with sound enabled. The test used real Web Audio and Whisper with simulated Chrome extension APIs. The test clip is excluded from the release. Live YouTube translation remains unverified.

## Credits

Original extension code is MIT licensed. The bundled [Whisper Small](https://huggingface.co/onnx-community/whisper-small) model is an ONNX conversion of OpenAI Whisper. Transformers.js 3.8.1 is Apache-2.0 and ONNX Runtime Web is MIT licensed. See the bundled license files.
