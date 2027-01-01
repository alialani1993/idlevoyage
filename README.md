# idlevoyage

A browser prototype of a desktop pirate game that lives inside a compass framed by a ship's wheel. It is set in the world of Plunder, but you sail for no faction.

Play it: https://alialani1993.github.io/idlevoyage/

Desktop version for Windows, Mac and Linux: [download the latest build](https://github.com/alialani1993/idlevoyage/releases/latest). The builds aren't signed yet, so your computer will warn you the first time. The release notes say how to get past that.

## How to play

The tabs under the stats box hold the telescope, the hold and the quest log. You can also scroll or pinch to change the view.

- **Telescope:** three buttons for Stations, Voyage and World.
  - **Stations:** drag pirates between Sails, Guns, Carpentry and Bilge at any time. A brass mark means a pirate is twice as good at that station.
  - **Voyage:** watch the ship sail and fight. In port, this is where you set a course.
  - **World:** in port, tap islands to plot a course. Tap a good to see its price map: green sells it cheaply, gold pays well for it. At sea, you can end the voyage early, but you lose the bonus.

    A course can have several stops. The ship waits a minute at each one, with the market, quests and shipyard open, then sails on by herself with the full bonus still ahead. Choose Stay to end the voyage there, take the bonus for the way so far, and remain as long as you like.

- **Boxes:** open the hold. Tap an item to see what you paid, where it sells best, or to throw it overboard.
- **Island (in port):** the island's market, quests and shipyard.
- **Red book (at sea):** your quest log. It takes the island's place when you sail.

Dock at an island to put its prices on your map. The gold peg shows your heading and the red arrow points to your destination. The game saves itself in your browser.

## Development

The code is all in `index.html`, the images are in `assets/`, and there is no build step. Open `index.html` in a browser to run it. The balance numbers are at the top of the script: `TUNE`, `SHIPS`, `GUNCOST`, `GOODS`, `FOE` and `ISL`.

### Desktop version

`desktop/` wraps the same game in Electron as a see-through window that floats on your desktop. With Node.js installed:

```
cd desktop
npm install
npm start        # run it
npm test         # check click-through, dragging, the mini version and hiding
npm run dist     # build the app for this computer in desktop/dist
npm run test-update   # after dist: check that the packed app takes good updates and recovers from broken ones
```

GitHub builds and tests the app on Windows, Mac and Linux whenever the game or `desktop/` changes. To put out a new version, change `version` in `desktop/package.json`, push it, then open [the Desktop app workflow](https://github.com/alialani1993/idlevoyage/actions/workflows/desktop.yml) and choose Run workflow. It adds the files to the Releases page. Copies of the app that are 0.3.0 or newer then offer the update by themselves. They fetch only the game (about 1.3 MB) into the app's data folder, and `desktop/boot.js` starts it from there. A change of Electron version, or to `boot.js`, only reaches players who download the whole app again. The download button on the web page always gets the latest release.

- **Move it:** drag the wooden rim.
- **Gear:** size, keep on top, hide and quit. Right-clicking the compass or using the icon by the clock works too.
- **Mini version:** the button at the top left of the stats box shrinks the game to just the wheel. The ring shows the voyage across the top, hull at the lower left and water in the bilge at the lower right. Time left is at the top of the glass and gold at the bottom. Point at the glass for the buttons that open the full view and the settings menu, where you can pick a size from 160 to 440 px.
- **Updates:** the app asks GitHub for the latest release at launch and once a day. A red dot on the gear means there is a new version, and the panel has a button that fetches it and restarts. Nothing is installed without that click.
- **Ctrl+Alt+P** hides or shows the ship. She keeps sailing while hidden.

A window can only take the mouse everywhere or nowhere, so the app asks the game about 30 times a second whether the spot under the cursor is solid (`solidAt` in `index.html`) and switches click-through to match (`watch` in `desktop/main.js`). Linux desktops that use Wayland don't share the cursor's position, so there the window is cut to the outline of the wheel and boxes instead.
