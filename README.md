# idlevoyage

A browser prototype of a desktop pirate game that lives inside a compass framed by a ship's wheel. It is set in the world of Plunder, but you sail for no faction.

Play it: https://alialani1993.github.io/idlevoyage/

## How to play

The tabs under the stats box hold the telescope, the hold and the quest log. You can also scroll or pinch to change the view.

- **Telescope:** three buttons for Stations, Voyage and World.
  - **Stations:** drag pirates between Sails, Guns, Carpentry and Bilge at any time. A brass mark means a pirate is twice as good at that station.
  - **Voyage:** watch the ship sail and fight. In port, this is where you set a course.
  - **World:** in port, tap islands to plot a course. Tap a good to see its price map: green sells it cheaply, gold pays well for it. At sea, you can end the voyage early, but you lose the bonus.
- **Boxes:** open the hold. Tap an item to see what you paid, where it sells best, or to throw it overboard.
- **Island (in port):** the island's market, quests and shipyard.
- **Red book (at sea):** your quest log. It takes the island's place when you sail.

Dock at an island to put its prices on your map. The gold peg shows your heading and the red arrow points to your destination. The game saves itself in your browser.

## Development

The code is all in `index.html`, the images are in `assets/`, and there is no build step. Open `index.html` in a browser to run it. The balance numbers are at the top of the script: `TUNE`, `SHIPS`, `GUNCOST`, `GOODS`, `FOE` and `ISL`.
