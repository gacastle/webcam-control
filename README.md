# Webcam Control

A small web page that opens your webcam in the browser and lets you change its settings.

## What it does

- Starts and stops the camera.
- Lets you choose which camera to use.
- Sets the resolution and the frame rate.
- Builds controls for every setting your browser reports for the camera.
- Shows the settings that are in use, and the full list of settings the camera reports.
- Saves a photo as a PNG file.

No build step and no dependencies. It uses only plain HTML, CSS and JavaScript.

## Run it locally

A camera only works on `https` or on `localhost`. Serve the folder with any static server, for example:

```bash
python3 -m http.server 8137 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8137/> in Chrome, Edge, Firefox or Safari.

Press **Start camera** and allow camera access. The list of devices and the advanced settings appear after the camera starts.

## Settings it can change

**Camera and video**

- Camera device
- Width and height in pixels, with presets from 640 × 480 (VGA) to 3840 × 2160 (4K)
- Frame rate in frames per second
- Request best quality (largest size and frame rate the camera reports)
- Mirror preview
- Microphone on or off
- Save the current frame as a photo

**Advanced settings** (shown only when the camera and browser support them)

- Zoom, pan, tilt
- Brightness, contrast, saturation, sharpness
- White balance mode and color temperature
- Exposure mode, exposure compensation and exposure time
- Focus mode and focus distance
- ISO sensitivity
- Torch (camera light)
- Any other numeric, list or on/off setting the browser reports

The exact set depends on your camera, driver and browser. Some cameras report only a few settings, and some report none.

## Files

- `index.html` — page structure
- `styles.css` — styles
- `app.js` — camera access and controls
