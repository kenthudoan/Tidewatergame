# Tidewater

A cozy fishing game that runs entirely in the browser. No engine, no launcher — open the page and you're on a small island with a rod, a wooden boat, and more sea than you can fish in a lifetime.

Built with vanilla JavaScript on a custom WebGPU renderer. Everything — the ocean, the terrain, the boat, the villagers — is generated in code. There are no imported 3D assets except the character models.

## Run it

```bash
npm install
npm run dev
```

Then open the local address Vite prints (usually `http://localhost:5173`). You'll need a browser with WebGPU — Chrome or Edge, recent versions.

For a production build:

```bash
npm run build
npm run preview
```

## What's in the game

- **A living bay.** Day/night cycle, weather, tides you can see in the shallows, gulls, whales the fish finder can spot from the boat.
- **Real fishing.** Cast, wait for the bobber, fight the fish with an actual tension minigame. Different species live in different water — shallow flats, reefs, deep water offshore.
- **An economy.** Sell your catch to Joe, haggle if you're feeling brave (push too hard and he'll walk out), buy gear, fuel, bait, and upgrades from the chandlery and bakery.
- **Crafting.** Turn driftwood, stone, and fiber into tools, food, and trinkets. There's a dedicated craft panel in the backpack.
- **A boat you grow into.** You start with nothing — a shady boat dealer behind the village sells you an old wooden hull, then bigger boats after that. Each one is faster, carries more, and drinks more diesel.
- **Far islands.** Uninhabited islands south of the mainland have forests, rocks, and treasure below the waterline. The really far ones sit behind storm walls — you need the right boat to reach them.
- **Quests.** A story chain plus a long list of side jobs: night catches, trophy fish, diving for pearls, whale watching, holding 24 fish at once.
- **Multiplayer.** Sail with friends in a shared room — same ocean, same fish, same storms.
- **Third-person camera.** Press V on foot to walk behind your character.

## Tech notes

- Custom WebGPU engine: WGSL shaders, GPU-driven ocean waves, instanced vegetation, skinning for characters.
- Terrain, waves, shore foam, and seabed are all generated from code at load — nothing is hand-placed.
- NPCs and player avatars are Microsoft Rocketbox characters (MIT licensed, see `public/models/characters/`).

## Project layout

```
src/
  engine/     WebGPU renderer, math, scene graph, loaders
  world/      terrain, ocean, vegetation, boat model, wildlife
  game/       game state, fishing, vendors, quests, HUD, net
  player/     character controller, boat physics
  net/        WebRTC multiplayer
  ui/         menus, HUD styles, icons
```

Progress saves to `localStorage` in the browser.
