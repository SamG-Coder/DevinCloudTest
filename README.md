# Hanami · An interactive Chinese garden

[Explore the garden](https://samg-coder.github.io/DevinCloudTest/) · [Visit at dusk](https://samg-coder.github.io/DevinCloudTest/?time=dusk) · [Walk by the pond at night](https://samg-coder.github.io/DevinCloudTest/?view=Koi%20Pond&time=night)

Follow the stone paths through the moon gate, cross the red bridge or watch ten koi from the pavilion. Each fish follows a staggered five-minute routine of cruising, foraging, surfacing for air and diving. Tap the water to draw the school towards you.

## Controls

| Action | Control |
| --- | --- |
| Look around and zoom | Drag to orbit and scroll to zoom |
| Choose a view | Open the place menu or press `1`–`5` for Jade Garden, Koi Pond, Red Bridge, Lake Pavilion and Moon Gate |
| Return to the previous view | Select **Back** |
| Change the light | Press `T` or select the lighting icon to cycle through day, dusk and night |
| Walk | Select **Walk**, move with `WASD` and look with the mouse. The arrow keys move forward, reverse and turn |
| Walk on touchscreens | Use the on-screen stick and drag to look |
| Leave Walk | Press `Esc` or select **Exit** |
| Interact | Tap the pond to feed the koi, a lantern to toggle it or a cherry tree to release petals |

## Run locally

Use Node.js 24 and a browser with WebGL 2 and hardware acceleration. The repository includes all seven exported models.

```sh
git clone https://github.com/SamG-Coder/DevinCloudTest.git
cd DevinCloudTest
npm ci
npm run dev
```

Open the address printed by Vite. To test the same compressed assets that GitHub Pages serves, run the production preview.

```sh
npm run build
npm run preview
```

## How the garden works

- **Three.js 0.187.0** renders the garden. Nine jittered samples smooth stationary geometry. A shorter history keeps the moving canopy and sky responsive. The renderer uses screen-space bounce light, contact shading and a mirrored camera for the pond. [Rendering](src/render.js) · [Water](src/pond.js)
- **ProcThreeTree 2.14.0** generates close-up tree meshes from five seeded presets. Edit the species, seed and colours in the presets, then rebuild to refresh the leaf and bark textures. The cherry petals keep the original attachment points and wind weights. [Tree presets](src/trees.js) · [ProcThreeTree release](https://github.com/SamG-Coder/ProcThreeTree/releases/tag/v2.14.0)
- **GLSL and procedural geometry** create the moving clouds, mist, foothills and limestone peaks. The sky and distant terrain are generated in the scene. [Atmosphere](src/sky.js) · [Landscape](src/landscape.js)
- **Vite 7.3.8 and Sharp 0.34.5** bundle the site and bake the tree colour maps to WebP. The build gzips the GLBs into `.glb.bin` files. The browser expands them with `DecompressionStream`. [Build script](pack.js)

## Rebuild a model with BlenderCLI

The models were built with [BlenderCLI v0.4.0](https://github.com/SamG-Coder/BlenderCLI/releases/tag/v0.4.0) on Linux x64. The release requires glibc 2.38 or newer. Download the Linux archive and `SHA256SUMS.txt`, verify the checksum and extract the entire archive. The bundled `cli/PLATFORMS.md` lists the required system packages.

From the garden repository, point `BLENDERCLI` at the extracted executable. This example rebuilds the bridge and replaces `public/bridge.glb`.

```sh
export BLENDERCLI="/absolute/path/to/BlenderCLI-v0.4.0-linux-x64/blender"
"$BLENDERCLI" help
"$BLENDERCLI" shape help
"$BLENDERCLI" shape guide '{}'
"$BLENDERCLI" models.py bridge
"$BLENDERCLI" open out/bridge/bridge.blend validate
```

Choose `bridge`, `pavilion`, `wall`, `lantern`, `silk`, `lotus` or `koi` as the job name. The [modeling script](models.py) runs a geometry preflight, saves an editable Blender scene and measurements under `out/<job>/`, exports the GLB and renders two Cycles review angles.

For a full assembly check, reopen the saved scene and inspect the audit's coverage and contact pairs. Review intentional joins such as rail-to-post contacts separately from unintended intersections.

```sh
"$BLENDERCLI" open out/bridge/bridge.blend shape audit '{"full":true}'
```

## Publish with GitHub Pages

In **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source. Each push to `main` runs `npm ci` and `npm run build` on Node.js 24. The **Publish garden** workflow deploys the contents of `dist/`. [Workflow](.github/workflows/pages.yml)

## Development time

The first version took about **1 hour 35 minutes** of elapsed time on 15 December 2026, from initial tool setup through the final lighting pass and browser checks. That included generating visual references, modeling and auditing the assets, building the interactive scene and setting up GitHub Pages.

## License

[MIT](LICENSE) © 2026 SamG-Coder and contributors.
